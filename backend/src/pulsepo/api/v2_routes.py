"""PulsePO v2 FastAPI routes: Decision Inbox, Proactive Simulator, Devil's Advocate & Story DoR."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pulsepo.api.routes import ServiceContainer
from pulsepo.services.devils_advocate import run_devils_advocate
from pulsepo.services.proactive_decisions import (
    act_on_decision,
    build_decision_inbox,
    simulate_incoming_signal,
)
from pulsepo.services.story_dor import build_story_dor

v2_router = APIRouter(prefix="/api", tags=["v2-proactive"])


def _get_services(request: Request) -> ServiceContainer:
    return request.app.state.services  # type: ignore[no-any-return]


class DecisionActRequest(BaseModel):
    action: Literal["approve", "defer", "dismiss"]
    note: str | None = Field(default=None, max_length=500)


class SimulateIncomingRequest(BaseModel):
    scenario: Literal["enterprise_churn", "duplicate_cluster"] = "enterprise_churn"


class DevilsAdvocateRequest(BaseModel):
    feature_id: str = Field(min_length=2, max_length=64)
    simulated_effort: float | None = Field(default=None, ge=0.5, le=20.0)
    force_must: bool = False


@v2_router.get("/decisions/inbox")
def get_decisions_inbox(request: Request) -> dict[str, Any]:
    svc = _get_services(request)
    return build_decision_inbox(svc)


@v2_router.post("/decisions/{decision_id}/act")
def post_act_on_decision(
    decision_id: str,
    payload: DecisionActRequest,
    request: Request,
) -> dict[str, Any]:
    svc = _get_services(request)
    try:
        return act_on_decision(svc, decision_id, payload.action, note=payload.note)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@v2_router.post("/proactive/simulate-incoming")
def post_simulate_incoming(
    request: Request,
    payload: SimulateIncomingRequest | None = None,
) -> dict[str, Any]:
    svc = _get_services(request)
    scenario = payload.scenario if payload is not None else "enterprise_churn"
    try:
        return simulate_incoming_signal(svc, scenario=scenario)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@v2_router.post("/features/devils-advocate")
def post_devils_advocate(
    payload: DevilsAdvocateRequest,
    request: Request,
) -> dict[str, Any]:
    svc = _get_services(request)
    try:
        return run_devils_advocate(
            svc,
            feature_id=payload.feature_id,
            simulated_effort=payload.simulated_effort,
            force_must=payload.force_must,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@v2_router.get("/stories/{feature_id}/dor")
def get_story_dor(feature_id: str, request: Request) -> dict[str, Any]:
    svc = _get_services(request)
    feature = svc.repo.get_feature(feature_id)
    if feature is None:
        raise HTTPException(status_code=404, detail=f"Feature introuvable : {feature_id}")
    latest_story = next(
        (s for s in svc.repo.list_stories() if s.feature_id == feature_id),
        None,
    )
    return build_story_dor(feature, latest_story)
