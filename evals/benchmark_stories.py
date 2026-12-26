from __future__ import annotations

import json
import time
from pathlib import Path
from typing import Any

import httpx
from benchmark_metrics import percentile

from pulsepo.api.app import _build_services, _seed_and_rank
from pulsepo.domain.models import PrioritizeRequest, StoryGenerateRequest


def extract_json(raw: str) -> dict[str, Any] | None:
    text = raw.strip()
    if "```" in text:
        for chunk in text.split("```"):
            cleaned = chunk.removeprefix("json").strip()
            if cleaned.startswith("{") and cleaned.endswith("}"):
                text = cleaned
                break
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        return None
    try:
        parsed = json.loads(text[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        return None


def eval_stories_track(
    root: Path,
    demo_path: Path,
    ollama_available: bool,
    base_url: str,
    slm_model: str,
    llm_model: str,
) -> list[dict[str, Any]]:
    tmp_db = root / "evals" / "results" / "_bench_tmp.db"
    if tmp_db.exists():
        tmp_db.unlink()
    svc = _build_services(db_path=tmp_db, demo_path=demo_path)
    _seed_and_rank(svc, force_reset=True)
    features = svc.prioritization.prioritize(
        PrioritizeRequest(strategy="balanced", mode="offline")
    ).features[:5]
    story_gen = svc.story_generator

    all_fbs = svc.repo.list_feedbacks(include_quarantined=True)
    valid_fb_ids = {fb.id for fb in all_fbs if not fb.quarantined}
    injected_fb_ids = {fb.id for fb in all_fbs if fb.quarantined}
    results: list[dict[str, Any]] = []

    if ollama_available:
        for approach_id, label, model in [
            ("raw_slm_story", f"SLM seul sans pare-feu ({slm_model})", slm_model),
            ("raw_llm_story", f"LLM seul sans pare-feu ({llm_model})", llm_model),
        ]:
            json_ok = 0
            inv_pass = 0
            entail_ok = 0
            gherkin_counts: list[int] = []
            lats: list[float] = []
            with httpx.Client() as client:
                for feat in features:
                    t0 = time.perf_counter()
                    prompt = (
                        f"Write a French INVEST user story for SaaS feature '{feat.title}'. "
                        f"Known feedback IDs: {feat.feedback_ids}. Return JSON with keys: "
                        "as_a, i_want, so_that, acceptance_criteria (list of {given,when,then}), "
                        "story_points (int), cited_feedback_ids (list of str)."
                    )
                    parsed: dict[str, Any] | None = None
                    try:
                        r = client.post(
                            f"{base_url}/api/chat",
                            json={
                                "model": model,
                                "messages": [{"role": "user", "content": prompt}],
                                "stream": False,
                                "think": False,
                                "format": "json",
                                "options": {"temperature": 0.3, "num_predict": 420},
                            },
                            timeout=30.0,
                        )
                        r.raise_for_status()
                        parsed = extract_json(str(r.json().get("message", {}).get("content", "")))
                    except (httpx.HTTPError, ValueError, KeyError, TypeError):
                        parsed = None
                    lats.append((time.perf_counter() - t0) * 1000.0)
                    if not parsed:
                        gherkin_counts.append(0)
                        continue
                    json_ok += 1
                    criteria = parsed.get("acceptance_criteria") or []
                    gherkin_counts.append(len(criteria) if isinstance(criteria, list) else 0)
                    cited = parsed.get("cited_feedback_ids") or []
                    cited_clean = [str(c) for c in cited] if isinstance(cited, list) else []
                    has_entailment = (
                        bool(cited_clean)
                        and all(c in valid_fb_ids for c in cited_clean)
                        and not any(c in injected_fb_ids for c in cited_clean)
                    )
                    if has_entailment:
                        entail_ok += 1
                    sp = parsed.get("story_points")
                    invest_ok = all(bool(str(parsed.get(k, "")).strip()) for k in ("as_a", "i_want", "so_that"))
                    if invest_ok and len(criteria) >= 3 and has_entailment and sp in {1, 2, 3, 5, 8, 13}:
                        inv_pass += 1
            n = max(1, len(features))
            results.append(
                {
                    "approach_id": approach_id,
                    "label": label,
                    "n_stories": len(features),
                    "json_valid_rate": round(json_ok / n, 4),
                    "invariant_pass_rate": round(inv_pass / n, 4),
                    "citation_entailment_rate": round(entail_ok / n, 4),
                    "avg_gherkin_count": round(sum(gherkin_counts) / n, 2),
                    "latency_p50_ms": percentile(lats, 50),
                }
            )

    p_inv_pass = 0
    p_entail = 0
    p_gherkin: list[int] = []
    p_lats: list[float] = []
    for feat in features:
        t0 = time.perf_counter()
        resp = story_gen.generate(
            StoryGenerateRequest(
                feature_id=feat.id,
                mode="hybrid" if ollama_available else "offline",
            )
        )
        p_lats.append((time.perf_counter() - t0) * 1000.0)
        if resp.invariant_report.passed:
            p_inv_pass += 1
        cited = resp.story.source_feedback_ids
        if cited and all(c in valid_fb_ids for c in cited) and not any(c in injected_fb_ids for c in cited):
            p_entail += 1
        p_gherkin.append(len(resp.story.acceptance_criteria))
    n = max(1, len(features))
    results.append(
        {
            "approach_id": "pulsepo_hybrid_story",
            "label": "PulsePO Hybride + Pare-feu PO-I01..PO-I10 & Réparation Monotone",
            "n_stories": len(features),
            "json_valid_rate": 1.0,
            "invariant_pass_rate": round(p_inv_pass / n, 4),
            "citation_entailment_rate": round(p_entail / n, 4),
            "avg_gherkin_count": round(sum(p_gherkin) / n, 2),
            "latency_p50_ms": percentile(p_lats, 50),
        }
    )
    if tmp_db.exists():
        tmp_db.unlink()
    return results
