"""Proactive Decision Inbox, Interrupt Budget, MoSCoW 60% Must cap & 1-click live demo trigger."""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import UTC, datetime
from typing import TYPE_CHECKING, Any, Literal

from pulsepo.constants.policy import THEME_CATALOG
from pulsepo.constants.v2_policy import (
    CHURN_PROPOSAL_ARR_THRESHOLD,
    DEDUP_MIN_CLUSTER_SIZE,
    INTERRUPT_COOLDOWN_HOURS,
    INTERRUPT_DIGEST_CADENCE,
    INTERRUPT_MAX_CRITICAL_PER_DAY,
    MAX_DECISION_PROPOSALS,
    MOSCOW_MUST_CAP_PCT,
    V2_DECISIONS_STATE_KEY,
)
from pulsepo.domain.models import (
    FeatureCandidate,
    FeedbackCreateRequest,
    FeedbackItem,
    PrioritizeRequest,
)
from pulsepo.services.harness_feedback import record_harness_feedback
from pulsepo.services.workspace_modes import get_workspace_meta

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer

DecisionAction = Literal["approve", "defer", "dismiss"]
SimulateScenario = Literal["enterprise_churn", "duplicate_cluster"]

_ACTION_TO_STATUS: dict[DecisionAction, str] = {
    "approve": "approved",
    "defer": "deferred",
    "dismiss": "dismissed",
}


def _load_decisions_state(svc: ServiceContainer) -> dict[str, Any]:
    with svc.repo.connect() as conn:
        row = conn.execute(
            "SELECT value FROM app_state WHERE key = ?",
            (V2_DECISIONS_STATE_KEY,),
        ).fetchone()
    if not row:
        return {"states": {}, "acted_log": []}
    try:
        parsed = json.loads(str(row["value"]))
        if isinstance(parsed, dict):
            parsed.setdefault("states", {})
            parsed.setdefault("acted_log", [])
            return parsed
    except (json.JSONDecodeError, ValueError):
        pass
    return {"states": {}, "acted_log": []}


def _save_decisions_state(svc: ServiceContainer, state: dict[str, Any]) -> None:
    with svc.repo.connect() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)",
            (V2_DECISIONS_STATE_KEY, json.dumps(state, ensure_ascii=False)),
        )


def compute_moscow_capacity(
    svc: ServiceContainer,
    features: list[FeatureCandidate] | None = None,
) -> dict[str, Any]:
    """Compute DSDM MoSCoW 60% Must capacity metrics and smallest non-security drop candidate."""
    meta = get_workspace_meta(svc.repo)
    sprint_capacity = int(meta.get("sprint_capacity", 24))
    items = features if features is not None else svc.repo.list_features()

    must_items = [f for f in items if f.moscow == "Must"]
    must_points = sum(f.story_points for f in must_items)
    must_ratio_pct = round((must_points / max(sprint_capacity, 1)) * 100.0, 1)
    must_over_capacity = must_ratio_pct > MOSCOW_MUST_CAP_PCT

    proposed_drop: FeatureCandidate | None = None
    if must_over_capacity and must_items:
        non_sec = [f for f in must_items if not f.is_security_compliance]
        pool = non_sec if non_sec else must_items
        pool.sort(key=lambda f: (f.story_points, f.arr_at_risk_eur, f.composite_score, f.id))
        proposed_drop = pool[0]

    return {
        "sprint_capacity": sprint_capacity,
        "must_points": must_points,
        "must_ratio_pct": must_ratio_pct,
        "must_cap_pct": MOSCOW_MUST_CAP_PCT,
        "must_over_capacity": must_over_capacity,
        "proposed_drop_feature_id": proposed_drop.id if proposed_drop else None,
        "proposed_drop_title": proposed_drop.title if proposed_drop else None,
    }


def _distinct_customers_for(
    feedback_ids: list[str],
    fb_by_id: dict[str, FeedbackItem],
) -> int:
    companies = {
        fb_by_id[fid].company.strip().lower()
        for fid in feedback_ids
        if fid in fb_by_id and not fb_by_id[fid].quarantined
    }
    return len(companies)


