"""HITL Harness Feedback Ledger with automatic PO-I06 PII redaction and quorum tracking."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any
from uuid import uuid4

from pulsepo.constants.policy import HARNESS_OUTER_LOOP_QUORUM, PII_PATTERNS

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer

VALID_TARGET_TYPES = frozenset({"story", "copilot", "feature", "feedback"})
VALID_SIGNAL_TYPES = frozenset({"THUMBS_SIGNAL", "PO_EDIT_VERIFIED", "SPRINT_OUTCOME_VERIFIED"})
VALID_RATINGS = frozenset({"up", "down", "edited"})


def redact_pii_text(text: str | None) -> tuple[str | None, bool]:
    """Redact emails, phone numbers, API keys, and IBANs before persistence (PO-I06)."""
    if text is None:
        return None, False
    redacted = text
    changed = False
    for label, pattern in PII_PATTERNS:
        new_text, count = pattern.subn(f"[REDACTED_{label.upper()}]", redacted)
        if count > 0:
            redacted = new_text
            changed = True
    return redacted, changed


def record_harness_feedback(svc: ServiceContainer, payload: dict[str, Any]) -> dict[str, Any]:
    """Record a HITL PO signal in SQLite with PO-I06 PII redaction and PO-I09 story guard."""
    target_type = str(payload.get("target_type", "")).strip()
    if target_type not in VALID_TARGET_TYPES:
        raise ValueError(
            f"target_type invalide '{target_type}' (attendu : {sorted(VALID_TARGET_TYPES)})."
        )

    target_id = str(payload.get("target_id", "")).strip()
    if not target_id:
        raise ValueError("target_id est obligatoire.")

    signal_type = str(payload.get("signal_type", "THUMBS_SIGNAL")).strip()
    if signal_type not in VALID_SIGNAL_TYPES:
        raise ValueError(
            f"signal_type invalide '{signal_type}' (attendu : {sorted(VALID_SIGNAL_TYPES)})."
        )

    default_rating = "edited" if signal_type == "PO_EDIT_VERIFIED" else "up"
    rating = str(payload.get("rating", default_rating)).strip()
    if rating not in VALID_RATINGS:
        raise ValueError(f"rating invalide '{rating}' (attendu : {sorted(VALID_RATINGS)}).")

    raw_reason = str(payload.get("reason_tag", "")).strip()
    raw_draft = payload.get("draft_ai")
    raw_accepted = payload.get("accepted_po")
    draft_str = str(raw_draft) if raw_draft is not None else None
    accepted_str = str(raw_accepted) if raw_accepted is not None else None

    clean_reason, r_hit = redact_pii_text(raw_reason)
    clean_draft, d_hit = redact_pii_text(draft_str)
    clean_accepted, a_hit = redact_pii_text(accepted_str)
    pii_redacted = bool(r_hit or d_hit or a_hit)

    event_id = f"HF-{uuid4().hex[:8].upper()}"
    created_at = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    with svc.repo.connect() as conn:
        conn.execute(
            """
            INSERT INTO po_feedback_events (
                id, created_at, target_type, target_id, signal_type,
                rating, reason_tag, draft_ai, accepted_po, pii_redacted
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                event_id,
                created_at,
                target_type,
                target_id,
                signal_type,
                rating,
                clean_reason or "",
                clean_draft,
                clean_accepted,
                int(pii_redacted),
            ),
        )

    # Update story markdown_export ONLY when explicitly confirmed by PO (PO-I09)
    confirm_human = bool(payload.get("confirm_human", False))
    story_updated = False
    if (
        signal_type == "PO_EDIT_VERIFIED"
        and target_type == "story"
        and clean_accepted
        and confirm_human
    ):
        story = svc.repo.get_story(target_id)
        if story is not None:
            story.markdown_export = clean_accepted
            svc.repo.save_story(story)
            story_updated = True

    event_dict = {
        "id": event_id,
        "created_at": created_at,
        "target_type": target_type,
        "target_id": target_id,
        "signal_type": signal_type,
        "rating": rating,
        "reason_tag": clean_reason or "",
        "draft_ai": clean_draft,
        "accepted_po": clean_accepted,
        "pii_redacted": pii_redacted,
    }
    summary = get_harness_summary(svc)
    return {
        "event": event_dict,
        "pii_redacted": pii_redacted,
        "story_updated": story_updated,
        "summary": summary,
    }


def get_harness_summary(svc: ServiceContainer) -> dict[str, Any]:
    """Return aggregated HITL harness metrics and outer-loop quorum status."""
    with svc.repo.connect() as conn:
        rows = conn.execute(
            "SELECT * FROM po_feedback_events ORDER BY created_at DESC, id DESC"
        ).fetchall()

    total_events = len(rows)
    thumbs_up = sum(1 for r in rows if str(r["rating"]) == "up")
    thumbs_down = sum(1 for r in rows if str(r["rating"]) == "down")
    po_edits_count = sum(
        1
        for r in rows
        if str(r["signal_type"]) == "PO_EDIT_VERIFIED" or str(r["rating"]) == "edited"
    )
    thumbs_total = thumbs_up + thumbs_down
    if thumbs_total > 0:
        agreement_rate = round(thumbs_up / thumbs_total, 4)
    elif total_events > 0:
        agreement_rate = round((total_events - thumbs_down) / total_events, 4)
    else:
        agreement_rate = 0.0

    recent_events = [
        {
            "id": str(r["id"]),
            "created_at": str(r["created_at"]),
            "target_type": str(r["target_type"]),
            "target_id": str(r["target_id"]),
            "signal_type": str(r["signal_type"]),
            "rating": str(r["rating"]),
            "reason_tag": str(r["reason_tag"]),
            "draft_ai": r["draft_ai"],
            "accepted_po": r["accepted_po"],
            "pii_redacted": bool(r["pii_redacted"]),
        }
        for r in rows[:20]
    ]

    return {
        "total_events": total_events,
        "thumbs_up": thumbs_up,
        "thumbs_down": thumbs_down,
        "po_edits_count": po_edits_count,
        "agreement_rate": agreement_rate,
        "outer_loop_quorum": HARNESS_OUTER_LOOP_QUORUM,
        "quorum_ready": total_events >= HARNESS_OUTER_LOOP_QUORUM,
        "recent_events": recent_events,
    }
