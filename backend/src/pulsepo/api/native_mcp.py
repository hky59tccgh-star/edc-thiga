"""Native FastAPI MCP (app.mcp()) Streamable HTTP server mounted at /mcp."""

from __future__ import annotations

import json
import os
from typing import Any

from fastapi import FastAPI

from pulsepo.api.routes import ServiceContainer
from pulsepo.domain.models import (
    AskRequest,
    InferenceMode,
    PrioritizeRequest,
    StoryGenerateRequest,
    StrategyPreset,
)
from pulsepo.services.devils_advocate import run_devils_advocate as _run_devils_advocate
from pulsepo.services.file_scanner import ScanFormat, scan_import_content
from pulsepo.services.proactive_decisions import build_decision_inbox
from pulsepo.services.story_dor import build_story_dor

NATIVE_MCP_TOOLS: tuple[str, ...] = (
    "analyze_feedbacks",
    "get_decision_inbox",
    "prioritize_backlog",
    "run_devils_advocate",
    "generate_user_story",
    "ask_copilot",
    "scan_import_file",
)


def _build_mcp_auth() -> Any:
    token = os.getenv("PULSEPO_MCP_TOKEN", "").strip()
    if not token:
        return None
    from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

    return StaticTokenVerifier(
        tokens={
            token: {
                "client_id": "pulsepo-mcp-client",
                "scopes": ["po:read", "po:stage"],
            }
        }
    )


def mount_native_mcp(application: FastAPI, path: str = "/mcp") -> Any:
    """Mount native FastAPI Streamable HTTP MCP at `path` sharing domain services."""
    if not hasattr(application, "mcp"):
        return None

    auth = _build_mcp_auth()
    mcp = application.mcp(path=path, auth=auth)

    def _svc() -> ServiceContainer:
        return application.state.services  # type: ignore[no-any-return]

    @mcp.tool
    def analyze_feedbacks(mode: InferenceMode = "offline") -> dict[str, Any]:
        """Agrège les retours clients vérifiés en tendances hebdomadaires et conflits Enterprise vs SMB."""
        return _svc().ingestion.analyze(mode=mode).model_dump()

    @mcp.tool
    def get_decision_inbox() -> dict[str, Any]:
        """Retourne la boîte de décisions proactive (Interrupt Budget, jauge Must 60% et propositions)."""
        return build_decision_inbox(_svc())

    @mcp.tool
    def prioritize_backlog(
        strategy: StrategyPreset = "balanced",
        sprint_capacity: int = 24,
    ) -> dict[str, Any]:
        """Recalcule la priorisation déterministe RICE/WSJF/MoSCoW avec garde-fous PO-I07/PO-I08."""
        req = PrioritizeRequest(
            strategy=strategy,
            sprint_capacity=max(5, min(80, int(sprint_capacity))),
            mode="offline",
        )
        return _svc().prioritization.prioritize(req).model_dump()

    @mcp.tool
    def run_devils_advocate(
        feature_id: str,
        simulated_effort: float | None = None,
        force_must: bool = False,
    ) -> dict[str, Any]:
        """Analyse critique Avocat du Diable : sensibilité Effort, signal mono-client, biais RICE et coût d'opportunité."""
        return _run_devils_advocate(
            _svc(),
            feature_id=feature_id,
            simulated_effort=simulated_effort,
            force_must=force_must,
        )

    @mcp.tool
    def generate_user_story(
        feature_id: str,
        mode: InferenceMode = "offline",
    ) -> dict[str, Any]:
        """Génère une User Story INVEST + >= 3 Gherkin + cas QA + Definition of Ready (DoR)."""
        svc = _svc()
        res = svc.story_generator.generate(StoryGenerateRequest(feature_id=feature_id, mode=mode))
        feat = svc.repo.get_feature(feature_id)
        if feat is not None:
            res.dor = build_story_dor(feat, res.story)
        return res.model_dump()

    @mcp.tool
    def ask_copilot(
        question: str,
        mode: InferenceMode = "offline",
    ) -> dict[str, Any]:
        """Interroge le copilote PO sourcé FTS5 en lecture seule (zéro écriture silencieuse PO-I09)."""
        return _svc().copilot.ask(AskRequest(question=question, mode=mode)).model_dump()

    @mcp.tool
    def scan_import_file(
        content: str,
        fmt: ScanFormat = "csv",
        filename: str | None = None,
    ) -> dict[str, Any]:
        """Exécute le scanner antivirus & sécurité Layer 0 (EICAR, CSV DDE, scripts, binaires)."""
        return scan_import_content(content, fmt=fmt, filename=filename).to_dict()

    @mcp.resource("ontology://backlog/prioritized")
    def read_prioritized_backlog() -> str:
        """Expose le backlog priorisé Kairo PM au format JSON structuré."""
        svc = _svc()
        payload = {
            "strategy": svc.repo.get_active_strategy(),
            "features": [f.model_dump() for f in svc.repo.list_features()],
        }
        return json.dumps(payload, ensure_ascii=False, indent=2)

    @mcp.prompt
    def devils_advocate_review(feature_id: str) -> str:
        """Prompt structuré pour mener une revue Avocat du Diable sur une opportunité."""
        return (
            f"Évalue l'opportunité {feature_id} avec run_devils_advocate : vérifie le seuil de bascule Effort, "
            "le risque de biais mono-client, le biais RICE vs Sécurité et l'impact sur la jauge Must 60%."
        )

    return mcp
