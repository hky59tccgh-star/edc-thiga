"""Multichannel ingestion, Layer 0 quarantine, trend velocity & conflict detection."""

from __future__ import annotations

import time
from collections import Counter, defaultdict
from collections.abc import Iterable
from datetime import UTC, datetime

from pulsepo.constants.policy import THEME_CATALOG
from pulsepo.domain.models import (
    AnalyzeResponse,
    CustomerSegment,
    FeedbackCreateRequest,
    FeedbackCreateResponse,
    FeedbackItem,
    InferenceMode,
    InvariantCheck,
    PipelineTrace,
    SegmentConflict,
    TrendCluster,
)
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.services.invariants import build_report
from pulsepo.services.workspace_modes import ensure_feature_for_feedback
from pulsepo.storage.repository import PulsePORepository

# Domain tension templates used when both Enterprise and SMB feedbacks coexist on a theme
_CONFLICT_METADATA: dict[str, dict[str, str]] = {
    "sso_rbac": {
        "title": "Gouvernance SSO/RBAC Enterprise vs Onboarding 1-clic SMB",
        "enterprise_position": "Exigent SAML 2.0, SCIM, approbations multi-niveaux et cloisonnement strict des projets R&D.",
        "smb_position": "Rejettent les écrans de permissions complexes et exigent une invitation d'équipe en 1 clic (< 3 min).",
        "recommended_resolution": "Architecture à divulgation progressive : mode Zero-Config activé par défaut sur SMB et gouvernance SSO/RBAC activable au niveau Organisation Enterprise.",
    },
    "custom_dashboards": {
        "title": "Reporting COMEX & Exports Audit vs Interface Minimaliste SMB",
        "enterprise_position": "Demandent des widgets KPI personnalisables, pistes d'audit horodatées et exports PDF/CSV planifiés.",
        "smb_position": "Redoutent une 'usine à gaz BI' surchargeant la barre latérale et dégradant la simplicité quotidienne.",
        "recommended_resolution": "Isoler le module 'Analytics & Audit' dans un onglet optionnel masqué par défaut sur les workspaces SMB.",
    },
    "billing_seats": {
        "title": "Facturation Enterprise par Siège/Entité vs Forfait Équipe SMB",
        "enterprise_position": "Demandent une facturation par centre de coûts, bons de commande annuels (PO) et licences différenciées.",
        "smb_position": "Rejettent le paiement par siège pour les freelances occasionnels et demandent un forfait simple avec invités gratuits.",
        "recommended_resolution": "Déployer des invités lecture seule gratuits sur tous les plans + option Facturation Multi-Entités dédiée au palier Enterprise.",
    },
}


def _parse_iso(ts: str) -> datetime:
    try:
        return datetime.fromisoformat(ts)
    except ValueError:
        return datetime.now(UTC)


def compute_distinct_at_risk_arr(feedbacks: Iterable[FeedbackItem]) -> int:
    """Sum max at-risk ARR per distinct customer account, excluding injections/quarantined items."""
    by_account: dict[str, int] = {}
    for fb in feedbacks:
        if fb.is_injection or fb.quarantined or not fb.churn_risk:
            continue
        key = fb.company.strip().lower() or fb.id
        if fb.arr_eur > by_account.get(key, 0):
            by_account[key] = fb.arr_eur
    return sum(by_account.values())


