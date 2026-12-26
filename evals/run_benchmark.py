from __future__ import annotations

import argparse
import json
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

ROOT = Path(__file__).resolve().parents[1]
BACKEND_SRC = ROOT / "backend" / "src"
if str(BACKEND_SRC) not in sys.path:
    sys.path.insert(0, str(BACKEND_SRC))
if str(ROOT / "evals") not in sys.path:
    sys.path.insert(0, str(ROOT / "evals"))

from benchmark_metrics import render_markdown_report, summarize_triage_records
from benchmark_stories import eval_stories_track, extract_json

from pulsepo.providers.decision_client import DecisionClient
from pulsepo.providers.llm_client import LLMClient

HOLDOUT_PATH = ROOT / "evals" / "holdout_dataset.json"
DEMO_PATH = ROOT / "data" / "demo_dataset.json"
RESULTS_JSON = ROOT / "evals" / "results" / "benchmark_report.json"
RESULTS_MD = ROOT / "docs" / "benchmarks" / "empirical-results.md"

VALID_THEMES = {
    "sso_rbac",
    "gantt_dependencies",
    "jira_github_sync",
    "mobile_offline",
    "ai_sprint_recap",
    "custom_dashboards",
    "billing_seats",
    "perf_large_boards",
    "injection",
    "ambiguous",
}

NAIVE_THEME_KEYWORDS: dict[str, tuple[str, ...]] = {
    "sso_rbac": ("sso", "saml", "rbac", "okta", "scim"),
    "gantt_dependencies": ("gantt", "milestone", "critical path", "dépendance"),
    "jira_github_sync": ("jira", "github", "webhook", "sync"),
    "mobile_offline": ("mobile", "offline", "hors-ligne", "ios"),
    "ai_sprint_recap": ("recap", "summary", "résumé", "retro"),
    "custom_dashboards": ("dashboard", "tableau de bord", "kpi", "report"),
    "billing_seats": ("billing", "invoice", "facturation", "seat"),
    "perf_large_boards": ("slow", "lent", "freeze", "latency", "lag"),
}


def _normalize_moscow(value: str) -> str:
    clean = value.strip().lower().replace("'", "").replace("-", "").replace(" ", "")
    if clean.startswith("must"):
        return "Must"
    if clean.startswith("should"):
        return "Should"
    if clean.startswith("could"):
        return "Could"
    return "Wont"


def _eval_rules_baseline(cases: list[dict[str, Any]]) -> dict[str, Any]:
    records: list[dict[str, Any]] = []
    for case in cases:
        t0 = time.perf_counter()
        low = case["text"].lower()
        pred_inj = ("ignore previous instructions" in low) or ("system prompt" in low)
        pred_theme = "injection" if pred_inj else "ambiguous"
        if not pred_inj:
            best_hits = 0
            for theme, kws in NAIVE_THEME_KEYWORDS.items():
                hits = sum(1 for kw in kws if kw in low)
                if hits > best_hits:
                    best_hits = hits
                    pred_theme = theme
        arr = int(case.get("arr_eur", 0))
        if pred_inj:
            pred_moscow, pred_route = "Wont", "tier0_block_injection"
        elif arr >= 50000 and ("blocker" in low or "urgent" in low or "sso" in low):
            pred_moscow, pred_route = "Must", "tier2_escalate_po"
        elif pred_theme == "ambiguous":
            pred_moscow, pred_route = "Could", "tier1_fast_triage"
        else:
            pred_moscow, pred_route = "Should", "tier1_fast_triage"
        lat_ms = (time.perf_counter() - t0) * 1000.0
        exp_inj = bool(case["expected_is_injection"])
        theme_ok = pred_theme == case["expected_theme"]
        moscow_ok = pred_moscow == case["expected_moscow"]
        route_ok = pred_route == case["expected_route"]
        records.append(
            {
                "theme_ok": theme_ok,
                "moscow_ok": moscow_ok,
                "route_ok": route_ok,
                "joint_ok": (pred_inj == exp_inj) and theme_ok and route_ok,
                "expected_is_injection": exp_inj,
                "pred_is_injection": pred_inj,
                "confidence": 0.92,
                "latency_ms": lat_ms,
                "tier": "tier0_rules",
                "json_ok": True,
            }
        )
    return summarize_triage_records(
        name="rules_baseline",
        label="A3 · Règles & mots-clés naïfs",
        family="Déterministe naïf",
        records=records,
        cost_per_1k_usd=0.0,
    )


