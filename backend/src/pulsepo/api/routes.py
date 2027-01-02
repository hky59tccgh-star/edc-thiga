"""FastAPI domain route handlers for PulsePO."""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import APIRouter, HTTPException, Request

from pulsepo.domain.models import (
    AnalyzeResponse,
    AskRequest,
    AskResponse,
    FeedbackCreateRequest,
    FeedbackCreateResponse,
    InferenceMode,
    MemoryCreateRequest,
    MemoryProposalDecision,
    PrioritizeRequest,
    PrioritizeResponse,
    StoryGenerateRequest,
    StoryGenerateResponse,
)
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.providers.llm_client import LLMClient
from pulsepo.services.ingestion import IngestionService
from pulsepo.services.memory import MemoryService
from pulsepo.services.mlflow_telemetry import MLflowTelemetryCollector
from pulsepo.services.prioritization import PrioritizationService
from pulsepo.services.router import RouterCopilotService
from pulsepo.services.story_dor import build_story_dor
from pulsepo.services.story_generator import StoryGeneratorService
from pulsepo.storage.repository import PulsePORepository


@dataclass
class ServiceContainer:
    repo: PulsePORepository
    decision_client: DecisionClient
    llm_client: LLMClient
    ingestion: IngestionService
    prioritization: PrioritizationService
    story_generator: StoryGeneratorService
    memory: MemoryService
    copilot: RouterCopilotService
    mlflow: MLflowTelemetryCollector


def _get_services(request: Request) -> ServiceContainer:
    return request.app.state.services  # type: ignore[no-any-return]


router = APIRouter(prefix="/api", tags=["pulsepo"])


@router.post("/feedbacks", response_model=FeedbackCreateResponse)
def create_feedback(payload: FeedbackCreateRequest, request: Request) -> FeedbackCreateResponse:
    svc = _get_services(request)
    res = svc.ingestion.ingest_feedback(payload)
    svc.mlflow.log_interaction(
        interaction_type="feedback_triage",
        input_text=payload.text,
        output_summary=f"theme={res.feedback.theme} urgency={res.feedback.urgency} quarantined={res.quarantined}",
        model_used=res.trace.model_used,
        route_tier=res.trace.route_tier,
        latency_ms=res.trace.latency_ms,
        estimated_cost_usd=res.trace.estimated_cost_usd,
        confidence=res.feedback.decision_confidence,
        invariants_passed=res.invariant_report.passed,
        metadata={"channel": payload.channel, "segment": payload.segment, "quarantined": res.quarantined},
    )
    # Refresh prioritization scores transparently if legitimate feedback was added
    if not res.quarantined:
        active_strategy = svc.repo.get_active_strategy()
        svc.prioritization.prioritize(
            PrioritizeRequest(strategy=active_strategy, mode="offline")
        )
    return res


@router.post("/feedbacks/analyze", response_model=AnalyzeResponse)
def analyze_feedbacks(request: Request, mode: InferenceMode = "hybrid") -> AnalyzeResponse:
    svc = _get_services(request)
    res = svc.ingestion.analyze(mode=mode)
    svc.mlflow.log_interaction(
        interaction_type="feedback_analysis",
        input_text=f"analyze_feedbacks mode={mode}",
        output_summary=(
            f"trends={len(res.trends)} conflicts={len(res.conflicts)} "
            f"quarantined={res.quarantined_count} at_risk_arr_eur={res.at_risk_arr_eur}"
        ),
        model_used=res.trace.model_used,
        route_tier=res.trace.route_tier,
        latency_ms=res.trace.latency_ms,
        estimated_cost_usd=res.trace.estimated_cost_usd,
        confidence=1.0,
        invariants_passed=True,
        metadata={"trends": len(res.trends), "conflicts": len(res.conflicts)},
    )
    return res


