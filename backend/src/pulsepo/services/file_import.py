"""CSV / JSON bulk feedback importer with Layer 0 quarantine and CSV backlog exporter."""

from __future__ import annotations

import csv
import io
import json
import re
from typing import TYPE_CHECKING, Any, Literal

from pulsepo.constants.policy import MAX_IMPORT_ROWS
from pulsepo.domain.models import (
    CustomerSegment,
    FeedbackChannel,
    FeedbackCreateRequest,
    PrioritizeRequest,
)
from pulsepo.services.file_scanner import neutralize_csv_cell
from pulsepo.services.workspace_modes import get_workspace_meta

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer

ImportFormat = Literal["csv", "json"]

_SEGMENT_DEFAULT_ARR: dict[CustomerSegment, int] = {"enterprise": 80_000, "mid_market": 25_000, "smb": 6_000}
_FRENCH_MARKERS = ("le ", "la ", "les ", "des ", "notre ", "nous ", "avec ", "pour ", "é", "è", "ê")


def _normalize_row(raw: dict[str, Any]) -> dict[str, Any]:
    return {str(k).strip().lower().replace(" ", "_").replace("-", "_"): v for k, v in raw.items() if k}


def _pick_str(row: dict[str, Any], keys: tuple[str, ...], default: str = "") -> str:
    for key in keys:
        val = row.get(key)
        if val is not None and str(val).strip():
            return str(val).strip()
    return default


def _normalize_segment(raw_seg: str) -> CustomerSegment:
    val = raw_seg.strip().lower()
    if any(tok in val for tok in ("ent", "grand", "large", "key", "strategic", "corp")):
        return "enterprise"
    if any(tok in val for tok in ("smb", "small", "startup", "starter", "free", "tpe", "pme")):
        return "smb"
    return "mid_market"


def _normalize_channel(raw_ch: str, source_detected: str) -> FeedbackChannel:
    val = f"{raw_ch} {source_detected}".strip().lower()
    if any(tok in val for tok in ("email", "mail")):
        return "email"
    if any(tok in val for tok in ("intercom", "in_app", "inapp", "chat", "widget")):
        return "in_app"
    if any(tok in val for tok in ("slack", "community", "forum", "discord")):
        return "community"
    return "support_ticket"


def _normalize_language(raw_lang: str, text: str) -> Literal["fr", "en"]:
    val = raw_lang.strip().lower()
    if val.startswith("en"):
        return "en"
    if val.startswith("fr"):
        return "fr"
    lowered = text.lower()
    return "fr" if any(m in lowered for m in _FRENCH_MARKERS) else "en"


def _parse_arr_eur(row: dict[str, Any], segment: CustomerSegment) -> int:
    for key in ("arr_eur", "arr", "acv", "contract_value", "revenue", "mrr"):
        raw = row.get(key)
        if raw is None or not str(raw).strip():
            continue
        raw_str = re.sub(r"[€$\s\u00a0]", "", str(raw).strip())
        if re.fullmatch(r"\d{1,3}(?:,\d{3})+(?:\.\d+)?", raw_str):
            raw_str = raw_str.replace(",", "")
        elif "," in raw_str and "." not in raw_str:
            raw_str = raw_str.replace(",", ".")
        cleaned = re.sub(r"[^\d.]", "", raw_str)
        if not cleaned:
            continue
        try:
            num = float(cleaned)
            if key == "mrr":
                num *= 12.0
            return max(0, round(num))
        except ValueError:
            continue
    return _SEGMENT_DEFAULT_ARR[segment]


def _detect_source(rows: list[dict[str, Any]], fmt: ImportFormat, source_hint: str) -> str:
    hint = source_hint.strip().lower()
    if hint and hint != "auto":
        return hint
    keys: set[str] = set()
    for r in rows[:5]:
        keys.update(r.keys())
    if keys & {"issue_key", "issuetype", "jira_key", "epic_link"} or (
        "summary" in keys and "description" in keys
    ):
        return "jira"
    if keys & {"board", "pulse", "group_title", "monday_id"}:
        return "monday"
    if keys & {"ticket_id", "requester", "organization", "zendesk_id"}:
        return "zendesk"
    if keys & {"conversation_id", "intercom_id"} or ("body" in keys and "account" in keys):
        return "intercom"
    return "csv_excel" if fmt == "csv" else "json_import"


def _parse_rows(fmt: ImportFormat, content: str) -> list[dict[str, Any]]:
    cleaned = content.lstrip("\ufeff").strip()
    if not cleaned:
        return []
    if fmt == "csv":
        first_line = next((ln for ln in cleaned.splitlines() if ln.strip()), "")
        delimiter = ";" if first_line.count(";") > first_line.count(",") else ","
        reader = csv.DictReader(io.StringIO(cleaned), delimiter=delimiter)
        return [_normalize_row(r) for r in reader if r and any(str(v or "").strip() for v in r.values())]

    parsed = json.loads(cleaned)
    if isinstance(parsed, list):
        raw_items = parsed
    elif isinstance(parsed, dict):
        raw_items = next(
            (parsed[k] for k in ("rows", "items", "issues", "tickets", "feedbacks") if parsed.get(k)),
            [parsed],
        )
    else:
        raise TypeError("Format JSON non supporté : tableau ou objet attendu.")
    return [_normalize_row(item) for item in raw_items if isinstance(item, dict)]


