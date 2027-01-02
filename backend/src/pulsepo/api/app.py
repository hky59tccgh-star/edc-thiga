"""FastAPI application entrypoint, CORS, lifespan seeding & workspace endpoints."""

from __future__ import annotations

import json
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from pulsepo.api.extra_routes import extra_router
from pulsepo.api.native_mcp import NATIVE_MCP_TOOLS, mount_native_mcp
from pulsepo.api.routes import ServiceContainer, router
from pulsepo.api.v2_routes import v2_router
from pulsepo.constants.env import load_local_env
from pulsepo.constants.policy import APP_NAME, APP_VERSION, PRODUCT_NAME
from pulsepo.domain.models import (
    BenchmarksResponse,
    HealthResponse,
    PrioritizeRequest,
    WorkspaceResponse,
)
from pulsepo.mcp_server import MCP_PROTOCOL_VERSION, RESOURCES, TOOLS, PulsePOMCPServer
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.providers.llm_client import LLMClient
from pulsepo.services.connectors import (
    export_to_po_tool,
    ingest_connector_webhook,
    list_connector_catalog,
)
from pulsepo.services.ingestion import IngestionService, compute_distinct_at_risk_arr
from pulsepo.services.memory import MemoryService
from pulsepo.services.mlflow_telemetry import MLflowTelemetryCollector
from pulsepo.services.prioritization import PrioritizationService
from pulsepo.services.router import RouterCopilotService
from pulsepo.services.story_generator import StoryGeneratorService
from pulsepo.services.workspace_modes import get_workspace_meta, mark_demo_workspace
from pulsepo.storage.repository import REPO_ROOT, PulsePORepository

BENCHMARK_REPORT_PATH = REPO_ROOT / "evals" / "results" / "benchmark_report.json"


def _build_services(
    db_path: Path | str | None = None,
    demo_path: Path | str | None = None,
) -> ServiceContainer:
    load_local_env(REPO_ROOT)
    repo = PulsePORepository(db_path=db_path, demo_path=demo_path)
    decision_client = DecisionClient()
    llm_client = LLMClient()
    memory_service = MemoryService(repo)
    ingestion_service = IngestionService(repo, decision_client)
    prioritization_service = PrioritizationService(repo, decision_client)
    story_service = StoryGeneratorService(repo, llm_client)
    copilot_service = RouterCopilotService(repo, decision_client, llm_client, memory_service)
    trace_dir = (Path(db_path).parent / "mlflow_traces") if db_path is not None else None
    mlflow_collector = MLflowTelemetryCollector(trace_dir=trace_dir)
    return ServiceContainer(
        repo=repo,
        decision_client=decision_client,
        llm_client=llm_client,
        ingestion=ingestion_service,
        prioritization=prioritization_service,
        story_generator=story_service,
        memory=memory_service,
        copilot=copilot_service,
        mlflow=mlflow_collector,
    )


def _seed_and_rank(svc: ServiceContainer, force_reset: bool = False) -> None:
    if force_reset:
        svc.repo.reset_demo(svc.decision_client)
        mark_demo_workspace(svc.repo)
    else:
        meta = get_workspace_meta(svc.repo)
        if meta["workspace_mode"] != "live":
            svc.repo.ensure_seeded(svc.decision_client)

    features = svc.repo.list_features()
    if features and all(f.rank == 0 for f in features):
        svc.prioritization.prioritize(
            PrioritizeRequest(strategy=svc.repo.get_active_strategy(), mode="offline")
        )