@router.post("/features/prioritize", response_model=PrioritizeResponse)
def prioritize_features(payload: PrioritizeRequest, request: Request) -> PrioritizeResponse:
    svc = _get_services(request)
    res = svc.prioritization.prioritize(payload)
    top3 = ", ".join(f"{f.id}[{f.moscow}:{f.composite_score}]" for f in res.features[:3])
    svc.mlflow.log_interaction(
        interaction_type="backlog_prioritization",
        input_text=f"strategy={payload.strategy} sprint_capacity={payload.sprint_capacity} mode={payload.mode}",
        output_summary=(
            f"strategy={res.strategy} sprint={res.recommended_sprint_points}/{res.sprint_capacity}pts "
            f"recommended={','.join(res.recommended_sprint_ids)} | top3={top3}"
        ),
        model_used=res.trace.model_used,
        route_tier=res.trace.route_tier,
        latency_ms=res.trace.latency_ms,
        estimated_cost_usd=res.trace.estimated_cost_usd,
        confidence=1.0,
        invariants_passed=res.invariant_report.passed,
        metadata={"strategy": payload.strategy, "sprint_points": res.recommended_sprint_points},
    )
    return res


@router.post("/stories/generate", response_model=StoryGenerateResponse)
def generate_story(payload: StoryGenerateRequest, request: Request) -> StoryGenerateResponse:
    svc = _get_services(request)
    try:
        res = svc.story_generator.generate(payload)
        feat = svc.repo.get_feature(payload.feature_id)
        res.dor = build_story_dor(feat, res.story) if feat is not None else None
        svc.mlflow.log_interaction(
            interaction_type="story_generation",
            input_text=f"feature_id={payload.feature_id} mode={payload.mode}",
            output_summary=res.story.markdown_export,
            model_used=res.trace.model_used,
            route_tier=res.trace.route_tier,
            latency_ms=res.trace.latency_ms,
            estimated_cost_usd=res.trace.estimated_cost_usd,
            confidence=res.story.confidence,
            invariants_passed=res.invariant_report.passed,
            metadata={"story_id": res.story.id, "qa_cases": len(res.story.test_cases)},
        )
        return res
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/agent/ask", response_model=AskResponse)
def ask_agent(payload: AskRequest, request: Request) -> AskResponse:
    svc = _get_services(request)
    res = svc.copilot.ask(payload)
    svc.mlflow.log_interaction(
        interaction_type="copilot_qa",
        input_text=payload.question,
        output_summary=res.answer,
        model_used=res.trace.model_used,
        route_tier=res.trace.route_tier,
        latency_ms=res.trace.latency_ms,
        estimated_cost_usd=res.trace.estimated_cost_usd,
        confidence=res.confidence,
        invariants_passed=res.invariant_report.passed,
        metadata={"abstained": res.abstained, "citations": res.cited_feedback_ids},
    )
    return res


@router.post("/memory/proposals/{proposal_id}/decide")
def decide_memory_proposal(
    proposal_id: str,
    payload: MemoryProposalDecision,
    request: Request,
) -> dict[str, object]:
    svc = _get_services(request)
    try:
        proposal, constraint, inv_report = svc.memory.decide_proposal(proposal_id, payload.decision)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {
        "proposal": proposal.model_dump(),
        "constraint": constraint.model_dump() if constraint else None,
        "invariant_report": inv_report.model_dump(),
    }


@router.post("/memory")
def create_memory_constraint(payload: MemoryCreateRequest, request: Request) -> dict[str, object]:
    svc = _get_services(request)
    constraint, inv_report = svc.memory.create_manual(payload)
    return {
        "constraint": constraint.model_dump(),
        "invariant_report": inv_report.model_dump(),
    }


@router.delete("/memory/{constraint_id}")
def delete_memory_constraint(constraint_id: str, request: Request) -> dict[str, object]:
    svc = _get_services(request)
    deleted = svc.memory.delete_constraint(constraint_id)
    if not deleted:
        raise HTTPException(status_code=404, detail=f"Contrainte introuvable ou déjà supprimée : {constraint_id}")
    return {"deleted": True, "constraint_id": constraint_id}