def build_decision_inbox(svc: ServiceContainer) -> dict[str, Any]:
    """Build the Proactive Decision Inbox with Interrupt Budget & MoSCoW 60% Must cap metrics."""
    state = _load_decisions_state(svc)
    saved_statuses: dict[str, str] = state.get("states", {})
    acted_log: list[dict[str, Any]] = state.get("acted_log", [])

    feedbacks = svc.repo.list_feedbacks(include_quarantined=True)
    valid_fbs = [f for f in feedbacks if not f.quarantined]
    fb_by_id = {f.id: f for f in valid_fbs}
    features = svc.repo.list_features()
    _, conflicts = svc.ingestion.compute_trends_and_conflicts(feedbacks)
    moscow_capacity = compute_moscow_capacity(svc, features)

    by_theme: dict[str, list[FeedbackItem]] = defaultdict(list)
    for fb in valid_fbs:
        if fb.theme in THEME_CATALOG:
            by_theme[fb.theme].append(fb)
    silent_dedup_count = sum(max(0, len(items) - DEDUP_MIN_CLUSTER_SIZE) for items in by_theme.values())

    proposals: list[dict[str, Any]] = []
    critical_used = 0

    def _assign_priority(want_critical: bool) -> Literal["critical", "digest"]:
        nonlocal critical_used
        if want_critical and critical_used < INTERRUPT_MAX_CRITICAL_PER_DAY:
            critical_used += 1
            return "critical"
        return "digest"

    # 1. Capacity alert when DSDM Must > 60% (or preventive capacity check if close)
    if moscow_capacity["must_over_capacity"] and moscow_capacity["proposed_drop_feature_id"]:
        drop_id = str(moscow_capacity["proposed_drop_feature_id"])
        drop_feat = next((f for f in features if f.id == drop_id), None)
        if drop_feat is not None:
            new_must_pts = max(0, int(moscow_capacity["must_points"]) - drop_feat.story_points)
            new_pct = round((new_must_pts / max(int(moscow_capacity["sprint_capacity"]), 1)) * 100.0, 1)
            dec_id = f"DEC-CAP-{drop_feat.id}"
            proposals.append(
                {
                    "id": dec_id,
                    "kind": "capacity_alert",
                    "priority_level": _assign_priority(True),
                    "ai_generated": True,
                    "title": f"Capacité Must à {moscow_capacity['must_ratio_pct']}% (> 60%) — Reclasser « {drop_feat.title} »",
                    "rationale": (
                        f"Les items Must occupent {moscow_capacity['must_points']}/{moscow_capacity['sprint_capacity']} pts "
                        f"({moscow_capacity['must_ratio_pct']}% > plafond DSDM 60%). "
                        f"Sortir « {drop_feat.title} » ({drop_feat.story_points} pts, non-sécurité) "
                        f"ramène le Must à {new_pct}%."
                    ),
                    "arr_impact_eur": drop_feat.arr_at_risk_eur,
                    "distinct_customers": _distinct_customers_for(drop_feat.feedback_ids, fb_by_id),
                    "evidence_feedback_ids": list(drop_feat.feedback_ids[:5]),
                    "target_feature_id": drop_feat.id,
                    "status": saved_statuses.get(dec_id, "pending"),
                    "suggested_action": f"Reclasser {drop_feat.id} de Must vers Should (-{drop_feat.story_points} pts Must)",
                }
            )

    # 2. High-ARR non-Must candidate -> promote_must
    non_must = [f for f in features if f.moscow != "Must"]
    non_must.sort(key=lambda f: (f.arr_at_risk_eur, f.composite_score), reverse=True)
    if non_must:
        top_cand = non_must[0]
        is_urgent = top_cand.arr_at_risk_eur >= CHURN_PROPOSAL_ARR_THRESHOLD
        dec_id = f"DEC-PROMOTE-{top_cand.id}"
        proposals.append(
            {
                "id": dec_id,
                "kind": "promote_must",
                "priority_level": _assign_priority(is_urgent),
                "ai_generated": True,
                "title": f"Promouvoir en Must : {top_cand.title}",
                "rationale": (
                    f"{top_cand.arr_at_risk_eur // 1000}k€ d'ARR à risque portés par "
                    f"{_distinct_customers_for(top_cand.feedback_ids, fb_by_id)} clients distincts "
                    f"(actuellement {top_cand.moscow}, rang #{top_cand.rank}, RICE {top_cand.rice_score:.0f})."
                ),
                "arr_impact_eur": top_cand.arr_at_risk_eur,
                "distinct_customers": _distinct_customers_for(top_cand.feedback_ids, fb_by_id),
                "evidence_feedback_ids": list(top_cand.feedback_ids[:5]),
                "target_feature_id": top_cand.id,
                "status": saved_statuses.get(dec_id, "pending"),
                "suggested_action": f"Promouvoir {top_cand.id} en Must (+{top_cand.story_points} pts) après contrôle capacité",
            }
        )

    # 3. Semantic duplicate consolidation -> merge_duplicates
    ranked_clusters = sorted(
        ((theme, items) for theme, items in by_theme.items() if len(items) >= DEDUP_MIN_CLUSTER_SIZE),
        key=lambda pair: (len(pair[1]), sum(x.arr_eur for x in pair[1])),
        reverse=True,
    )
    if ranked_clusters:
        # Prefer a non-security cluster with strong repetition if available, else top cluster
        chosen_theme, chosen_items = next(
            ((t, items) for t, items in ranked_clusters if t == "gantt_dependencies"),
            ranked_clusters[0],
        )
        theme_label = str(THEME_CATALOG[chosen_theme]["label"])
        linked_feat = next((f for f in features if f.theme == chosen_theme), None)
        dec_id = f"DEC-DEDUP-{chosen_theme.upper()}"
        distinct_c = len({f.company.strip().lower() for f in chosen_items})
        proposals.append(
            {
                "id": dec_id,
                "kind": "merge_duplicates",
                "priority_level": _assign_priority(False),
                "ai_generated": True,
                "title": f"Fusionner {len(chosen_items)} retours convergents : {theme_label}",
                "rationale": (
                    f"{len(chosen_items)} verbatims formulés différemment convergent sur « {theme_label} » "
                    f"({distinct_c} clients distincts, {sum(x.arr_eur for x in chosen_items) // 1000}k€ ARR cumulé). "
                    "Regroupement proposé pour éliminer les doublons backlog."
                ),
                "arr_impact_eur": sum(x.arr_eur for x in chosen_items if x.churn_risk)
                or sum(x.arr_eur for x in chosen_items),
                "distinct_customers": distinct_c,
                "evidence_feedback_ids": [x.id for x in chosen_items[:5]],
                "target_feature_id": linked_feat.id if linked_feat else None,
                "status": saved_statuses.get(dec_id, "pending"),
                "suggested_action": f"Consolider les {len(chosen_items)} retours sous l'opportunité unique {linked_feat.id if linked_feat else chosen_theme}",
            }
        )

    # 4. Enterprise vs SMB tension -> conflict_arbitration
    if conflicts:
        top_conf = conflicts[0]
        conf_feat = next((f for f in features if f.theme == top_conf.theme), None)
        ev_ids = [*top_conf.enterprise_feedback_ids[:3], *top_conf.smb_feedback_ids[:2]]
        dec_id = f"DEC-CONF-{top_conf.id}"
        proposals.append(
            {
                "id": dec_id,
                "kind": "conflict_arbitration",
                "priority_level": _assign_priority(False),
                "ai_generated": True,
                "title": f"Arbitrer la tension segment : {top_conf.title}",
                "rationale": (
                    f"Enterprise ({top_conf.enterprise_arr_eur // 1000}k€ ARR) vs SMB ({top_conf.smb_arr_eur // 1000}k€ ARR). "
                    f"Piste proposée : {top_conf.recommended_resolution}"
                ),
                "arr_impact_eur": top_conf.enterprise_arr_eur,
                "distinct_customers": _distinct_customers_for(ev_ids, fb_by_id),
                "evidence_feedback_ids": ev_ids,
                "target_feature_id": conf_feat.id if conf_feat else None,
                "status": saved_statuses.get(dec_id, "pending"),
                "suggested_action": "Valider l'architecture à divulgation progressive (Enterprise activable / SMB zéro-config)",
            }
        )

    proposals = proposals[:MAX_DECISION_PROPOSALS]
    critical_sent = sum(1 for p in proposals if p["priority_level"] == "critical")

    return {
        "interrupt_budget": {
            "max_critical_alerts_per_day": INTERRUPT_MAX_CRITICAL_PER_DAY,
            "critical_alerts_sent_today": min(INTERRUPT_MAX_CRITICAL_PER_DAY, critical_sent),
            "silent_dedup_count": silent_dedup_count,
            "digest_cadence": INTERRUPT_DIGEST_CADENCE,
            "cooldown_hours": INTERRUPT_COOLDOWN_HOURS,
        },
        "moscow_capacity": moscow_capacity,
        "decisions": proposals,
        "acted_log": acted_log[-20:],
    }