class IngestionService:
    """Handles feedback ingestion, Layer 0 quarantine, trend clustering, and conflicts."""

    def __init__(
        self,
        repo: PulsePORepository,
        decision_client: DecisionClient,
    ) -> None:
        self.repo = repo
        self.decision_client = decision_client

    def ingest_feedback(self, req: FeedbackCreateRequest) -> FeedbackCreateResponse:
        """Ingest one multichannel feedback with Layer 0 anti-injection firewall."""
        t0 = time.perf_counter()
        ev = self.decision_client.evaluate_feedback(
            req.text,
            {"segment": req.segment, "arr_eur": req.arr_eur},
            mode=req.mode,
        )
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        fb_id = self.repo.next_feedback_id()

        route_tier = (
            "tier0_det"
            if ev.is_injection
            else ("tier2_llm_recursive" if ev.recommended_route == "tier2_escalate_po" else "tier1_decision_slm")
        )
        fb = FeedbackItem(
            id=fb_id,
            channel=req.channel,
            language=req.language,
            segment=req.segment,
            arr_eur=req.arr_eur,
            company=req.company,
            author_role=req.author_role,
            created_at=now_iso,
            text=req.text,
            theme=ev.theme,
            urgency=ev.urgency,
            sentiment_score=ev.sentiment_score,
            churn_risk=ev.churn_risk,
            is_injection=ev.is_injection,
            injection_score=ev.injection_score,
            injection_reason=ev.injection_reason,
            quarantined=ev.is_injection,
            decision_confidence=ev.theme_confidence,
            route_tier=route_tier,
        )
        self.repo.upsert_feedback(fb)

        steps = [
            f"Layer 0 scan injection : score={ev.injection_score:.2f} -> {'QUARANTAINE' if ev.is_injection else 'SAIN'}",
        ]

        # Attach legitimate feedback to matching feature candidate (or synthesize one in live mode!)
        if not fb.quarantined:
            features = self.repo.list_features()
            matching = [
                f for f in features
                if f.theme == fb.theme and (f.segment_focus in {fb.segment, "global"} or fb.segment == "mid_market")
            ] or [f for f in features if f.theme == fb.theme]
            if matching:
                target = matching[0]
                if fb.id not in target.feedback_ids:
                    target.feedback_ids.append(fb.id)
                    valid_by_id = {f.id: f for f in self.repo.list_feedbacks(include_quarantined=False)}
                    linked = [valid_by_id[fid] for fid in target.feedback_ids if fid in valid_by_id]
                    target.arr_at_risk_eur = compute_distinct_at_risk_arr(linked)
                    self.repo.upsert_feature(target)
                    steps.append(f"Rattaché automatiquement à {target.id} ({target.theme})")
            else:
                created_feat = ensure_feature_for_feedback(self.repo, fb)
                if created_feat is not None:
                    steps.append(f"Sujet candidat créé automatiquement : {created_feat.id} ({created_feat.theme})")
        elif fb.quarantined:
            steps.append("PO-I07 appliqué : feedback isolé en quarantaine, exclu du scoring et des User Stories.")

        inv_checks = [
            InvariantCheck(
                code="PO-I07",
                name="Quarantaine Prompt Injection",
                passed=True,
                severity="hard",
                detail=(
                    f"Injection bloquée et isolée en quarantaine ({fb.id}) avant tout scoring."
                    if fb.quarantined
                    else f"Feedback légitime validé par le filtre Layer 0 ({fb.id})."
                ),
            ),
            InvariantCheck(
                code="PO-I10",
                name="Calibration & Abstention honnête",
                passed=True,
                severity="soft",
                detail=(
                    f"Abstention honnête déclenchée (confiance={ev.theme_confidence:.2f} < 0.60) -> escalade PO."
                    if ev.abstained
                    else f"Classification calibrée : thème={fb.theme} (confiance={ev.theme_confidence:.2f})."
                ),
            ),
        ]
        latency = round((time.perf_counter() - t0) * 1000, 2)
        trace = PipelineTrace(
            mode=req.mode,
            route_tier=route_tier,
            provider_used=ev.audits[-1].engine if ev.audits else "local_calibrated",
            model_used=ev.audits[-1].model_name if ev.audits else "pulsepo-system1-bayes-v1",
            latency_ms=latency,
            estimated_cost_usd=sum(a.estimated_cost_usd for a in ev.audits),
            decision_audits=ev.audits,
            steps=steps,
        )
        return FeedbackCreateResponse(
            feedback=fb,
            quarantined=fb.quarantined,
            invariant_report=build_report(inv_checks),
            trace=trace,
        )

    def compute_trends_and_conflicts(
        self,
        feedbacks: list[FeedbackItem],
    ) -> tuple[list[TrendCluster], list[SegmentConflict]]:
        """Aggregate valid feedbacks into weekly velocity trends and segment conflicts."""
        valid = [f for f in feedbacks if not f.quarantined]
        if not valid:
            return [], []

        latest_dt = max(_parse_iso(f.created_at) for f in valid)
        by_theme: dict[str, list[FeedbackItem]] = defaultdict(list)
        for fb in valid:
            if fb.theme in THEME_CATALOG:
                by_theme[fb.theme].append(fb)

        trends: list[TrendCluster] = []
        conflicts: list[SegmentConflict] = []

        for theme_id, items in by_theme.items():
            weekly = [0, 0, 0, 0]  # [W-3, W-2, W-1, W0]
            for fb in items:
                age_days = max(0, (latest_dt - _parse_iso(fb.created_at)).days)
                if age_days <= 6:
                    weekly[3] += 1
                elif age_days <= 13:
                    weekly[2] += 1
                elif age_days <= 20:
                    weekly[1] += 1
                else:
                    weekly[0] += 1

            prior_2w = weekly[0] + weekly[1]
            recent_2w = weekly[2] + weekly[3]
            if prior_2w == 0:
                velocity_pct = 100.0 if recent_2w > 0 else 0.0
            else:
                velocity_pct = round(((recent_2w - prior_2w) / prior_2w) * 100.0, 1)

            seg_counts = Counter(fb.segment for fb in items)
            dominant: CustomerSegment = seg_counts.most_common(1)[0][0]  # type: ignore[assignment]
            total_arr = sum(fb.arr_eur for fb in items)
            at_risk_arr = compute_distinct_at_risk_arr(items)
            avg_sent = round(sum(fb.sentiment_score for fb in items) / len(items), 3)
            label = str(THEME_CATALOG[theme_id]["label"])
            sorted_items = sorted(items, key=lambda x: (x.churn_risk, x.arr_eur), reverse=True)

            summary = (
                f"{len(items)} retours ({total_arr // 1000}k€ ARR cumulé, "
                f"{at_risk_arr // 1000}k€ à risque de churn). "
                f"Vélocité 14j : {velocity_pct:+.0f}% (segment dominant : {dominant})."
            )
            trends.append(
                TrendCluster(
                    theme=theme_id,
                    label=label,
                    feedback_count=len(items),
                    total_arr_eur=total_arr,
                    at_risk_arr_eur=at_risk_arr,
                    weekly_counts=weekly,
                    velocity_pct=velocity_pct,
                    avg_sentiment=avg_sent,
                    dominant_segment=dominant,
                    segments_breakdown=dict(seg_counts),
                    top_feedback_ids=[f.id for f in sorted_items[:4]],
                    summary=summary,
                )
            )

            # Detect genuine Enterprise vs SMB product tension
            ent_items = [f for f in items if f.segment == "enterprise"]
            smb_items = [f for f in items if f.segment == "smb"]
            if theme_id in _CONFLICT_METADATA and ent_items and smb_items:
                meta = _CONFLICT_METADATA[theme_id]
                conflicts.append(
                    SegmentConflict(
                        id=f"CONF-{len(conflicts) + 1:02d}",
                        theme=theme_id,
                        title=meta["title"],
                        enterprise_position=meta["enterprise_position"],
                        smb_position=meta["smb_position"],
                        enterprise_arr_eur=sum(f.arr_eur for f in ent_items),
                        smb_arr_eur=sum(f.arr_eur for f in smb_items),
                        enterprise_feedback_ids=[f.id for f in ent_items],
                        smb_feedback_ids=[f.id for f in smb_items],
                        recommended_resolution=meta["recommended_resolution"],
                        severity="high" if sum(f.arr_eur for f in ent_items) >= 100_000 else "medium",
                    )
                )

        trends.sort(key=lambda t: (t.at_risk_arr_eur, t.total_arr_eur, t.feedback_count), reverse=True)
        conflicts.sort(key=lambda c: c.enterprise_arr_eur, reverse=True)
        return trends, conflicts

    def analyze(self, mode: InferenceMode = "hybrid") -> AnalyzeResponse:
        """Run full multichannel aggregation and conflict detection."""
        t0 = time.perf_counter()
        feedbacks = self.repo.list_feedbacks(include_quarantined=True)
        valid = [f for f in feedbacks if not f.quarantined]
        quarantined = [f for f in feedbacks if f.quarantined]
        trends, conflicts = self.compute_trends_and_conflicts(feedbacks)
        latency = round((time.perf_counter() - t0) * 1000, 2)

        trace = PipelineTrace(
            mode=mode,
            route_tier="tier0_det",
            provider_used="deterministic_aggregator",
            model_used="pulsepo-fts5-cluster-v1",
            latency_ms=latency,
            estimated_cost_usd=0.0,
            steps=[
                f"Exclu {len(quarantined)} feedback(s) en quarantaine (PO-I07)",
                f"Agrégé {len(valid)} feedbacks valides en {len(trends)} tendances hebdomadaires",
                f"Détecté {len(conflicts)} conflit(s) inter-segments Enterprise vs SMB",
            ],
        )
        return AnalyzeResponse(
            trends=trends,
            conflicts=conflicts,
            quarantined_count=len(quarantined),
            valid_count=len(valid),
            total_arr_eur=sum(f.arr_eur for f in valid),
            at_risk_arr_eur=compute_distinct_at_risk_arr(valid),
            trace=trace,
        )
