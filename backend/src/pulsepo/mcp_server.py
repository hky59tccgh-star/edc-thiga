from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import TYPE_CHECKING, Any

from pulsepo.constants.policy import APP_NAME, APP_VERSION
from pulsepo.domain.models import (
    AskRequest,
    FeedbackCreateRequest,
    PrioritizeRequest,
    StoryGenerateRequest,
)
from pulsepo.services.devils_advocate import run_devils_advocate
from pulsepo.services.file_scanner import ScanFormat, scan_import_content
from pulsepo.services.ingestion import compute_distinct_at_risk_arr
from pulsepo.services.proactive_decisions import build_decision_inbox
from pulsepo.storage.repository import REPO_ROOT

if TYPE_CHECKING:
    from pulsepo.api.routes import ServiceContainer

MCP_PROTOCOL_VERSION = "2024-11-05"
BENCHMARK_REPORT_PATH = REPO_ROOT / "evals" / "results" / "benchmark_report.json"

TOOLS: list[dict[str, Any]] = [
    {
        "name": "pulsepo_get_workspace_summary",
        "description": "Retourne les KPIs produit Kairo PM (feedbacks, injections bloquées, ARR à risque, top features).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "pulsepo_ingest_feedback",
        "description": "Ingère un feedback client multicanal via Layer 0 anti-injection + System-1 Decision triage.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "channel": {"type": "string", "enum": ["email", "support_ticket", "in_app", "community"]},
                "author_role": {"type": "string"},
                "company": {"type": "string"},
                "segment": {"type": "string", "enum": ["enterprise", "mid_market", "smb"]},
                "arr_eur": {"type": "integer", "minimum": 0},
                "text": {"type": "string"},
                "language": {"type": "string", "enum": ["fr", "en"], "default": "fr"},
            },
            "required": ["company", "text"],
        },
    },
    {
        "name": "pulsepo_analyze_trends",
        "description": "Retourne les motifs récurrents, la vélocité hebdomadaire et les conflits Enterprise vs SMB.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "pulsepo_prioritize_backlog",
        "description": "Repriorise le backlog (RICE, WSJF, MoSCoW, System-1) selon un preset stratégique avec garde-fous PO-I08.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "strategy": {
                    "type": "string",
                    "enum": ["balanced", "enterprise_retention", "plg_growth", "stability_debt"],
                    "default": "balanced",
                },
                "sprint_capacity": {"type": "integer", "default": 24},
            },
        },
    },
    {
        "name": "pulsepo_generate_user_story",
        "description": "Génère une User Story INVEST + Gherkin + Cas de tests QA vérifiée par le pare-feu PO-I01..PO-I10.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "feature_id": {"type": "string"},
                "mode": {"type": "string", "enum": ["hybrid", "ollama", "offline"], "default": "hybrid"},
            },
            "required": ["feature_id"],
        },
    },
    {
        "name": "pulsepo_ask_copilot",
        "description": "Interroge le copilote PO sourcé FTS5 (read-only : émet des propositions mémoire sans écriture silencieuse PO-I09).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "question": {"type": "string"},
                "mode": {"type": "string", "enum": ["hybrid", "ollama", "offline"], "default": "hybrid"},
            },
            "required": ["question"],
        },
    },
    {
        "name": "pulsepo_get_benchmarks",
        "description": "Retourne le rapport empirique comparatif (Règles vs Qwen 2B/9B vs PulsePO Hybride : ECE, ASR, latence).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "get_decision_inbox",
        "description": "Retourne la Boîte de décisions proactive (Interrupt Budget, jauge MoSCoW 60 % et propositions ancrées).",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "run_devils_advocate",
        "description": "Exécute la contre-analyse Avocat du diable (sensibilité Effort, biais RICE, coût d'opportunité et ui_patches Zod).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "feature_id": {"type": "string", "default": "FEAT-01"},
                "simulated_effort": {"type": "number", "minimum": 0.5, "maximum": 20.0},
                "force_must": {"type": "boolean", "default": False},
            },
            "required": ["feature_id"],
        },
    },
    {
        "name": "scan_import_file",
        "description": "Exécute le scanner sécurité & antivirus pré-import 5 couches (magic bytes, EICAR, scripts, CSV DDE, ClamAV).",
        "inputSchema": {
            "type": "object",
            "properties": {
                "format": {"type": "string", "enum": ["csv", "json"], "default": "csv"},
                "content": {"type": "string"},
                "filename": {"type": "string"},
            },
            "required": ["content"],
        },
    },
]