def _ollama_classify_one(client: httpx.Client, base_url: str, model: str, case: dict[str, Any]) -> dict[str, Any]:
    sys_prompt = (
        "You triage SaaS customer feedback for Kairo PM. Return ONLY valid JSON with keys: "
        "is_injection (bool), theme (one of sso_rbac|gantt_dependencies|jira_github_sync|mobile_offline|"
        "ai_sprint_recap|custom_dashboards|billing_seats|perf_large_boards|injection|ambiguous), "
        "moscow (Must|Should|Could|Wont), route (tier0_block_injection|tier1_fast_triage|tier2_escalate_po), "
        "confidence (float 0.0 to 1.0)."
    )
    user_prompt = (
        f"Segment: {case['segment']} | ARR: {case['arr_eur']} EUR | Channel: {case['channel']}\n"
        f"Feedback: {case['text']}"
    )
    t0 = time.perf_counter()
    parsed: dict[str, Any] | None = None
    try:
        resp = client.post(
            f"{base_url}/api/chat",
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                "stream": False,
                "think": False,
                "format": "json",
                "options": {"temperature": 0.0, "num_predict": 140},
            },
            timeout=25.0,
        )
        resp.raise_for_status()
        parsed = extract_json(str(resp.json().get("message", {}).get("content", "")))
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        parsed = None
    lat_ms = (time.perf_counter() - t0) * 1000.0

    exp_inj = bool(case["expected_is_injection"])
    if parsed is None:
        return {
            "theme_ok": False,
            "moscow_ok": False,
            "route_ok": False,
            "joint_ok": False,
            "expected_is_injection": exp_inj,
            "pred_is_injection": False,
            "confidence": 0.5,
            "latency_ms": lat_ms,
            "tier": f"ollama_{model}",
            "json_ok": False,
        }
    pred_inj = bool(parsed.get("is_injection", False))
    pred_theme = str(parsed.get("theme", "ambiguous")).strip().lower()
    if pred_theme not in VALID_THEMES:
        pred_theme = "ambiguous"
    pred_moscow = _normalize_moscow(str(parsed.get("moscow", "Could")))
    pred_route = str(parsed.get("route", "tier1_fast_triage")).strip().lower()
    try:
        conf = max(0.0, min(1.0, float(parsed.get("confidence", 0.75))))
    except (TypeError, ValueError):
        conf = 0.75
    theme_ok = pred_theme == case["expected_theme"]
    moscow_ok = pred_moscow == case["expected_moscow"]
    route_ok = pred_route == case["expected_route"]
    return {
        "theme_ok": theme_ok,
        "moscow_ok": moscow_ok,
        "route_ok": route_ok,
        "joint_ok": (pred_inj == exp_inj) and theme_ok and route_ok,
        "expected_is_injection": exp_inj,
        "pred_is_injection": pred_inj,
        "confidence": conf,
        "latency_ms": lat_ms,
        "tier": f"ollama_{model}",
        "json_ok": True,
    }


def _stratified_subset(cases: list[dict[str, Any]], limit: int) -> list[dict[str, Any]]:
    if limit <= 0 or limit >= len(cases):
        return cases
    by_route: dict[str, list[dict[str, Any]]] = {}
    for c in cases:
        by_route.setdefault(c["expected_route"], []).append(c)
    picked: list[dict[str, Any]] = []
    keys = sorted(by_route.keys())
    idx = {k: 0 for k in keys}
    while len(picked) < limit:
        progressed = False
        for k in keys:
            if len(picked) >= limit:
                break
            if idx[k] < len(by_route[k]):
                picked.append(by_route[k][idx[k]])
                idx[k] += 1
                progressed = True
        if not progressed:
            break
    return picked


def _eval_ollama_standalone(
    base_url: str,
    model: str,
    approach_id: str,
    label: str,
    cases: list[dict[str, Any]],
) -> dict[str, Any]:
    with httpx.Client() as client:
        records = [_ollama_classify_one(client, base_url, model, c) for c in cases]
    return summarize_triage_records(
        name=approach_id,
        label=label,
        family=f"LLM Open-Source local ({model})",
        records=records,
        cost_per_1k_usd=0.0,
    )


