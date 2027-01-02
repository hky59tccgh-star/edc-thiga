"""Avocat du Diable: Effort sensitivity flip, single-customer check, RICE bias & Opportunity Cost."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from pulsepo.constants.policy import STRATEGY_PRESETS
from pulsepo.constants.v2_policy import (
    DEFAULT_EFFORT_SENSITIVITY_DELTA,
    EFFORT_AI_HYPOTHESIS_LABEL,
    EFFORT_SCAN_DELTAS,
    MOSCOW_MUST_CAP_PCT,
    REACH_UNIT_LABEL,
)
from pulsepo.domain.models import FeatureCandidate, FeedbackItem
from pulsepo.services.workspace_modes import get_workspace_meta

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer


def _compute_rice(reach: int, impact: float, confidence: float, effort: float) -> float:
    return round((reach * impact * confidence) / max(effort, 0.5), 2)


def _compute_wsjf(feat: FeatureCandidate, effort: float) -> float:
    return round(
        (feat.business_value + feat.time_criticality + feat.risk_reduction) / max(effort, 0.5),
        2,
    )


def _simulate_ranks(
    features: list[FeatureCandidate],
    fb_by_id: dict[str, FeedbackItem],
    strategy: str,
    target_id: str,
    override_effort: float,
) -> dict[str, int]:
    """Deterministically re-rank features with an alternate effort on target_id (zero DB write)."""
    preset = STRATEGY_PRESETS.get(strategy, STRATEGY_PRESETS["balanced"])
    weights: dict[str, float] = preset["weights"]  # type: ignore[assignment]
    seg_boosts: dict[str, float] = preset["segment_boosts"]  # type: ignore[assignment]
    sec_boost = float(preset["security_boost"])  # type: ignore[arg-type]
    debt_boost = float(preset["tech_debt_boost"])  # type: ignore[arg-type]

    raw_rice: dict[str, float] = {}
    raw_wsjf: dict[str, float] = {}
    raw_arr: dict[str, float] = {}

    for f in features:
        eff = override_effort if f.id == target_id else f.effort
        raw_rice[f.id] = _compute_rice(f.reach, f.impact, f.confidence, eff)
        raw_wsjf[f.id] = _compute_wsjf(f, eff)
        linked = [fb_by_id[fid] for fid in f.feedback_ids if fid in fb_by_id]
        total_arr = sum(x.arr_eur for x in linked)
        raw_arr[f.id] = float(f.arr_at_risk_eur * 1.4 + total_arr * 0.25)

    max_rice = max(raw_rice.values(), default=1.0) or 1.0
    max_wsjf = max(raw_wsjf.values(), default=1.0) or 1.0
    max_arr = max(raw_arr.values(), default=1.0) or 1.0

    scored: list[tuple[float, int, float, str]] = []
    for f in features:
        rice_n = (raw_rice[f.id] / max_rice) * 100.0
        wsjf_n = (raw_wsjf[f.id] / max_wsjf) * 100.0
        arr_n = (raw_arr[f.id] / max_arr) * 100.0
        base = (
            weights["rice"] * rice_n
            + weights["wsjf"] * wsjf_n
            + weights["decision_model"] * f.decision_score
            + weights["arr_risk"] * arr_n
        )
        mult = seg_boosts.get(f.segment_focus, 1.0)
        if f.is_security_compliance:
            mult *= sec_boost
        if f.is_tech_debt:
            mult *= debt_boost
        comp = round(min(100.0, base * mult), 2)
        scored.append((comp, f.arr_at_risk_eur, raw_rice[f.id], f.id))

    scored.sort(key=lambda t: (t[0], t[1], t[2]), reverse=True)
    return {fid: idx for idx, (_, _, _, fid) in enumerate(scored, 1)}


def _build_rice_bias_note(
    target: FeatureCandidate,
    features: list[FeatureCandidate],
) -> str:
    rice_sorted = sorted(features, key=lambda f: f.rice_score, reverse=True)
    rice_rank = next((i for i, f in enumerate(rice_sorted, 1) if f.id == target.id), target.rank)
    if target.is_security_compliance:
        return (
            f"Biais RICE détecté : « {target.title} » n'est que #{rice_rank} en RICE pur "
            f"({target.rice_score:.0f}) car l'effort sécurité ({target.effort:.1f}) divise le score ; "
            f"le garde-fou MoSCoW ({target.moscow}) protège cette exigence conformité contre la dépriorisation."
        )
    if target.is_tech_debt:
        return (
            f"Biais RICE dette technique : le score RICE ({target.rice_score:.0f}, rang RICE #{rice_rank}) "
            "pénalise l'effort structurel ; l'arbitrage MoSCoW + coût du délai (WSJF) évite d'accumuler la dette."
        )
    return (
        f"Contrôle biais RICE (#{rice_rank} en RICE pur vs #{target.rank} consolidé) : "
        "vérifiez que le volume Reach n'éclipse pas une exigence Sécurité ou un risque churn Enterprise."
    )


def _compute_opportunity_cost(
    target: FeatureCandidate,
    features: list[FeatureCandidate],
    sprint_capacity: int,
    force_must: bool,
) -> dict[str, Any]:
    must_items = [f for f in features if f.moscow == "Must"]
    current_must_points = sum(f.story_points for f in must_items)
    current_must_pct = round((current_must_points / max(sprint_capacity, 1)) * 100.0, 1)

    added_points = 0 if target.moscow == "Must" else target.story_points
    will_add = force_must or target.moscow != "Must"
    projected_points = current_must_points + (added_points if will_add else 0)
    projected_must_pct = round((projected_points / max(sprint_capacity, 1)) * 100.0, 1)
    would_exceed = projected_must_pct > MOSCOW_MUST_CAP_PCT

    displaced: list[dict[str, Any]] = []
    if would_exceed:
        max_must_pts = int((sprint_capacity * MOSCOW_MUST_CAP_PCT) / 100)
        overflow = max(1, projected_points - max_must_pts)
        candidates = [f for f in must_items if f.id != target.id]
        candidates.sort(key=lambda f: (f.is_security_compliance, f.arr_at_risk_eur, f.story_points, f.id))
        reclaimed = 0
        for cand in candidates:
            displaced.append(
                {
                    "id": cand.id,
                    "title": cand.title,
                    "story_points": cand.story_points,
                    "arr_at_risk_eur": cand.arr_at_risk_eur,
                }
            )
            reclaimed += cand.story_points
            if reclaimed >= overflow:
                break

    return {
        "would_exceed_must_cap": would_exceed,
        "sprint_capacity": sprint_capacity,
        "must_cap_pct": MOSCOW_MUST_CAP_PCT,
        "current_must_pct": current_must_pct,
        "projected_must_pct": projected_must_pct,
        "displaced_features": displaced,
    }


def _build_segment_comparison_props(
    target: FeatureCandidate,
    valid_fbs: list[FeedbackItem],
) -> dict[str, Any]:
    theme_fbs = [f for f in valid_fbs if f.theme == target.theme]
    ent = [f for f in theme_fbs if f.segment == "enterprise"]
    smb = [f for f in theme_fbs if f.segment == "smb"]
    return {
        "title": f"Comparatif Enterprise vs SMB — {target.title}",
        "subtitle": f"Basé sur {len(theme_fbs)} retour(s) vérifié(s) du thème {target.theme}",
        "columns": [
            {
                "segment_label": "Enterprise",
                "feedback_count": len(ent),
                "arr_eur": sum(f.arr_eur for f in ent),
                "key_quote": ent[0].text[:160] if ent else "Aucun verbatim Enterprise direct sur ce thème.",
            },
            {
                "segment_label": "SMB",
                "feedback_count": len(smb),
                "arr_eur": sum(f.arr_eur for f in smb),
                "key_quote": smb[0].text[:160] if smb else "Aucun verbatim SMB direct sur ce thème.",
            },
        ],
        "recommendation_summary": (
            "Privilégier une activation progressive Enterprise sans alourdir l'expérience SMB."
            if ent and smb
            else f"Signal concentré sur le segment {target.segment_focus}."
        ),
    }


def run_devils_advocate(
    svc: ServiceContainer,
    feature_id: str,
    simulated_effort: float | None = None,
    force_must: bool = False,
) -> dict[str, Any]:
    """Run deterministic Devil's Advocate analysis with sensitivity flip, opportunity cost & Zod patches."""
    target = svc.repo.get_feature(feature_id)
    if target is None:
        raise KeyError(f"Feature introuvable : {feature_id}")

    features = svc.repo.list_features()
    valid_fbs = svc.repo.list_feedbacks(include_quarantined=False)
    fb_by_id = {f.id: f for f in valid_fbs}
    strategy = svc.repo.get_active_strategy()
    sprint_capacity = int(get_workspace_meta(svc.repo).get("sprint_capacity", 24))

    current_rank = target.rank if target.rank > 0 else 1
    current_rice = _compute_rice(target.reach, target.impact, target.confidence, target.effort)
    sim_effort = (
        max(0.5, round(float(simulated_effort), 2))
        if simulated_effort is not None
        else round(target.effort + DEFAULT_EFFORT_SENSITIVITY_DELTA, 2)
    )
    simulated_rice = _compute_rice(target.reach, target.impact, target.confidence, sim_effort)
    sim_ranks = _simulate_ranks(features, fb_by_id, strategy, target.id, sim_effort)
    simulated_rank = sim_ranks.get(target.id, current_rank)

    # Scan for exact Effort Sensitivity Flip threshold
    flip_effort_threshold: float | None = None
    for delta in EFFORT_SCAN_DELTAS:
        probe_effort = round(target.effort + delta, 2)
        probe_ranks = _simulate_ranks(features, fb_by_id, strategy, target.id, probe_effort)
        if probe_ranks.get(target.id, current_rank) != current_rank:
            flip_effort_threshold = probe_effort
            break

    if simulated_rank != current_rank:
        sensitivity_summary = (
            f"Bascule de rang confirmée : si l'Effort passe de {target.effort:.1f} à {sim_effort:.1f}, "
            f"le RICE passe de {current_rice:.1f} à {simulated_rice:.1f} et le rang passe de #{current_rank} à #{simulated_rank}."
        )
    elif flip_effort_threshold is not None:
        sensitivity_summary = (
            f"À Effort {sim_effort:.1f}, le RICE passe de {current_rice:.1f} à {simulated_rice:.1f} (rang #{current_rank} maintenu). "
            f"Le classement bascule dès Effort = {flip_effort_threshold:.1f}."
        )
    else:
        sensitivity_summary = (
            f"Si l'Effort passe de {target.effort:.1f} à {sim_effort:.1f}, le RICE passe de {current_rice:.1f} "
            f"à {simulated_rice:.1f} sans inverser le rang #{current_rank}."
        )

    linked = [fb_by_id[fid] for fid in target.feedback_ids if fid in fb_by_id]
    distinct_companies = sorted({f.company.strip() for f in linked if f.company.strip()})
    distinct_customers = len(distinct_companies)
    single_customer_warning: str | None = None
    if distinct_customers <= 1:
        who = distinct_companies[0] if distinct_companies else "aucun client identifié"
        single_customer_warning = (
            f"Attention : signal porté par un seul client ({who}) sur {len(linked)} retour(s) — "
            "validez la représentativité marché avant d'engager le sprint."
        )

    rice_bias_note = _build_rice_bias_note(target, features)
    opportunity_cost = _compute_opportunity_cost(target, features, sprint_capacity, force_must)

    ui_patches: list[dict[str, Any]] = [
        {
            "op": "upsert_node",
            "node_id": f"devils-advocate-{target.id}",
            "component": "DevilsAdvocateDrawer",
            "props": {
                "feature_id": target.id,
                "feature_title": target.title,
                "reach_unit": REACH_UNIT_LABEL,
                "effort_validated_by_dev": False,
                "effort_confidence_label": EFFORT_AI_HYPOTHESIS_LABEL,
                "current_effort": target.effort,
                "simulated_effort": sim_effort,
                "current_rice": current_rice,
                "simulated_rice": simulated_rice,
                "current_rank": current_rank,
                "simulated_rank": simulated_rank,
                "flip_effort_threshold": flip_effort_threshold,
                "sensitivity_summary": sensitivity_summary,
                "distinct_customers": distinct_customers,
                "single_customer_warning": single_customer_warning,
                "rice_bias_note": rice_bias_note,
            },
        },
        {
            "op": "upsert_node",
            "node_id": f"opportunity-cost-{target.id}",
            "component": "OpportunityCostBanner",
            "props": {
                "incoming_feature_id": target.id,
                "incoming_title": target.title,
                "incoming_points": target.story_points,
                "would_exceed_must_cap": opportunity_cost["would_exceed_must_cap"],
                "current_must_pct": opportunity_cost["current_must_pct"],
                "projected_must_pct": opportunity_cost["projected_must_pct"],
                "displaced_features": opportunity_cost["displaced_features"],
            },
        },
        {
            "op": "patch_props",
            "node_id": f"comparison-split-{target.id}",
            "component": "ComparisonSplitCard",
            "props": _build_segment_comparison_props(target, valid_fbs),
        },
    ]

    return {
        "feature_id": target.id,
        "feature_title": target.title,
        "reach_unit": REACH_UNIT_LABEL,
        "effort_validated_by_dev": False,
        "effort_confidence_label": EFFORT_AI_HYPOTHESIS_LABEL,
        "current_effort": target.effort,
        "simulated_effort": sim_effort,
        "current_rice": current_rice,
        "simulated_rice": simulated_rice,
        "current_rank": current_rank,
        "simulated_rank": simulated_rank,
        "flip_effort_threshold": flip_effort_threshold,
        "sensitivity_summary": sensitivity_summary,
        "distinct_customers": distinct_customers,
        "distinct_companies": distinct_companies,
        "single_customer_warning": single_customer_warning,
        "rice_bias_note": rice_bias_note,
        "opportunity_cost": opportunity_cost,
        "ui_patches": ui_patches,
    }
