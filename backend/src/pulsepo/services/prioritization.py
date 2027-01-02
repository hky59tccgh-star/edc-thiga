"""Deterministic RICE/WSJF/MoSCoW + System-1 Decision Model Prioritization Engine."""

from __future__ import annotations

import time

from pulsepo.constants.policy import (
    HIGH_CHURN_ARR_THRESHOLD,
    MAX_SPRINT_STORY_POINTS,
    STRATEGY_PRESETS,
)
from pulsepo.domain.models import (
    DecisionAudit,
    FeatureCandidate,
    MoscowPriority,
    PipelineTrace,
    PrioritizeRequest,
    PrioritizeResponse,
)
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.services.ingestion import compute_distinct_at_risk_arr
from pulsepo.services.invariants import validate_prioritization
from pulsepo.storage.repository import PulsePORepository


def _normalize_weights(base: dict[str, float], custom: dict[str, float] | None) -> dict[str, float]:
    merged = dict(base)
    if custom:
        for key in ("rice", "wsjf", "decision_model", "arr_risk"):
            if key in custom and custom[key] >= 0:
                merged[key] = float(custom[key])
    total = sum(merged.values())
    if total <= 0:
        return dict(base)
    return {k: round(v / total, 4) for k, v in merged.items()}


class PrioritizationService:
    """Computes What-If RICE/WSJF/MoSCoW prioritization with PO-I07 & PO-I08 guardrails."""

    def __init__(
        self,
        repo: PulsePORepository,
        decision_client: DecisionClient,
    ) -> None:
        self.repo = repo
        self.decision_client = decision_client

    def prioritize(self, req: PrioritizeRequest) -> PrioritizeResponse:
        t0 = time.perf_counter()
        preset = STRATEGY_PRESETS[req.strategy]
        weights = _normalize_weights(
            preset["weights"],  # type: ignore[arg-type]
            req.custom_weights,
        )
        segment_boosts: dict[str, float] = preset["segment_boosts"]  # type: ignore[assignment]
        sec_boost = float(preset["security_boost"])  # type: ignore[arg-type]
        debt_boost = float(preset["tech_debt_boost"])  # type: ignore[arg-type]

        feedbacks = self.repo.list_feedbacks(include_quarantined=True)
        fb_by_id = {f.id: f for f in feedbacks}
        quarantined_ids = {f.id for f in feedbacks if f.quarantined}
        constraints = self.repo.list_memory_constraints(active_only=True)
        has_security_veto = any(
            "sécurité" in c.rule.lower() or "soc2" in c.rule.lower() or "security" in c.rule.lower()
            for c in constraints
        )

        features = self.repo.list_features()
        raw_rice: dict[str, float] = {}
        raw_wsjf: dict[str, float] = {}
        raw_arr: dict[str, float] = {}

        # Step 1: Sanitize feedback links (PO-I07) and compute raw deterministic metrics
        for feat in features:
            clean_ids = [fid for fid in feat.feedback_ids if fid in fb_by_id and fid not in quarantined_ids]
            feat.feedback_ids = clean_ids
            linked = [fb_by_id[fid] for fid in clean_ids]
            feat.arr_at_risk_eur = compute_distinct_at_risk_arr(linked)
            total_linked_arr = sum(f.arr_eur for f in linked)

            rice = round((feat.reach * feat.impact * feat.confidence) / max(feat.effort, 0.5), 2)
            wsjf = round(
                (feat.business_value + feat.time_criticality + feat.risk_reduction) / max(feat.effort, 0.5),
                2,
            )
            feat.rice_score = rice
            feat.wsjf_score = wsjf
            raw_rice[feat.id] = rice
            raw_wsjf[feat.id] = wsjf
            raw_arr[feat.id] = float(feat.arr_at_risk_eur * 1.4 + total_linked_arr * 0.25)

        max_rice = max(raw_rice.values(), default=1.0) or 1.0
        max_wsjf = max(raw_wsjf.values(), default=1.0) or 1.0
        max_arr = max(raw_arr.values(), default=1.0) or 1.0

        # Step 2: Blend normalized RICE, WSJF, ARR risk & System-1 Decision Score
        audits: list[DecisionAudit] = []
        for feat in features:
            dec_score, audit = self.decision_client.score_feature_priority(feat, weights, mode=req.mode)
            feat.decision_score = dec_score
            audits.append(audit)

            rice_norm = (raw_rice[feat.id] / max_rice) * 100.0
            wsjf_norm = (raw_wsjf[feat.id] / max_wsjf) * 100.0
            arr_norm = (raw_arr[feat.id] / max_arr) * 100.0

            base_composite = (
                weights["rice"] * rice_norm
                + weights["wsjf"] * wsjf_norm
                + weights["decision_model"] * dec_score
                + weights["arr_risk"] * arr_norm
            )
            mult = segment_boosts.get(feat.segment_focus, 1.0)
            if feat.is_security_compliance:
                mult *= sec_boost
            if feat.is_tech_debt:
                mult *= debt_boost

            feat.composite_score = round(min(100.0, base_composite * mult), 2)

        # Step 3: Sort & assign MoSCoW + enforce PO-I08 Guardrails
        features.sort(key=lambda f: (f.composite_score, f.arr_at_risk_eur, f.rice_score), reverse=True)
        for idx, feat in enumerate(features, 1):
            feat.rank = idx
            feat.guardrail_applied = None

            if idx <= 3 or feat.composite_score >= 76.0:
                moscow: MoscowPriority = "Must"
            elif idx <= 6 or feat.composite_score >= 54.0:
                moscow = "Should"
            elif idx <= 8 or feat.composite_score >= 38.0:
                moscow = "Could"
            else:
                moscow = "Wont"

            # PO-I08 Guardrail: Security/Compliance veto & High-Churn ARR protection
            if moscow == "Wont" and feat.is_security_compliance and has_security_veto:
                moscow = "Should"
                feat.guardrail_applied = "PO-I08 : Veto Sécurité SOC2/RGPD — reclassement Won't -> Should"
            elif moscow == "Wont" and feat.arr_at_risk_eur >= HIGH_CHURN_ARR_THRESHOLD:
                moscow = "Should"
                feat.guardrail_applied = (
                    f"PO-I08 : Protection Churn ({feat.arr_at_risk_eur // 1000}k€ ARR à risque) — "
                    "reclassement Won't -> Should"
                )
            elif feat.is_security_compliance and has_security_veto and feat.arr_at_risk_eur >= 100_000 and moscow != "Must":
                moscow = "Must"
                feat.guardrail_applied = "PO-I08 : Criticité Sécurité + ARR > 100k€ — promotion en Must"

            feat.moscow = moscow
            feat.rationale = self._build_rationale(feat, req.strategy)

        # Step 4: Pack recommended sprint within capacity cap (MEM-03)
        recommended_ids: list[str] = []
        used_points = 0
        for feat in features:
            if feat.moscow in {"Must", "Should"} and used_points + feat.story_points <= req.sprint_capacity:
                recommended_ids.append(feat.id)
                used_points += feat.story_points

        self.repo.save_features(features)
        self.repo.set_active_strategy(req.strategy)

        inv_report = validate_prioritization(features, constraints, quarantined_ids)
        latency = round((time.perf_counter() - t0) * 1000, 2)
        trace = PipelineTrace(
            mode=req.mode,
            route_tier="tier1_decision_slm",
            provider_used=audits[0].engine if audits else "local_calibrated",
            model_used=audits[0].model_name if audits else "pulsepo-priority-score-v1",
            latency_ms=latency,
            estimated_cost_usd=sum(a.estimated_cost_usd for a in audits),
            decision_audits=audits[:4],
            steps=[
                f"Stratégie active : {preset['label']}",
                f"RICE/WSJF recalculés sur {len(features)} features (0 feedback en quarantaine)",
                f"Sprint recommandé : {', '.join(recommended_ids)} ({used_points}/{req.sprint_capacity} pts)",
                f"Garde-fous PO-I07/PO-I08 : {'PASS' if inv_report.passed else 'ALERT'}",
            ],
        )

        return PrioritizeResponse(
            strategy=req.strategy,
            weights_used=weights,
            features=features,
            sprint_capacity=req.sprint_capacity,
            recommended_sprint_ids=recommended_ids,
            recommended_sprint_points=used_points,
            invariant_report=inv_report,
            trace=trace,
        )

    @staticmethod
    def _build_rationale(feat: FeatureCandidate, strategy: str) -> str:
        arr_k = feat.arr_at_risk_eur // 1000
        parts = [
            (
                f"Rang #{feat.rank} ({feat.moscow}) sous stratégie « {STRATEGY_PRESETS[strategy]['label']} » : "
                f"RICE {feat.rice_score:.0f}, WSJF {feat.wsjf_score:.1f}, Decision Gate {feat.decision_score:.0f}/100."
            ),
            (
                f"Appuyée par {len(feat.feedback_ids)} retour(s) vérifié(s) ({', '.join(feat.feedback_ids[:3])}) "
                f"avec {arr_k}k€ d'ARR à risque de churn."
            ),
        ]
        if feat.story_points > MAX_SPRINT_STORY_POINTS:
            parts.append(
                f"Attention capacité : estimée à {feat.story_points} pts (> 8 pts), un découpage en 2 sous-stories est requis."
            )
        if feat.guardrail_applied:
            parts.append(feat.guardrail_applied + ".")
        return " ".join(parts)
