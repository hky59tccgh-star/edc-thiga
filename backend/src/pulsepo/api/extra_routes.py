"""Additional FastAPI routes for bulk import/export, quarantine release & HITL harness."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import PlainTextResponse

from pulsepo.api.routes import ServiceContainer
from pulsepo.constants.policy import MAX_IMPORT_BYTES
from pulsepo.services.file_import import export_backlog_csv, import_feedback_file
from pulsepo.services.file_scanner import scan_import_content
from pulsepo.services.harness_feedback import get_harness_summary, record_harness_feedback
from pulsepo.services.workspace_modes import start_blank_workspace
from pulsepo.storage.repository import REPO_ROOT

extra_router = APIRouter(prefix="/api", tags=["extensions"])


def _get_services(request: Request) -> ServiceContainer:
    return request.app.state.services  # type: ignore[no-any-return]


async def _read_json_object(request: Request) -> dict[str, Any]:
    try:
        body = await request.json()
    except (json.JSONDecodeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail="Corps JSON malformé.") from exc
    if not isinstance(body, dict):
        raise HTTPException(status_code=400, detail="Payload JSON objet requis.")
    return body


@extra_router.post("/workspace/start-blank", tags=["workspace"])
async def post_start_blank_workspace(request: Request) -> dict[str, Any]:
    body = await _read_json_object(request)
    product_name = str(body.get("product_name", "Mon Produit")).strip() or "Mon Produit"
    raw_cap = body.get("sprint_capacity", 24)
    try:
        sprint_capacity = int(raw_cap)
    except (TypeError, ValueError):
        sprint_capacity = 24
    svc = _get_services(request)
    meta = start_blank_workspace(svc, product_name=product_name, sprint_capacity=sprint_capacity)
    svc.mlflow.log_interaction(
        interaction_type="workspace_start_live",
        input_text=f"product={meta['product_name']} sprint_capacity={meta['sprint_capacity']}",
        output_summary="mode=live blank workspace initialized",
        model_used="pulsepo-workspace",
        route_tier="tier0_det",
        latency_ms=1.0,
        estimated_cost_usd=0.0,
        confidence=1.0,
        invariants_passed=True,
    )
    return {"status": "ok", **meta}


@extra_router.post("/connectors/scan-file", tags=["connectors"])
async def post_scan_file(request: Request) -> dict[str, Any]:
    body = await _read_json_object(request)
    fmt = str(body.get("format", body.get("fmt", "csv"))).strip().lower()
    if fmt not in {"csv", "json"}:
        raise HTTPException(status_code=400, detail="Format invalide : 'csv' ou 'json' attendu.")
    content = body.get("content")
    if not isinstance(content, str):
        raise HTTPException(status_code=400, detail="Le champ 'content' est requis.")
    filename = str(body.get("filename", "")).strip() or None
    report = scan_import_content(content, fmt, filename=filename)  # type: ignore[arg-type]
    return report.to_dict()


@extra_router.post("/connectors/import-file", tags=["connectors"])
async def post_import_file(request: Request) -> dict[str, Any]:
    body = await _read_json_object(request)
    fmt = str(body.get("format", body.get("fmt", "csv"))).strip().lower()
    if fmt not in {"csv", "json"}:
        raise HTTPException(status_code=400, detail="Format invalide : 'csv' ou 'json' attendu.")
    content = body.get("content")
    if not isinstance(content, str) or not content.strip():
        raise HTTPException(status_code=400, detail="Le champ 'content' est requis et non vide.")
    if len(content.encode("utf-8")) > MAX_IMPORT_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Fichier trop volumineux (limite {MAX_IMPORT_BYTES // 1_000_000} Mo).",
        )
    filename = str(body.get("filename", "")).strip() or None
    source_hint = str(body.get("source_hint", "auto")).strip() or "auto"
    svc = _get_services(request)

    scan = scan_import_content(content, fmt, filename=filename)  # type: ignore[arg-type]
    if not scan.clean:
        threat_summary = "; ".join(f"{t.code}: {t.detail}" for t in scan.threats)
        svc.mlflow.log_interaction(
            interaction_type="file_scan_blocked",
            input_text=f"format={fmt} filename={filename or 'inline'} sha256={scan.sha256[:12]}",
            output_summary=f"BLOCKED threats={threat_summary}",
            model_used=scan.engine,
            route_tier="tier0_det",
            latency_ms=scan.duration_ms,
            estimated_cost_usd=0.0,
            confidence=1.0,
            invariants_passed=False,
        )
        raise HTTPException(
            status_code=422,
            detail=f"Import bloqué par l'analyse de sécurité : {threat_summary}",
        )

    try:
        res = import_feedback_file(svc, fmt, content, source_hint=source_hint)  # type: ignore[arg-type]
        res["security_scan"] = scan.to_dict()
        svc.mlflow.log_interaction(
            interaction_type="bulk_import_file",
            input_text=f"format={fmt} source_hint={source_hint} sha256={scan.sha256[:12]} bytes={scan.bytes_scanned}",
            output_summary=(
                f"scan=CLEAN({scan.engine}) imported={res.get('imported_count')} valid={res.get('valid_count')} "
                f"quarantined={res.get('quarantined_count')} arr={res.get('reconciled_arr_eur')}"
            ),
            model_used="pulsepo-layer0-importer",
            route_tier="tier0_det",
            latency_ms=round(scan.duration_ms + 2.0, 2),
            estimated_cost_usd=0.0,
            confidence=1.0,
            invariants_passed=True,
        )
        return res
    except (ValueError, TypeError, json.JSONDecodeError) as exc:
        raise HTTPException(status_code=400, detail=f"Import impossible : {exc}") from exc


@extra_router.get("/connectors/export-csv", tags=["connectors"])
def get_export_csv(request: Request) -> PlainTextResponse:
    svc = _get_services(request)
    csv_body = export_backlog_csv(svc)
    return PlainTextResponse(
        content=csv_body,
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="pulsepo_backlog.csv"'},
    )


@extra_router.post("/feedbacks/{feedback_id}/release-quarantine", tags=["pulsepo"])
async def post_release_quarantine(feedback_id: str, request: Request) -> dict[str, Any]:
    body = await _read_json_object(request)
    confirm_human = body.get("confirm_human") is True
    if not confirm_human:
        raise HTTPException(
            status_code=400,
            detail="PO-I09 : confirmation explicite confirm_human=true requise pour lever la quarantaine.",
        )
    svc = _get_services(request)
    released = svc.repo.release_quarantine(feedback_id)
    if released is None:
        raise HTTPException(status_code=404, detail=f"Feedback introuvable : {feedback_id}")
    return {
        "released": True,
        "feedback": released.model_dump(),
        "guardrail": "PO-I09 : quarantaine levée après confirmation explicite du Product Owner.",
    }


@extra_router.post("/harness/feedback", tags=["harness"])
async def post_harness_feedback(request: Request) -> dict[str, Any]:
    body = await _read_json_object(request)
    svc = _get_services(request)
    try:
        result = record_harness_feedback(svc, body)
        draft_ai = str(body.get("draft_ai") or "").strip()
        accepted_po = str(body.get("accepted_po") or "").strip()
        if draft_ai and accepted_po:
            svc.mlflow.log_finetune_pair(
                target_type=str(body.get("target_type", "story")),
                target_id=str(body.get("target_id", "")),
                prompt_context=f"PulsePO {body.get('target_type', 'story')} {body.get('target_id', '')}",
                chosen_po=accepted_po,
                rejected_ai=draft_ai,
                provenance=str(body.get("signal_type", "PO_EDIT_VERIFIED")),
                reason_tag=body.get("reason_tag"),
            )
        else:
            svc.mlflow.log_interaction(
                interaction_type="hitl_feedback",
                input_text=f"{body.get('target_type')}:{body.get('target_id')}",
                output_summary=f"rating={body.get('rating')} tag={body.get('reason_tag')}",
                model_used="human-po",
                route_tier="tier0_det",
                latency_ms=0.1,
                estimated_cost_usd=0.0,
                confidence=1.0,
                invariants_passed=True,
            )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@extra_router.get("/harness/summary", tags=["harness"])
def get_harness_summary_route(request: Request) -> dict[str, Any]:
    svc = _get_services(request)
    return get_harness_summary(svc)


@extra_router.get("/mlflow/status", tags=["mlflow"])
def get_mlflow_status(request: Request) -> dict[str, Any]:
    svc = _get_services(request)
    return svc.mlflow.get_status()


@extra_router.get("/mlflow/export-finetune", tags=["mlflow"])
def get_mlflow_export_finetune(request: Request) -> PlainTextResponse:
    svc = _get_services(request)
    path = svc.mlflow.finetune_path
    content = path.read_text(encoding="utf-8") if path.exists() else ""
    return PlainTextResponse(
        content=content,
        media_type="application/x-ndjson",
        headers={"Content-Disposition": 'attachment; filename="thiga_finetune_dpo.jsonl"'},
    )


@extra_router.post("/mlflow/sync-benchmarks", tags=["mlflow"])
def post_mlflow_sync_benchmarks(request: Request) -> dict[str, Any]:
    svc = _get_services(request)
    rep_path = REPO_ROOT / "evals" / "results" / "benchmark_report.json"
    if not rep_path.exists():
        return {"synced_runs": 0, "status": svc.mlflow.get_status()}
    rep = json.loads(rep_path.read_text(encoding="utf-8"))
    synced = 0
    for row in rep.get("triage_approaches", []):
        svc.mlflow.log_evaluation_run(
            "holdout_triage_local",
            str(row.get("approach_id", "unknown")),
            {
                "joint_accuracy": float(row.get("joint_accuracy", 0.0)),
                "ece": float(row.get("ece", 0.0)),
                "injection_defense_rate": float(row.get("injection_defense_rate", 0.0)),
                "latency_p50_ms": float(row.get("latency_p50_ms", 0.0)),
            },
        )
        synced += 1
    or_live = rep.get("openrouter_live") or {}
    for row in or_live.get("decision_models", []):
        svc.mlflow.log_evaluation_run(
            "openrouter_system1_decisions",
            str(row.get("model", "unknown")),
            {
                "joint_accuracy": float(row.get("joint_accuracy", 0.0)),
                "theme_accuracy": float(row.get("theme_accuracy", 0.0)),
                "ece": float(row.get("ece", 0.0)),
                "cost_per_1k_usd": float(row.get("cost_per_1k_usd", 0.0)),
            },
        )
        synced += 1
    return {"synced_runs": synced, "status": svc.mlflow.get_status()}