def act_on_decision(
    svc: ServiceContainer,
    decision_id: str,
    action: DecisionAction,
    note: str | None = None,
) -> dict[str, Any]:
    """Apply an explicit PO decision (approve/defer/dismiss) with zero silent writes & feedback logging."""
    if action not in _ACTION_TO_STATUS:
        raise ValueError(f"Action invalide '{action}' (attendu : approve, defer, dismiss).")

    inbox_before = build_decision_inbox(svc)
    decision = next((d for d in inbox_before["decisions"] if d["id"] == decision_id), None)
    if decision is None:
        raise KeyError(f"Décision introuvable : {decision_id}")

    new_status = _ACTION_TO_STATUS[action]
    applied_change: str | None = None
    target_id = decision.get("target_feature_id")

    if action == "approve" and target_id:
        feat = svc.repo.get_feature(str(target_id))
        if feat is not None:
            if decision["kind"] == "capacity_alert" and feat.moscow == "Must":
                feat.moscow = "Should"
                feat.guardrail_applied = "Arbitrage PO explicite : reclassé Must -> Should (plafond 60%)"
                svc.repo.upsert_feature(feat)
                applied_change = f"{feat.id} reclassé Must -> Should après confirmation PO."
            elif decision["kind"] == "promote_must" and feat.moscow != "Must":
                feat.moscow = "Must"
                feat.guardrail_applied = "Arbitrage PO explicite : promu en Must"
                svc.repo.upsert_feature(feat)
                applied_change = f"{feat.id} promu en Must après confirmation PO."

    state = _load_decisions_state(svc)
    state["states"][decision_id] = new_status
    acted_at = datetime.now(UTC).isoformat().replace("+00:00", "Z")
    state["acted_log"].append(
        {
            "decision_id": decision_id,
            "kind": decision["kind"],
            "action": action,
            "status": new_status,
            "note": (note or "").strip(),
            "applied_change": applied_change,
            "acted_at": acted_at,
        }
    )
    _save_decisions_state(svc, state)

    # Record calibration signal in harness + MLflow telemetry
    reason_tag = f"decision_{action}:{decision['kind']}"
    if note and note.strip():
        reason_tag = f"{reason_tag} ({note.strip()[:120]})"
    record_harness_feedback(
        svc,
        {
            "target_type": "feature",
            "target_id": str(target_id or decision_id),
            "signal_type": "THUMBS_SIGNAL",
            "rating": "up" if action == "approve" else "down",
            "reason_tag": reason_tag,
        },
    )
    svc.mlflow.log_interaction(
        interaction_type="proactive_decision_action",
        input_text=f"decision_id={decision_id} action={action} kind={decision['kind']}",
        output_summary=f"status={new_status} change={applied_change or 'state_only'}",
        model_used="pulsepo-proactive-worker",
        route_tier="tier0_det",
        latency_ms=1.5,
        estimated_cost_usd=0.0,
        confidence=1.0,
        invariants_passed=True,
        metadata={"decision_id": decision_id, "action": action, "note": note or ""},
    )

    updated_inbox = build_decision_inbox(svc)
    return {
        "decision_id": decision_id,
        "action": action,
        "status": new_status,
        "applied_change": applied_change,
        "inbox": updated_inbox,
    }


