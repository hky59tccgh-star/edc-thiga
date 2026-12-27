from __future__ import annotations

import base64
import json
import os
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

from pulsepo.constants.policy import PII_PATTERNS
from pulsepo.storage.repository import REPO_ROOT


def _redact_pii(text: str) -> str:
    cleaned = text
    for label, pattern in PII_PATTERNS:
        cleaned = pattern.sub(f"[REDACTED_{label.upper()}]", cleaned)
    return cleaned


class MLflowTelemetryCollector:
    """Collects PII-redacted live interactions, evals & DPO/SFT pairs for MLflow and Thiga fine-tuning."""

    def __init__(self, trace_dir: Path | None = None) -> None:
        self.trace_dir = trace_dir or (REPO_ROOT / "data" / "mlflow_traces")
        self.interactions_path = self.trace_dir / "interactions.jsonl"
        self.evals_path = self.trace_dir / "evaluations.jsonl"
        self.finetune_path = self.trace_dir / "thiga_finetune_dpo.jsonl"

    @property
    def raw_tracking_uri(self) -> str:
        return os.getenv("MLFLOW_TRACKING_URI", "").strip().rstrip("/")

    @property
    def tracking_uri(self) -> str:
        raw = self.raw_tracking_uri
        if raw.lower() == "databricks":
            host = os.getenv("DATABRICKS_HOST", "").strip().rstrip("/")
            if host and not host.startswith(("http://", "https://")):
                host = f"https://{host}"
            return host
        return raw

    @property
    def is_databricks(self) -> bool:
        raw = self.raw_tracking_uri.lower()
        uri = self.tracking_uri.lower()
        return raw == "databricks" or "databricks.com" in uri or "azuredatabricks.net" in uri

    @property
    def experiment_name(self) -> str:
        return os.getenv("MLFLOW_EXPERIMENT_NAME", "/Shared/pulsepo-thiga-agents").strip()

    @property
    def tracking_token(self) -> str:
        return (
            os.getenv("MLFLOW_TRACKING_TOKEN", "").strip()
            or os.getenv("DATABRICKS_TOKEN", "").strip()
        )

    @property
    def is_remote_http(self) -> bool:
        return self.tracking_uri.startswith(("http://", "https://"))

    def _headers(self) -> dict[str, str]:
        hdr = {"Content-Type": "application/json"}
        if self.tracking_token:
            hdr["Authorization"] = f"Bearer {self.tracking_token}"
        else:
            user = os.getenv("MLFLOW_TRACKING_USERNAME", "").strip()
            pwd = os.getenv("MLFLOW_TRACKING_PASSWORD", "").strip()
            if user and pwd:
                encoded = base64.b64encode(f"{user}:{pwd}".encode()).decode("ascii")
                hdr["Authorization"] = f"Basic {encoded}"
        return hdr

    def _append_jsonl(self, path: Path, record: dict[str, Any]) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("a", encoding="utf-8") as fh:
            fh.write(json.dumps(record, ensure_ascii=False) + "\n")

    def _push_to_mlflow_rest(
        self,
        run_name: str,
        metrics: dict[str, float],
        params: dict[str, str],
        tags: dict[str, str],
    ) -> str | None:
        if not self.is_remote_http:
            return None
        try:
            with httpx.Client(timeout=2.5) as client:
                exp_id = os.getenv("MLFLOW_EXPERIMENT_ID", "").strip()
                if not exp_id:
                    r_exp = client.get(
                        f"{self.tracking_uri}/api/2.0/mlflow/experiments/get-by-name",
                        params={"experiment_name": self.experiment_name},
                        headers=self._headers(),
                    )
                    if r_exp.status_code == 200:
                        exp_id = str(r_exp.json().get("experiment", {}).get("experiment_id", ""))
                    else:
                        r_new = client.post(
                            f"{self.tracking_uri}/api/2.0/mlflow/experiments/create",
                            headers=self._headers(),
                            json={"name": self.experiment_name},
                        )
                        if r_new.status_code == 200:
                            exp_id = str(r_new.json().get("experiment_id", ""))
                if not exp_id:
                    return None

                now_ms = int(time.time() * 1000)
                r_run = client.post(
                    f"{self.tracking_uri}/api/2.0/mlflow/runs/create",
                    headers=self._headers(),
                    json={
                        "experiment_id": exp_id,
                        "run_name": run_name[:120],
                        "start_time": now_ms,
                        "tags": [
                            {"key": k, "value": str(v)[:4500] if k == "mlflow.note.content" else str(v)[:250]}
                            for k, v in tags.items()
                        ],
                    },
                )
                if r_run.status_code != 200:
                    return None
                run_id = str(r_run.json()["run"]["info"]["run_id"])
                client.post(
                    f"{self.tracking_uri}/api/2.0/mlflow/runs/log-batch",
                    headers=self._headers(),
                    json={
                        "run_id": run_id,
                        "metrics": [
                            {"key": k, "value": float(v), "timestamp": now_ms, "step": 0}
                            for k, v in metrics.items()
                        ],
                        "params": [{"key": k, "value": str(v)[:250]} for k, v in params.items()],
                    },
                )
                client.post(
                    f"{self.tracking_uri}/api/2.0/mlflow/runs/update",
                    headers=self._headers(),
                    json={"run_id": run_id, "status": "FINISHED", "end_time": int(time.time() * 1000)},
                )
                return run_id
        except (httpx.HTTPError, ValueError, KeyError, TypeError):
            return None

    def log_interaction(
        self,
        interaction_type: str,
        input_text: str,
        output_summary: str,
        model_used: str,
        route_tier: str,
        latency_ms: float,
        estimated_cost_usd: float,
        confidence: float = 0.0,
        invariants_passed: bool = True,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        ts = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        safe_input = _redact_pii(input_text)[:1200]
        safe_output = _redact_pii(output_summary)[:1600]
        metrics = {
            "latency_ms": round(float(latency_ms), 2),
            "estimated_cost_usd": round(float(estimated_cost_usd), 6),
            "confidence": round(float(confidence), 4),
            "invariants_passed": 1.0 if invariants_passed else 0.0,
        }
        params = {
            "interaction_type": interaction_type,
            "model_used": model_used,
            "route_tier": route_tier,
            "input_preview": safe_input[:240],
            "output_preview": safe_output[:240],
        }
        note_md = (
            f"### PulsePO · `{interaction_type}` (PO-I06 PII-Free)\n\n"
            f"- **Modèle :** `{model_used}` (`{route_tier}`)\n"
            f"- **Latence :** `{metrics['latency_ms']} ms` · **Confiance :** `{metrics['confidence']}`\n\n"
            f"#### Entrée\n```\n{safe_input[:900]}\n```\n\n"
            f"#### Sortie générée\n{safe_output[:1600]}"
        )
        tags = {
            "app": "pulsepo",
            "tenant": "thiga-kairo-pm",
            "pii_redacted": "true",
            "interaction_type": interaction_type,
            "mlflow.note.content": note_md,
        }
        mlflow_run_id = self._push_to_mlflow_rest(f"live-{interaction_type}", metrics, params, tags)

        record: dict[str, Any] = {
            "timestamp": ts,
            "interaction_type": interaction_type,
            "experiment": self.experiment_name,
            "mlflow_run_id": mlflow_run_id,
            "input": safe_input,
            "output": safe_output,
            "model_used": model_used,
            "route_tier": route_tier,
            "metrics": metrics,
            "metadata": metadata or {},
            "pii_redacted": True,
        }
        self._append_jsonl(self.interactions_path, record)
        return record

    def log_finetune_pair(
        self,
        target_type: str,
        target_id: str,
        prompt_context: str,
        chosen_po: str,
        rejected_ai: str,
        provenance: str = "PO_EDIT_VERIFIED",
        reason_tag: str | None = None,
    ) -> dict[str, Any]:
        ts = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        pair = {
            "timestamp": ts,
            "dataset": "thiga-po-finetune-dpo-v1",
            "target_type": target_type,
            "target_id": target_id,
            "provenance": provenance,
            "reason_tag": _redact_pii(reason_tag) if reason_tag else None,
            "prompt": _redact_pii(prompt_context)[:1500],
            "chosen": _redact_pii(chosen_po)[:2000],
            "rejected": _redact_pii(rejected_ai)[:2000],
            "pii_redacted": True,
        }
        dpo_note = (
            f"### Paire Fine-Tuning DPO (`{target_type}:{target_id}` · PO-I06 PII-Free)\n\n"
            f"- **Provenance :** `{provenance}`\n"
            f"- **Raison :** `{pair['reason_tag'] or 'n/a'}`\n\n"
            f"#### Rejeté (Draft IA)\n```\n{pair['rejected'][:900]}\n```\n\n"
            f"#### Choisi (Version validée PO)\n```\n{pair['chosen'][:900]}\n```"
        )
        mlflow_run_id = self._push_to_mlflow_rest(
            f"hitl-dpo-{target_type}",
            {"dpo_pair_logged": 1.0},
            {"target_type": target_type, "target_id": target_id, "provenance": provenance},
            {
                "app": "pulsepo",
                "purpose": "thiga_finetuning",
                "pii_redacted": "true",
                "mlflow.note.content": dpo_note,
            },
        )
        pair["mlflow_run_id"] = mlflow_run_id
        self._append_jsonl(self.finetune_path, pair)
        return pair

    def log_evaluation_run(self, benchmark_name: str, model_id: str, metrics: dict[str, float]) -> dict[str, Any]:
        ts = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        run_id = self._push_to_mlflow_rest(
            f"eval-{benchmark_name}-{model_id}",
            metrics,
            {"benchmark": benchmark_name, "model": model_id},
            {"app": "pulsepo", "kind": "evaluation", "tenant": "thiga-kairo-pm"},
        )
        rec = {
            "timestamp": ts,
            "benchmark": benchmark_name,
            "model": model_id,
            "mlflow_run_id": run_id,
            "metrics": metrics,
        }
        self._append_jsonl(self.evals_path, rec)
        return rec

    def _read_jsonl(self, path: Path) -> list[dict[str, Any]]:
        if not path.exists():
            return []
        rows: list[dict[str, Any]] = []
        for line in path.read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s:
                continue
            try:
                rows.append(json.loads(s))
            except json.JSONDecodeError:
                continue
        return rows

    def get_status(self) -> dict[str, Any]:
        interactions = self._read_jsonl(self.interactions_path)
        evals = self._read_jsonl(self.evals_path)
        dpo_pairs = self._read_jsonl(self.finetune_path)
        if self.is_remote_http:
            mode = "databricks_managed_mlflow" if self.is_databricks else "self_hosted_mlflow"
        else:
            mode = "mlflow_uri_configured" if self.raw_tracking_uri else "local_jsonl_buffer"
        last_ts = interactions[-1]["timestamp"] if interactions else (evals[-1]["timestamp"] if evals else None)
        return {
            "configured": self.is_remote_http,
            "backend_mode": mode,
            "tracking_uri": self.tracking_uri or "local://data/mlflow_traces",
            "experiment_name": self.experiment_name,
            "total_interactions": len(interactions),
            "total_eval_runs": len(evals),
            "finetune_dpo_pairs": len(dpo_pairs),
            "last_logged_at": last_ts,
            "recent_interactions": list(reversed(interactions[-5:])),
        }