def _build_workspace_response(svc: ServiceContainer) -> WorkspaceResponse:
    meta = get_workspace_meta(svc.repo)
    feedbacks = svc.repo.list_feedbacks(include_quarantined=True)
    valid = [f for f in feedbacks if not f.quarantined]
    quarantined = [f for f in feedbacks if f.quarantined]
    trends, conflicts = svc.ingestion.compute_trends_and_conflicts(feedbacks)
    features = svc.repo.list_features()
    stories = svc.repo.list_stories()
    constraints = svc.memory.get_effective_constraints()
    proposals = svc.repo.list_memory_proposals(pending_only=False)

    kpis: dict[str, object] = {
        "total_feedbacks": len(feedbacks),
        "valid_feedbacks": len(valid),
        "quarantined_injections": len(quarantined),
        "total_arr_eur": sum(f.arr_eur for f in valid),
        "at_risk_arr_eur": compute_distinct_at_risk_arr(valid),
        "must_features_count": sum(1 for f in features if f.moscow == "Must"),
        "segment_conflicts_count": len(conflicts),
        "verified_stories_count": len(stories),
        "active_memory_count": len(constraints),
        "pending_proposals_count": sum(1 for p in proposals if p.status == "pending"),
        "workspace_mode": meta["workspace_mode"],
        "sprint_capacity": meta["sprint_capacity"],
    }
    return WorkspaceResponse(
        product_name=str(meta["product_name"] or PRODUCT_NAME),
        active_strategy=svc.repo.get_active_strategy(),
        kpis=kpis,
        feedbacks=feedbacks,
        trends=trends,
        conflicts=conflicts,
        features=features,
        stories=stories,
        memory_constraints=constraints,
        memory_proposals=proposals,
    )