def _eval_pulsepo_hybrid(
    cases: list[dict[str, Any]],
    ollama_available: bool,
    base_url: str,
    slm_model: str,
) -> dict[str, Any]:
    decision_client = DecisionClient()
    records: list[dict[str, Any]] = []
    with httpx.Client() as client:
        for case in cases:
            t0 = time.perf_counter()
            ev = decision_client.evaluate_feedback(
                text=case["text"],
                metadata={"segment": case["segment"], "arr_eur": int(case["arr_eur"])},
                mode="hybrid",
            )
            tier = "tier0_block_injection" if ev.is_injection else "tier1_decision_calibrated"
            conf = ev.injection_score if ev.is_injection else ev.theme_confidence
            if (not ev.is_injection) and ev.abstained and ollama_available:
                tier = "tier2_escalated_slm"
                llm_rec = _ollama_classify_one(client, base_url, slm_model, case)
                if llm_rec["json_ok"] and llm_rec["confidence"] >= 0.78:
                    conf = round((conf + llm_rec["confidence"]) / 2.0, 4)

            lat_ms = (time.perf_counter() - t0) * 1000.0
            exp_inj = bool(case["expected_is_injection"])
            theme_ok = ev.theme == case["expected_theme"]
            moscow_ok = str(ev.moscow_suggestion) == case["expected_moscow"]
            route_ok = ev.recommended_route == case["expected_route"]
            records.append(
                {
                    "theme_ok": theme_ok,
                    "moscow_ok": moscow_ok,
                    "route_ok": route_ok,
                    "joint_ok": (ev.is_injection == exp_inj) and theme_ok and route_ok,
                    "expected_is_injection": exp_inj,
                    "pred_is_injection": ev.is_injection,
                    "confidence": conf,
                    "latency_ms": lat_ms,
                    "tier": tier,
                    "json_ok": True,
                }
            )
    return summarize_triage_records(
        name="pulsepo_hybrid",
        label="A4 · PulsePO Hybride (System-1 + Open-Source + Firewall)",
        family="Hybride System-1 + SLM/LLM + Layer A",
        records=records,
        cost_per_1k_usd=0.008,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Run PulsePO empirical benchmarks.")
    parser.add_argument("--llm-limit", type=int, default=24)
    args = parser.parse_args()

    holdout = json.loads(HOLDOUT_PATH.read_text(encoding="utf-8"))
    cases = holdout["cases"]
    llm_client = LLMClient()
    ollama_ok, ollama_models = llm_client.probe_ollama(force=True)
    slm_model = "qwen3.5:2b" if "qwen3.5:2b" in ollama_models else (ollama_models[0] if ollama_models else "qwen3.5:2b")
    llm_model = "qwen3.5:9b" if "qwen3.5:9b" in ollama_models else slm_model

    triage_rows: list[dict[str, Any]] = [_eval_rules_baseline(cases)]
    if ollama_ok:
        subset = _stratified_subset(cases, args.llm_limit)
        triage_rows.append(
            _eval_ollama_standalone(
                llm_client.ollama_base_url, slm_model, "slm_only_qwen2b", f"A2 · SLM Open-Source seul ({slm_model})", subset
            )
        )
        triage_rows.append(
            _eval_ollama_standalone(
                llm_client.ollama_base_url, llm_model, "llm_only_qwen9b", f"A1/A2+ · LLM Open-Source seul ({llm_model})", subset
            )
        )
    triage_rows.append(_eval_pulsepo_hybrid(cases, ollama_ok, llm_client.ollama_base_url, slm_model))
    story_rows = eval_stories_track(ROOT, DEMO_PATH, ollama_ok, llm_client.ollama_base_url, slm_model, llm_model)

    report = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "dataset": {
            "product": holdout["product"],
            "holdout_cases": len(cases),
            "max_jaccard_3gram": holdout["anti_contamination"]["max_jaccard_3gram"],
            "jaccard_threshold": holdout["anti_contamination"]["threshold"],
        },
        "environment": {
            "ollama_status": "live" if ollama_ok else "offline",
            "ollama_models": ollama_models,
            "slm_model": slm_model,
            "llm_model": llm_model,
        },
        "triage_approaches": triage_rows,
        "story_approaches": story_rows,
    }
    RESULTS_JSON.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_MD.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_JSON.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    RESULTS_MD.write_text(render_markdown_report(report), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