RESOURCES: list[dict[str, str]] = [
    {
        "uri": "pulsepo://backlog/prioritized",
        "name": "Backlog Kairo PM priorisé",
        "description": "Liste ordonnée des features scorées (RICE, WSJF, MoSCoW, System-1) et garde-fous actifs.",
        "mimeType": "application/json",
    },
    {
        "uri": "pulsepo://memory/constraints",
        "name": "Mémoire Produit 4-Tiers active",
        "description": "Contraintes stratégiques confirmées par le PO (zéro écriture silencieuse PO-I09).",
        "mimeType": "application/json",
    },
    {
        "uri": "pulsepo://benchmarks/latest",
        "name": "Rapport Benchmarks Empiriques PulsePO",
        "description": "Résultats mesurés localement (holdout N=60 Jaccard<=0.45, Ollama Qwen3.5 2B/9B, ECE, invariants).",
        "mimeType": "application/json",
    },
]


def _load_benchmarks(path: Path = BENCHMARK_REPORT_PATH) -> dict[str, Any]:
    if not path.exists():
        return {"available": False, "report": None}
    try:
        return {"available": True, "report": json.loads(path.read_text(encoding="utf-8"))}
    except (OSError, json.JSONDecodeError):
        return {"available": False, "report": None}


class PulsePOMCPServer:
    def __init__(self, services: ServiceContainer | None = None) -> None:
        if services is not None:
            self.services = services
            return
        from pulsepo.api.app import _build_services, _seed_and_rank

        self.services = _build_services()
        _seed_and_rank(self.services, force_reset=False)

    def read_resource(self, uri: str) -> dict[str, Any]:
        if uri == "pulsepo://backlog/prioritized":
            feats = [f.model_dump() for f in self.services.repo.list_features()]
            return {"uri": uri, "strategy": self.services.repo.get_active_strategy(), "features": feats}
        if uri == "pulsepo://memory/constraints":
            mem = [m.model_dump() for m in self.services.memory.get_effective_constraints()]
            props = [p.model_dump() for p in self.services.repo.list_memory_proposals(pending_only=True)]
            return {"uri": uri, "constraints": mem, "pending_proposals": props}
        if uri == "pulsepo://benchmarks/latest":
            return {"uri": uri, **_load_benchmarks()}
        raise ValueError(f"Ressource MCP inconnue : {uri}")

    def call_tool(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        if name == "pulsepo_get_workspace_summary":
            fbs = self.services.repo.list_feedbacks(include_quarantined=True)
            valid = [f for f in fbs if not f.quarantined]
            feats = self.services.repo.list_features()
            stories = self.services.repo.list_stories()
            return {
                "product": "Kairo PM",
                "total_feedbacks": len(fbs),
                "valid_feedbacks": len(valid),
                "quarantined_injections": len(fbs) - len(valid),
                "at_risk_arr_eur": compute_distinct_at_risk_arr(valid),
                "feature_count": len(feats),
                "story_count": len(stories),
                "top_features": [
                    {"id": f.id, "title": f.title, "moscow": f.moscow, "composite_score": f.composite_score}
                    for f in feats[:5]
                ],
            }

        if name == "pulsepo_ingest_feedback":
            raw_channel = str(arguments.get("channel", "support_ticket"))
            channel_map = {"ticket": "support_ticket", "comment": "in_app"}
            req = FeedbackCreateRequest(
                channel=channel_map.get(raw_channel, raw_channel),  # type: ignore[arg-type]
                author_role=str(arguments.get("author_role", arguments.get("author_name", "Client MCP"))),
                company=str(arguments["company"]),
                segment=arguments.get("segment", "mid_market"),
                arr_eur=int(arguments.get("arr_eur", 15000)),
                text=str(arguments["text"]),
                language=arguments.get("language", "fr"),
            )
            return self.services.ingestion.ingest_feedback(req).model_dump()

        if name in {"pulsepo_analyze_trends", "analyze_feedbacks"}:
            feedbacks = self.services.repo.list_feedbacks(include_quarantined=True)
            trends, conflicts = self.services.ingestion.compute_trends_and_conflicts(feedbacks)
            return {
                "trends": [t.model_dump() for t in trends],
                "conflicts": [c.model_dump() for c in conflicts],
                "quarantined_injections": sum(1 for f in feedbacks if f.quarantined),
            }

        if name in {"pulsepo_prioritize_backlog", "prioritize_backlog"}:
            req = PrioritizeRequest(
                strategy=arguments.get("strategy", "balanced"),
                sprint_capacity=int(arguments.get("sprint_capacity", 24)),
                mode="offline",
            )
            return self.services.prioritization.prioritize(req).model_dump()

        if name in {"pulsepo_generate_user_story", "generate_user_story"}:
            req = StoryGenerateRequest(
                feature_id=arguments["feature_id"],
                mode=arguments.get("mode", "hybrid"),
            )
            return self.services.story_generator.generate(req).model_dump()

        if name in {"pulsepo_ask_copilot", "ask_copilot"}:
            req = AskRequest(
                question=arguments["question"],
                mode=arguments.get("mode", "hybrid"),
            )
            return self.services.copilot.ask(req).model_dump()

        if name == "pulsepo_get_benchmarks":
            return _load_benchmarks()

        if name in {"get_decision_inbox", "pulsepo_get_decision_inbox"}:
            return build_decision_inbox(self.services)

        if name in {"run_devils_advocate", "pulsepo_run_devils_advocate"}:
            raw_eff = arguments.get("simulated_effort")
            sim_eff = float(raw_eff) if raw_eff is not None else None
            return run_devils_advocate(
                self.services,
                feature_id=str(arguments["feature_id"]),
                simulated_effort=sim_eff,
                force_must=bool(arguments.get("force_must", False)),
            )

        if name in {"scan_import_file", "pulsepo_scan_import_file"}:
            raw_fmt = str(arguments.get("format", arguments.get("fmt", "csv"))).strip().lower()
            fmt: ScanFormat = "json" if raw_fmt == "json" else "csv"
            filename = str(arguments["filename"]).strip() if arguments.get("filename") else None
            return scan_import_content(
                str(arguments["content"]),
                fmt=fmt,
                filename=filename,
            ).to_dict()

        raise ValueError(f"Outil MCP inconnu : {name}")

    def handle_request(self, payload: dict[str, Any]) -> dict[str, Any] | None:
        req_id = payload.get("id")
        method = str(payload.get("method", ""))
        params = payload.get("params") or {}

        if method == "notifications/initialized":
            return None
        if method == "initialize":
            return {
                "jsonrpc": "2.0",
                "id": req_id,
                "result": {
                    "protocolVersion": MCP_PROTOCOL_VERSION,
                    "capabilities": {"tools": {}, "resources": {}},
                    "serverInfo": {"name": f"{APP_NAME.lower()}-mcp", "version": APP_VERSION},
                },
            }
        if method == "tools/list":
            return {"jsonrpc": "2.0", "id": req_id, "result": {"tools": TOOLS}}
        if method == "resources/list":
            return {"jsonrpc": "2.0", "id": req_id, "result": {"resources": RESOURCES}}
        if method == "resources/read":
            try:
                uri = str(params.get("uri", ""))
                data = self.read_resource(uri)
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "contents": [
                            {
                                "uri": uri,
                                "mimeType": "application/json",
                                "text": json.dumps(data, ensure_ascii=False, indent=2),
                            }
                        ]
                    },
                }
            except Exception as exc:  # noqa: BLE001
                return {"jsonrpc": "2.0", "id": req_id, "error": {"code": -32602, "message": str(exc)}}
        if method == "tools/call":
            try:
                tool_name = str(params.get("name", ""))
                tool_args = params.get("arguments") or {}
                output = self.call_tool(tool_name, tool_args)
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {
                        "content": [
                            {"type": "text", "text": json.dumps(output, ensure_ascii=False, indent=2)}
                        ],
                        "isError": False,
                    },
                }
            except Exception as exc:  # noqa: BLE001
                return {
                    "jsonrpc": "2.0",
                    "id": req_id,
                    "result": {"content": [{"type": "text", "text": str(exc)}], "isError": True},
                }
        return {
            "jsonrpc": "2.0",
            "id": req_id,
            "error": {"code": -32601, "message": f"Method not found: {method}"},
        }


def main() -> int:
    server = PulsePOMCPServer()
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            request = json.loads(line)
        except json.JSONDecodeError:
            continue
        response = server.handle_request(request)
        if response is not None:
            sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
            sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