def _extract_text(row: dict[str, Any]) -> str:
    title = _pick_str(row, ("summary", "title", "subject"))
    body = _pick_str(row, ("text", "description", "body", "comment", "message", "content", "feedback"))
    if title and body and title.lower() not in body.lower():
        return f"{title} — {body}"
    return body or title


def import_feedback_file(
    svc: ServiceContainer,
    fmt: ImportFormat,
    content: str,
    source_hint: str = "auto",
) -> dict[str, Any]:
    """Parse CSV/JSON rows, enforce Layer 0 PO-I07 + System-1 triage, and reconcile features."""
    rows = _parse_rows(fmt, content)
    if len(rows) > MAX_IMPORT_ROWS:
        raise ValueError(f"Trop de lignes ({len(rows)} > limite {MAX_IMPORT_ROWS}).")
    source_detected = _detect_source(rows, fmt, source_hint)

    imported_count = 0
    quarantined_count = 0
    valid_count = 0
    feedback_ids: list[str] = []
    valid_themes: set[str] = set()
    valid_arr_by_theme: dict[str, int] = {}

    for row in rows:
        text = _extract_text(row)
        if len(text) < 5:
            continue
        segment = _normalize_segment(_pick_str(row, ("segment", "tier", "plan", "customer_segment"), "mid_market"))
        arr_eur = _parse_arr_eur(row, segment)
        company = _pick_str(row, ("company", "organization", "account", "customer", "client", "org"), "Client Import")
        author_role = _pick_str(row, ("author_role", "role", "requester", "reporter", "author"), f"Import ({source_detected})")
        channel = _normalize_channel(_pick_str(row, ("channel", "source", "origin")), source_detected)
        language = _normalize_language(_pick_str(row, ("language", "lang", "locale")), text)
        req = FeedbackCreateRequest(
            text=text[:4000], channel=channel, language=language, segment=segment,
            arr_eur=arr_eur, company=company, author_role=author_role, mode="offline",
        )
        res = svc.ingestion.ingest_feedback(req)
        imported_count += 1
        feedback_ids.append(res.feedback.id)
        if res.quarantined:
            quarantined_count += 1
        else:
            valid_count += 1
            valid_themes.add(res.feedback.theme)
            valid_arr_by_theme[res.feedback.theme] = (
                valid_arr_by_theme.get(res.feedback.theme, 0) + res.feedback.arr_eur
            )

    if valid_count > 0:
        meta = get_workspace_meta(svc.repo)
        svc.prioritization.prioritize(
            PrioritizeRequest(
                strategy=svc.repo.get_active_strategy(),
                sprint_capacity=int(meta["sprint_capacity"]),
                mode="offline",
            )
        )

    features = svc.repo.list_features()
    imported_set = set(feedback_ids)
    matched_feature_ids: list[str] = []
    matched_themes: set[str] = set()
    for feat in features:
        if feat.theme in valid_themes or any(fid in imported_set for fid in feat.feedback_ids):
            matched_feature_ids.append(feat.id)
            matched_themes.add(feat.theme)

    reconciled_arr_eur = sum(valid_arr_by_theme.get(theme, 0) for theme in matched_themes)
    return {
        "imported_count": imported_count,
        "quarantined_count": quarantined_count,
        "valid_count": valid_count,
        "matched_feature_ids": matched_feature_ids,
        "reconciled_arr_eur": reconciled_arr_eur,
        "source_detected": source_detected,
        "feedback_ids": feedback_ids,
    }


def export_backlog_csv(svc: ServiceContainer) -> str:
    """Export prioritized backlog features as clean UTF-8 CSV for Excel/Monday/Jira."""
    features = svc.repo.list_features()
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow([
        "rank", "id", "moscow", "title", "theme", "composite_score", "rice_score",
        "wsjf_score", "story_points", "arr_at_risk_eur", "is_security_compliance", "feedback_ids",
    ])
    for feat in features:
        writer.writerow([
            feat.rank, feat.id, feat.moscow, neutralize_csv_cell(feat.title), feat.theme,
            f"{feat.composite_score:.2f}", f"{feat.rice_score:.2f}", f"{feat.wsjf_score:.2f}",
            feat.story_points, feat.arr_at_risk_eur, str(feat.is_security_compliance).lower(),
            ";".join(feat.feedback_ids),
        ])
    return buf.getvalue()