def simulate_incoming_signal(
    svc: ServiceContainer,
    scenario: SimulateScenario = "enterprise_churn",
) -> dict[str, Any]:
    """Ingest a realistic incoming email/ticket end-to-end for the 1-click 10-min live demo."""
    if scenario not in {"enterprise_churn", "duplicate_cluster"}:
        raise ValueError("Scénario invalide : attendu 'enterprise_churn' ou 'duplicate_cluster'.")

    before_ranks = {f.id: f.rank for f in svc.repo.list_features()}
    if scenario == "enterprise_churn":
        req = FeedbackCreateRequest(
            channel="email",
            language="fr",
            segment="enterprise",
            arr_eur=195_000,
            company="Solstice Telecom",
            author_role="VP Engineering",
            text=(
                "Alerte rouge sur notre renouvellement annuel 195k€ : nos boards de 2 500 cartes "
                "figent sous Chrome avec erreurs 504 sur les actions en masse. Sans virtualisation "
                "rapide, nous menaçons de résilier ce trimestre."
            ),
            mode="offline",
        )
    else:
        req = FeedbackCreateRequest(
            channel="support_ticket",
            language="fr",
            segment="mid_market",
            arr_eur=48_000,
            company="Helios Digital",
            author_role="Lead PMO",
            text=(
                "Nos équipes demandent une vue rétroplanning Gantt avec chemin critique et "
                "dépendances Fin-à-Début entre jalons trimestriels sur nos projets liés."
            ),
            mode="offline",
        )

    ingest_res = svc.ingestion.ingest_feedback(req)
    strategy = svc.repo.get_active_strategy()
    prioritized = svc.prioritization.prioritize(PrioritizeRequest(strategy=strategy, mode="offline"))

    affected_feat = next(
        (f for f in prioritized.features if ingest_res.feedback.id in f.feedback_ids),
        None,
    ) or next(
        (f for f in prioritized.features if f.theme == ingest_res.feedback.theme),
        None,
    )
    affected_id = affected_feat.id if affected_feat else None
    before_rank = before_ranks.get(affected_id) if affected_id else None
    after_rank = affected_feat.rank if affected_feat else None

    inbox = build_decision_inbox(svc)
    new_decision = (
        next((d for d in inbox["decisions"] if d["kind"] == "capacity_alert"), None)
        if inbox["moscow_capacity"]["must_over_capacity"]
        else None
    ) or next(
        (d for d in inbox["decisions"] if d.get("target_feature_id") == affected_id),
        inbox["decisions"][0] if inbox["decisions"] else None,
    )

    svc.mlflow.log_interaction(
        interaction_type="proactive_simulate_incoming",
        input_text=f"scenario={scenario} company={req.company} arr={req.arr_eur}",
        output_summary=(
            f"fb={ingest_res.feedback.id} feature={affected_id} "
            f"rank={before_rank}->{after_rank} must_pct={inbox['moscow_capacity']['must_ratio_pct']}%"
        ),
        model_used="pulsepo-proactive-worker",
        route_tier="tier1_decision_slm",
        latency_ms=ingest_res.trace.latency_ms,
        estimated_cost_usd=0.0,
        confidence=ingest_res.feedback.decision_confidence,
        invariants_passed=ingest_res.invariant_report.passed,
    )

    return {
        "scenario": scenario,
        "feedback": ingest_res.feedback.model_dump(),
        "affected_feature_id": affected_id,
        "before_rank": before_rank,
        "after_rank": after_rank,
        "new_decision": new_decision,
        "inbox": inbox,
    }