def create_app(
    db_path: Path | str | None = None,
    demo_path: Path | str | None = None,
) -> FastAPI:
    """Create a configured PulsePO FastAPI app (supports isolated test DBs)."""
    services = _build_services(db_path=db_path, demo_path=demo_path)

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        _seed_and_rank(application.state.services, force_reset=False)
        yield

    application = FastAPI(
        title=f"{APP_NAME} API",
        version=APP_VERSION,
        description="Agent IA Product Owner local-first pour Kairo PM",
        lifespan=lifespan,
    )
    application.state.services = services
    _seed_and_rank(services, force_reset=False)

    extra_origins = [
        o.strip()
        for o in os.getenv("PULSEPO_CORS_ORIGINS", "").split(",")
        if o.strip()
    ]
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
            *extra_origins,
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    application.include_router(router)
    application.include_router(extra_router)
    application.include_router(v2_router)
    application.state.native_mcp = mount_native_mcp(application, path="/mcp")

    @application.get("/api/health", response_model=HealthResponse, tags=["system"])
    def health(request: Request) -> HealthResponse:
        svc: ServiceContainer = request.app.state.services
        ollama_ok, ollama_models = svc.llm_client.probe_ollama(force=False)
        return HealthResponse(
            status="ok",
            app=APP_NAME,
            version=APP_VERSION,
            ollama_available=ollama_ok,
            ollama_models=ollama_models,
            openrouter_configured=bool(os.getenv("OPENROUTER_API_KEY", "").strip()),
            hf_configured=bool(os.getenv("HF_TOKEN", "").strip()),
            mlflow_configured=bool(os.getenv("MLFLOW_TRACKING_URI", "").strip()),
            default_mode=os.getenv("PULSEPO_MODE", "hybrid").strip() or "hybrid",  # type: ignore[arg-type]
            db_feedback_count=svc.repo.count_feedbacks(),
        )

    @application.get("/api/workspace", response_model=WorkspaceResponse, tags=["workspace"])
    def get_workspace(request: Request) -> WorkspaceResponse:
        svc: ServiceContainer = request.app.state.services
        return _build_workspace_response(svc)

    @application.post("/api/reset-demo", response_model=WorkspaceResponse, tags=["workspace"])
    def reset_demo(request: Request) -> WorkspaceResponse:
        svc: ServiceContainer = request.app.state.services
        _seed_and_rank(svc, force_reset=True)
        return _build_workspace_response(svc)

    @application.get("/api/benchmarks", response_model=BenchmarksResponse, tags=["evals"])
    def get_benchmarks() -> BenchmarksResponse:
        if not BENCHMARK_REPORT_PATH.exists():
            return BenchmarksResponse(available=False, generated_at=None, report=None)
        try:
            payload = json.loads(BENCHMARK_REPORT_PATH.read_text(encoding="utf-8"))
            return BenchmarksResponse(
                available=True,
                generated_at=payload.get("generated_at"),
                report=payload,
            )
        except (OSError, json.JSONDecodeError, ValueError):
            return BenchmarksResponse(available=False, generated_at=None, report=None)

    @application.get("/api/mcp/info", tags=["mcp"])
    def mcp_info(request: Request) -> dict[str, object]:
        native_mounted = getattr(request.app.state, "native_mcp", None) is not None
        return {
            "server": f"{APP_NAME.lower()}-mcp",
            "version": APP_VERSION,
            "protocol_version": MCP_PROTOCOL_VERSION,
            "transports": ["stdio", "http_jsonrpc", "streamable_http"] if native_mounted else ["stdio", "http_jsonrpc"],
            "http_endpoint": "/api/mcp",
            "native_mcp_endpoint": "/mcp" if native_mounted else None,
            "native_mcp_tools": list(NATIVE_MCP_TOOLS) if native_mounted else [],
            "stdio_command": "cd backend && uv run python -m pulsepo.mcp_server",
            "tools": TOOLS,
            "resources": RESOURCES,
        }

    @application.post("/api/mcp", tags=["mcp"])
    async def mcp_rpc(request: Request) -> dict[str, object]:
        payload = await request.json()
        svc: ServiceContainer = request.app.state.services
        mcp = PulsePOMCPServer(services=svc)
        response = mcp.handle_request(payload)
        method_name = str(payload.get("method", ""))
        if method_name == "tools/call":
            params = payload.get("params") or {}
            tool_name = str(params.get("name", "unknown"))
            is_err = bool((response or {}).get("result", {}).get("isError", False))
            svc.mlflow.log_interaction(
                interaction_type="mcp_tool_call",
                input_text=f"mcp:{tool_name} args={json.dumps(params.get('arguments') or {}, ensure_ascii=False)}",
                output_summary=json.dumps((response or {}).get("result", {}), ensure_ascii=False)[:1000],
                model_used="pulsepo-mcp-server",
                route_tier="tier0_det",
                latency_ms=5.0,
                estimated_cost_usd=0.0,
                confidence=1.0,
                invariants_passed=not is_err,
            )
        return response or {"jsonrpc": "2.0", "id": payload.get("id"), "result": {"ok": True}}

    @application.get("/api/connectors", tags=["connectors"])
    def get_connectors() -> dict[str, object]:
        return {"connectors": list_connector_catalog()}

    @application.post("/api/connectors/ingest-webhook", tags=["connectors"])
    async def post_connector_webhook(request: Request) -> dict[str, object]:
        body = await request.json()
        source = str(body.get("source", "zendesk"))
        if source not in {"zendesk", "intercom", "slack"}:
            return {"error": f"Connecteur entrant inconnu : {source}"}
        payload = body.get("payload") if isinstance(body.get("payload"), dict) else body
        svc: ServiceContainer = request.app.state.services
        res = ingest_connector_webhook(svc, source, payload)  # type: ignore[arg-type]
        fb_dict = res.get("feedback") if isinstance(res.get("feedback"), dict) else {}
        svc.mlflow.log_interaction(
            interaction_type="connector_webhook",
            input_text=f"source={source} text={fb_dict.get('text', '')}",
            output_summary=f"id={fb_dict.get('id')} theme={fb_dict.get('theme')} quarantined={res.get('quarantined')}",
            model_used="pulsepo-connector-inbound",
            route_tier=str(fb_dict.get("route_tier", "tier1_decision_slm")),
            latency_ms=float((res.get("trace") or {}).get("latency_ms", 1.5)),
            estimated_cost_usd=0.0,
            confidence=float(fb_dict.get("decision_confidence", 0.0)),
            invariants_passed=True,
        )
        return res

    @application.post("/api/connectors/export", tags=["connectors"])
    async def post_connector_export(request: Request) -> dict[str, object]:
        body = await request.json()
        target = str(body.get("target", "jira"))
        if target not in {"jira", "linear", "slack_digest"}:
            return {"error": f"Connecteur sortant inconnu : {target}"}
        feature_id = body.get("feature_id")
        confirm_human = bool(body.get("confirm_human", False))
        svc: ServiceContainer = request.app.state.services
        res = export_to_po_tool(svc, target, feature_id=feature_id, confirm_human=confirm_human)  # type: ignore[arg-type]
        svc.mlflow.log_interaction(
            interaction_type="connector_export_draft",
            input_text=f"target={target} feature_id={feature_id} confirm_human={confirm_human}",
            output_summary=f"mode={res.get('mode')} guardrail={res.get('guardrail_note')}",
            model_used="pulsepo-connector-outbound",
            route_tier="tier0_det",
            latency_ms=2.0,
            estimated_cost_usd=0.0,
            confidence=1.0,
            invariants_passed=True,
        )
        return res

    return application


app = create_app()
