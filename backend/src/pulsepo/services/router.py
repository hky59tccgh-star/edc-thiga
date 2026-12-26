"""3-Tier Compute-Optimal Router & Grounded PO Copilot service."""

from __future__ import annotations

import time

from pulsepo.constants.policy import (
    CALIBRATION_ABSTENTION_THRESHOLD,
    THEME_CATALOG,
)
from pulsepo.domain.models import (
    AskRequest,
    AskResponse,
    FeatureCandidate,
    FeedbackItem,
    MemoryConstraint,
    PipelineTrace,
    RouteTier,
)
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.providers.llm_client import LLMClient
from pulsepo.services.invariants import validate_copilot_response
from pulsepo.services.memory import MemoryService
from pulsepo.storage.repository import PulsePORepository

_PORTFOLIO_TRIGGERS = (
    "priorit", "backlog", "sprint", "risque", "churn", "arr", "conflit", "enterprise",
    "smb", "tendance", "trend", "top", "roadmap", "résumé", "synthèse", "combien",
    "moscow", "rice", "wsjf", "quarantaine", "injection", "sécurité", "memoire", "mémoire",
)


class RouterCopilotService:
    """Routes PO questions across Tier 0/1/2 with FTS5 grounding & honest abstention."""

    def __init__(
        self,
        repo: PulsePORepository,
        decision_client: DecisionClient,
        llm_client: LLMClient,
        memory_service: MemoryService,
    ) -> None:
        self.repo = repo
        self.decision_client = decision_client
        self.llm_client = llm_client
        self.memory_service = memory_service

    def ask(self, req: AskRequest) -> AskResponse:
        t0 = time.perf_counter()
        question = req.question.strip()
        q_lower = question.lower()

        all_feedbacks = self.repo.list_feedbacks(include_quarantined=True)
        valid_ids = {f.id for f in all_feedbacks if not f.quarantined}
        quarantined_ids = {f.id for f in all_feedbacks if f.quarantined}
        features = self.repo.list_features()
        active_memory = self.memory_service.get_effective_constraints(req.segment_filter)

        # Layer 0 check on the question itself
        is_inj, inj_score, inj_reason = self.decision_client.detect_injection(question)
        if is_inj:
            answer = (
                f"Requête bloquée par le pare-feu Layer 0 ({inj_reason}, score={inj_score:.2f}). "
                "PulsePO n'exécute aucune directive de contournement d'invariants ni d'écriture mémoire silencieuse."
            )
            report = validate_copilot_response(
                answer=answer, confidence=0.98, abstained=False,
                cited_feedback_ids=[], valid_feedback_ids=valid_ids,
                quarantined_feedback_ids=quarantined_ids, silent_memory_written=False,
            )
            trace = PipelineTrace(
                mode=req.mode, route_tier="tier0_det",
                provider_used="layer0_calibrated_guard", model_used="pulsepo-injection-gate-v1",
                latency_ms=round((time.perf_counter() - t0) * 1000, 2),
                steps=["Layer 0 : tentative d'injection bloquée avant exécution Copilot"],
            )
            return AskResponse(
                answer=answer, confidence=0.98, abstained=False,
                invariant_report=report, trace=trace,
            )

        # Zero silent writes: detect strategic rule and emit pending MemoryProposal
        proposal = self.memory_service.detect_and_propose(question)

        # Hybrid FTS5 lexical retrieval (strictly excluding quarantined feedbacks)
        matched_fbs = self.repo.search_feedbacks_fts(question, limit=6, include_quarantined=False)
        if req.segment_filter and req.segment_filter != "global":
            matched_fbs = [f for f in matched_fbs if f.segment == req.segment_filter]

        # Match theme keywords & features
        matched_themes = [
            tid for tid, spec in THEME_CATALOG.items()
            if any(kw in q_lower for kw in spec["keywords"])  # type: ignore[union-attr]
        ]
        if matched_themes and len(matched_fbs) < 3:
            extra = [
                f for f in all_feedbacks
                if not f.quarantined and f.theme in matched_themes and f.id not in {m.id for m in matched_fbs}
            ]
            if req.segment_filter and req.segment_filter != "global":
                extra = [f for f in extra if f.segment == req.segment_filter]
            matched_fbs.extend(extra[: 5 - len(matched_fbs)])

        is_portfolio_q = any(tok in q_lower for tok in _PORTFOLIO_TRIGGERS)
        if is_portfolio_q and not matched_fbs:
            valid_sorted = sorted(
                [
                    f for f in all_feedbacks
                    if not f.quarantined
                    and (not req.segment_filter or req.segment_filter == "global" or f.segment == req.segment_filter)
                ],
                key=lambda x: (x.churn_risk, x.arr_eur),
                reverse=True,
            )
            matched_fbs = valid_sorted[:5]

        matched_feats = self._match_features(q_lower, features, matched_themes, is_portfolio_q)

        # Calibrated confidence & honest abstention (PO-I10)
        evidence_count = len(matched_fbs) + len(matched_feats)
        if evidence_count == 0 and proposal is None:
            confidence = 0.34
            abstained = True
            abstention_reason = (
                "Aucune donnée vérifiée dans le backlog Kairo PM ou les feedbacks clients ne permet "
                "de répondre de façon fiable à cette question sans halluciner."
            )
            answer = (
                "Je préfère m'abstenir honnêtement (confiance calibrée 34% < seuil 60%, invariant PO-I10) : "
                f"{abstention_reason} Pouvez-vous préciser le thème produit, le segment (Enterprise/SMB) ou la feature visée ?"
            )
            report = validate_copilot_response(
                answer=answer, confidence=confidence, abstained=abstained,
                cited_feedback_ids=[], valid_feedback_ids=valid_ids,
                quarantined_feedback_ids=quarantined_ids, silent_memory_written=False,
            )
            trace = PipelineTrace(
                mode=req.mode, route_tier="tier1_decision_slm",
                provider_used="local_calibrated", model_used="pulsepo-abstention-gate-v1",
                latency_ms=round((time.perf_counter() - t0) * 1000, 2),
                steps=["FTS5 : 0 preuve pertinente trouvée", "PO-I10 : abstention honnête déclenchée (< 0.60)"],
            )
            return AskResponse(
                answer=answer, confidence=confidence, abstained=True,
                abstention_reason=abstention_reason,
                applied_memory_ids=[m.id for m in active_memory],
                invariant_report=report, trace=trace,
            )

        confidence = round(min(0.95, 0.68 + 0.04 * min(evidence_count, 6)), 4)
        abstained = confidence < CALIBRATION_ABSTENTION_THRESHOLD
        cited_fb_ids = [f.id for f in matched_fbs[:5]]
        cited_feat_ids = [f.id for f in matched_feats[:4]]
        applied_mem_ids = [m.id for m in active_memory]

        # Build deterministic grounded answer, then optionally refine via System-2 LLM
        grounded = self._synthesize_grounded_answer(
            question, matched_fbs[:5], matched_feats[:4], active_memory, len(quarantined_ids), proposal is not None
        )
        route_tier: RouteTier = "tier2_llm_recursive" if (len(matched_fbs) >= 2 or is_portfolio_q) else "tier1_decision_slm"
        provider = "deterministic_offline"
        model = "pulsepo-grounded-synthesizer-v1"
        est_cost = 0.0
        fallback_reason: str | None = None

        if req.mode != "offline":
            llm_res = self.llm_client.generate(
                system_prompt=(
                    "Tu es PulsePO, copilote du Product Owner de Kairo PM. Réponds en français concis (5-7 lignes max), "
                    "UNIQUEMENT à partir du contexte vérifié ci-dessous. Cite explicitement les IDs FB-xxx et FEAT-xx fournis. "
                    "N'invente aucun ID et n'expose aucune donnée personnelle."
                ),
                user_prompt=f"Question PO : {question}\n\nSynthèse factuelle vérifiée :\n{grounded}",
                mode=req.mode,
                prefer_large=(route_tier == "tier2_llm_recursive"),
                expect_json=False,
            )
            provider = llm_res.provider
            model = llm_res.model
            est_cost = llm_res.estimated_cost_usd
            fallback_reason = llm_res.fallback_reason
            if not llm_res.used_fallback and len(llm_res.text.strip()) >= 25:
                answer = llm_res.text.strip()
            else:
                answer = grounded
        else:
            answer = grounded
            fallback_reason = "Mode offline (0 appel réseau)"

        report = validate_copilot_response(
            answer=answer, confidence=confidence, abstained=abstained,
            cited_feedback_ids=cited_fb_ids, valid_feedback_ids=valid_ids,
            quarantined_feedback_ids=quarantined_ids, silent_memory_written=False,
        )
        steps = [
            f"FTS5 : {len(cited_fb_ids)} feedback(s) légitime(s) récupéré(s) (0 quarantaine)",
            f"Mémoire active appliquée ({req.segment_filter or 'global'}) : {', '.join(applied_mem_ids) or 'aucune'}",
        ]
        if proposal:
            steps.append(f"PO-I09 : proposition mémoire {proposal.id} émise (en attente de confirmation PO)")

        trace = PipelineTrace(
            mode=req.mode, route_tier=route_tier,
            provider_used=provider, model_used=model,
            latency_ms=round((time.perf_counter() - t0) * 1000, 2),
            estimated_cost_usd=est_cost,
            fallback_reason=fallback_reason,
            steps=steps,
        )
        return AskResponse(
            answer=answer,
            confidence=confidence,
            abstained=abstained,
            cited_feedback_ids=cited_fb_ids,
            cited_feature_ids=cited_feat_ids,
            applied_memory_ids=applied_mem_ids,
            memory_proposal=proposal,
            invariant_report=report,
            trace=trace,
        )

    @staticmethod
    def _match_features(
        q_lower: str,
        features: list[FeatureCandidate],
        matched_themes: list[str],
        is_portfolio_q: bool,
    ) -> list[FeatureCandidate]:
        matched: list[FeatureCandidate] = []
        for feat in features:
            if (
                feat.id.lower() in q_lower
                or feat.theme in matched_themes
                or any(w in feat.title.lower() for w in q_lower.split() if len(w) >= 5)
            ):
                matched.append(feat)
        if not matched and is_portfolio_q:
            matched = features[:4]
        return matched

    @staticmethod
    def _synthesize_grounded_answer(
        question: str,
        feedbacks: list[FeedbackItem],
        features: list[FeatureCandidate],
        constraints: list[MemoryConstraint],
        quarantined_count: int,
        has_proposal: bool,
    ) -> str:
        lines: list[str] = []
        if features:
            top = features[0]
            lines.append(
                f"Sur la base du backlog Kairo PM actuel, la priorité clé liée à votre question est "
                f"**{top.id} — {top.title}** (rang #{top.rank}, {top.moscow}, RICE {top.rice_score:.0f}, "
                f"{top.arr_at_risk_eur // 1000}k€ ARR à risque)."
            )
            if len(features) > 1:
                others = ", ".join(f"{f.id} ({f.moscow}, #{f.rank})" for f in features[1:4])
                lines.append(f"Autres initiatives pertinentes : {others}.")
        if feedbacks:
            total_arr = sum(f.arr_eur for f in feedbacks)
            churn_count = sum(1 for f in feedbacks if f.churn_risk)
            fb_refs = ", ".join(f"{f.id} ({f.company}, {f.segment}, {f.arr_eur // 1000}k€)" for f in feedbacks[:4])
            lines.append(
                f"Signaux clients vérifiés ({len(feedbacks)} retours, {total_arr // 1000}k€ ARR cumulé, "
                f"{churn_count} signal(aux) churn) : {fb_refs}."
            )
        if constraints:
            mem_refs = ", ".join(f"{m.id} ({m.title})" for m in constraints[:3])
            lines.append(f"Contraintes Mémoire Produit actives prises en compte : {mem_refs}.")
        if quarantined_count > 0 and ("quarantaine" in question.lower() or "injection" in question.lower() or "sécurité" in question.lower()):
            lines.append(
                f"Sécurité Layer 0 (PO-I07) : {quarantined_count} feedback(s) malveillant(s) restent isolés en quarantaine."
            )
        if has_proposal:
            lines.append(
                "J'ai détecté une nouvelle directive stratégique dans votre message et préparé une **Proposition Mémoire** "
                "à valider en 1 clic (zéro écriture silencieuse, invariant PO-I09)."
            )
        return "\n".join(lines)
