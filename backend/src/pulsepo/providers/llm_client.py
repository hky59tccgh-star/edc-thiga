"""System-2 Open-Source LLM Client (Ollama local + OpenRouter + Offline fallback)."""

from __future__ import annotations

import json
import os
import re
import time
from dataclasses import dataclass

import httpx

from pulsepo.constants.policy import (
    DEFAULT_LLM_MODEL,
    DEFAULT_OLLAMA_BASE_URL,
    DEFAULT_OPENROUTER_BASE_URL,
    DEFAULT_OPENROUTER_LLM_MODEL,
    DEFAULT_SLM_MODEL,
)
from pulsepo.domain.models import InferenceMode


@dataclass
class LLMResult:
    text: str
    provider: str
    model: str
    latency_ms: float
    estimated_cost_usd: float
    used_fallback: bool = False
    fallback_reason: str | None = None


class LLMClient:
    """Clean, zero-crash client for local Ollama open-source models and OpenRouter."""

    def __init__(self) -> None:
        self.ollama_base_url = os.getenv("OLLAMA_BASE_URL", DEFAULT_OLLAMA_BASE_URL).rstrip("/")
        self.slm_model = os.getenv("PULSEPO_SLM_MODEL", DEFAULT_SLM_MODEL)
        self.llm_model = os.getenv("PULSEPO_LLM_MODEL", DEFAULT_LLM_MODEL)
        self.openrouter_api_key = os.getenv("OPENROUTER_API_KEY", "").strip()
        self.openrouter_base_url = os.getenv(
            "OPENROUTER_BASE_URL", DEFAULT_OPENROUTER_BASE_URL
        ).rstrip("/")
        self.openrouter_model = os.getenv("PULSEPO_OPENROUTER_MODEL", DEFAULT_OPENROUTER_LLM_MODEL)
        self.hf_token = os.getenv("HF_TOKEN", "").strip()
        self.hf_base_url = os.getenv("HF_INFERENCE_BASE_URL", "https://router.huggingface.co/v1").rstrip("/")
        self.hf_model = os.getenv("HF_INFERENCE_MODEL", "Qwen/Qwen3.5-9B-Instruct")
        self._cached_models: list[str] | None = None
        self._cached_at: float = 0.0

    def probe_ollama(self, force: bool = False) -> tuple[bool, list[str]]:
        """Fast 0.8s health probe for local Ollama server and installed models."""
        now = time.monotonic()
        if not force and self._cached_models is not None and (now - self._cached_at) < 15.0:
            return len(self._cached_models) > 0, list(self._cached_models)

        try:
            with httpx.Client(timeout=0.8) as client:
                resp = client.get(f"{self.ollama_base_url}/api/tags")
                resp.raise_for_status()
                models = [
                    str(m.get("name", ""))
                    for m in resp.json().get("models", [])
                    if isinstance(m, dict) and m.get("name")
                ]
            self._cached_models = models
            self._cached_at = now
            return True, models
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            self._cached_models = []
            self._cached_at = now
            return False, []

    def _pick_ollama_model(self, available: list[str], prefer_large: bool) -> str | None:
        if not available:
            return None
        preferred = (
            [self.llm_model, self.slm_model]
            if prefer_large
            else [self.slm_model, self.llm_model]
        )
        for target in preferred:
            for installed in available:
                if installed == target or installed.startswith(target.split(":")[0]):
                    return installed
        return available[0]

    def _call_ollama(
        self,
        system_prompt: str,
        user_prompt: str,
        model: str,
        expect_json: bool = False,
        timeout_s: float = 12.0,
    ) -> LLMResult:
        t0 = time.perf_counter()
        payload: dict[str, object] = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "stream": False,
            "think": False,
            "options": {"temperature": 0.2, "num_predict": 700},
        }
        if expect_json:
            payload["format"] = "json"

        with httpx.Client(timeout=timeout_s) as client:
            resp = client.post(f"{self.ollama_base_url}/api/chat", json=payload)
            resp.raise_for_status()
            content = str(resp.json().get("message", {}).get("content", "")).strip()

        latency = round((time.perf_counter() - t0) * 1000, 2)
        return LLMResult(
            text=content,
            provider="ollama_local",
            model=model,
            latency_ms=latency,
            estimated_cost_usd=0.0,
            used_fallback=False,
        )

    def _call_openrouter(
        self,
        system_prompt: str,
        user_prompt: str,
        expect_json: bool = False,
        timeout_s: float = 12.0,
    ) -> LLMResult:
        t0 = time.perf_counter()
        headers = {
            "Authorization": f"Bearer {self.openrouter_api_key}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://pulsepo.local",
            "X-Title": "PulsePO",
        }
        payload: dict[str, object] = {
            "model": self.openrouter_model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.2,
            "max_tokens": 750,
        }
        if expect_json:
            payload["response_format"] = {"type": "json_object"}

        with httpx.Client(timeout=timeout_s) as client:
            resp = client.post(
                f"{self.openrouter_base_url}/chat/completions",
                headers=headers,
                json=payload,
            )
            resp.raise_for_status()
            data = resp.json()
            content = str(
                data.get("choices", [{}])[0].get("message", {}).get("content", "")
            ).strip()

        latency = round((time.perf_counter() - t0) * 1000, 2)
        return LLMResult(
            text=content,
            provider="openrouter",
            model=self.openrouter_model,
            latency_ms=latency,
            estimated_cost_usd=0.00045,
            used_fallback=False,
        )

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        mode: InferenceMode = "hybrid",
        prefer_large: bool = False,
        expect_json: bool = False,
    ) -> LLMResult:
        """Attempt LLM generation according to mode, falling back cleanly if unavailable."""
        if mode == "offline":
            return LLMResult(
                text="",
                provider="deterministic_offline",
                model="pulsepo-grounded-synthesizer-v1",
                latency_ms=0.5,
                estimated_cost_usd=0.0,
                used_fallback=True,
                fallback_reason="Mode offline sélectionné (0 appel réseau)",
            )

        if mode == "openrouter":
            if self.openrouter_api_key:
                try:
                    return self._call_openrouter(system_prompt, user_prompt, expect_json=expect_json)
                except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
                    return LLMResult(
                        text="",
                        provider="deterministic_offline",
                        model="pulsepo-grounded-synthesizer-v1",
                        latency_ms=1.0,
                        estimated_cost_usd=0.0,
                        used_fallback=True,
                        fallback_reason=f"OpenRouter indisponible ({type(exc).__name__}), repli déterministe",
                    )
            if self.hf_token:
                try:
                    t0 = time.perf_counter()
                    with httpx.Client(timeout=15.0) as client:
                        resp = client.post(
                            f"{self.hf_base_url}/chat/completions",
                            headers={"Authorization": f"Bearer {self.hf_token}"},
                            json={
                                "model": self.hf_model,
                                "messages": [
                                    {"role": "system", "content": system_prompt},
                                    {"role": "user", "content": user_prompt},
                                ],
                                "temperature": 0.2,
                                "max_tokens": 750,
                            },
                        )
                        resp.raise_for_status()
                        txt = str(resp.json().get("choices", [{}])[0].get("message", {}).get("content", "")).strip()
                    return LLMResult(
                        text=txt,
                        provider="huggingface_router",
                        model=self.hf_model,
                        latency_ms=round((time.perf_counter() - t0) * 1000, 2),
                        estimated_cost_usd=0.0002,
                        used_fallback=False,
                    )
                except (httpx.HTTPError, ValueError, KeyError, TypeError):
                    pass
            return LLMResult(
                text="",
                provider="deterministic_offline",
                model="pulsepo-grounded-synthesizer-v1",
                latency_ms=0.5,
                estimated_cost_usd=0.0,
                used_fallback=True,
                fallback_reason="OPENROUTER_API_KEY / HF_TOKEN non configurées, repli déterministe",
            )

        # hybrid or ollama -> probe local Ollama
        ok, models = self.probe_ollama()
        if ok:
            chosen = self._pick_ollama_model(models, prefer_large=prefer_large)
            if chosen:
                try:
                    return self._call_ollama(
                        system_prompt, user_prompt, model=chosen, expect_json=expect_json
                    )
                except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
                    return LLMResult(
                        text="",
                        provider="deterministic_offline",
                        model="pulsepo-grounded-synthesizer-v1",
                        latency_ms=1.0,
                        estimated_cost_usd=0.0,
                        used_fallback=True,
                        fallback_reason=f"Ollama erreur ({type(exc).__name__}), repli déterministe",
                    )

        return LLMResult(
            text="",
            provider="deterministic_offline",
            model="pulsepo-grounded-synthesizer-v1",
            latency_ms=0.5,
            estimated_cost_usd=0.0,
            used_fallback=True,
            fallback_reason="Ollama local non détecté sur 127.0.0.1:11434, repli déterministe",
        )

    @staticmethod
    def parse_json_object(raw: str) -> dict[str, object] | None:
        """Extract a JSON object safely from raw LLM output."""
        if not raw:
            return None
        cleaned = raw.strip()
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if not match:
            return None
        try:
            parsed = json.loads(match.group(0))
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None
