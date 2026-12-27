"""Workspace mode management (Demo Kairo PM vs Live custom product workspace)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING, Literal

from pulsepo.constants.policy import PRODUCT_NAME, SPRINT_CAPACITY_CAP, THEME_CATALOG
from pulsepo.domain.models import FeatureCandidate, FeedbackItem
from pulsepo.storage.repository import PulsePORepository

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer

WorkspaceMode = Literal["demo", "live"]


def get_workspace_meta(repo: PulsePORepository) -> dict[str, object]:
    with repo.connect() as conn:
        rows = conn.execute(
            "SELECT key, value FROM app_state WHERE key IN ('product_name', 'workspace_mode', 'sprint_capacity')"
        ).fetchall()
    bag = {str(r["key"]): str(r["value"]) for r in rows}
    raw_cap = bag.get("sprint_capacity", str(SPRINT_CAPACITY_CAP))
    try:
        cap = max(6, min(80, int(raw_cap)))
    except ValueError:
        cap = SPRINT_CAPACITY_CAP
    mode: WorkspaceMode = "live" if bag.get("workspace_mode") == "live" else "demo"
    return {
        "product_name": bag.get("product_name") or PRODUCT_NAME,
        "workspace_mode": mode,
        "sprint_capacity": cap,
    }


def mark_demo_workspace(repo: PulsePORepository) -> None:
    with repo.connect() as conn:
        for key, value in (
            ("product_name", PRODUCT_NAME),
            ("workspace_mode", "demo"),
            ("sprint_capacity", str(SPRINT_CAPACITY_CAP)),
        ):
            conn.execute(
                "INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)",
                (key, value),
            )


def start_blank_workspace(
    svc: ServiceContainer,
    product_name: str,
    sprint_capacity: int = SPRINT_CAPACITY_CAP,
) -> dict[str, object]:
    clean_name = product_name.strip()[:80] or "Mon Produit"
    clean_cap = max(6, min(80, int(sprint_capacity)))
    now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")

    with svc.repo.connect() as conn:
        for table in (
            "feedbacks",
            "feedbacks_fts",
            "features",
            "stories",
            "memory_constraints",
            "memory_proposals",
        ):
            conn.execute(f"DELETE FROM {table}")
        for key, value in (
            ("active_strategy", "balanced"),
            ("product_name", clean_name),
            ("workspace_mode", "live"),
            ("sprint_capacity", str(clean_cap)),
        ):
            conn.execute(
                "INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)",
                (key, value),
            )
        conn.execute(
            """
            INSERT OR REPLACE INTO memory_constraints (
                id, tier, scope, title, rule, source, confirmed, active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "MEM-01",
                "sprint",
                "global",
                f"Capacité Sprint ({clean_cap} pts)",
                (
                    f"Capacité maximale de {clean_cap} story points par sprint ; "
                    "toute User Story > 8 points doit être découpée."
                ),
                "Configuration espace produit",
                1,
                1,
                now_iso,
            ),
        )
    return {"product_name": clean_name, "workspace_mode": "live", "sprint_capacity": clean_cap}


def ensure_feature_for_feedback(
    repo: PulsePORepository,
    fb: FeedbackItem,
) -> FeatureCandidate | None:
    """Create a candidate feature automatically when no existing feature matches a live feedback."""
    if fb.quarantined or fb.is_injection:
        return None
    features = repo.list_features()
    existing_nums = [
        int(f.id.split("-")[1])
        for f in features
        if f.id.startswith("FEAT-") and f.id.split("-")[1].isdigit()
    ]
    next_num = max(existing_nums, default=0) + 1
    meta = THEME_CATALOG.get(fb.theme, {})
    label = str(meta.get("label") or f"Amélioration : {fb.theme.replace('_', ' ').title()}")
    is_sec = bool(meta.get("is_security", False))
    feat = FeatureCandidate(
        id=f"FEAT-{next_num:02d}",
        title=label,
        theme=fb.theme or "other",
        description=f"Sujet détecté à partir des retours clients ({fb.company}) : {fb.text[:220]}",
        segment_focus=fb.segment,
        reach=450 if fb.segment == "smb" else 220,
        impact=2.4 if fb.urgency in {"critical", "high"} else 1.6,
        confidence=max(0.65, fb.decision_confidence),
        effort=2.5 if is_sec else 2.0,
        story_points=5,
        business_value=8 if fb.churn_risk else 6,
        time_criticality=8 if fb.urgency == "critical" else 6,
        risk_reduction=9 if is_sec else 5,
        is_security_compliance=is_sec,
        is_tech_debt=fb.theme == "perf_large_boards",
        arr_at_risk_eur=fb.arr_eur if fb.churn_risk else 0,
        feedback_ids=[fb.id],
    )
    repo.upsert_feature(feat)
    return feat
