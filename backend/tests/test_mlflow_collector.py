from __future__ import annotations

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pulsepo.api.app import create_app
from pulsepo.services.mlflow_telemetry import MLflowTelemetryCollector


def test_mlflow_collector_records_live_interactions_and_redacts_dpo_pairs(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "mlflow_test.db")
    with TestClient(app) as client:
        # 1. Live feedback ingestion logs an anonymized interaction
        fb = client.post(
            "/api/feedbacks",
            json={
                "channel": "support_ticket",
                "company": "Thiga Client",
                "segment": "enterprise",
                "arr_eur": 120000,
                "text": "Urgent SSO SAML bloque pour contact@secret-client.fr avant renouvellement.",
            },
        )
        assert fb.status_code == 200

        # 2. Story generation logs interaction
        st = client.post("/api/stories/generate", json={"feature_id": "FEAT-01", "mode": "offline"})
        assert st.status_code == 200

        # 3. HITL PO-Edit Diff creates a PII-redacted DPO pair for Thiga model fine-tuning
        hitl = client.post(
            "/api/harness/feedback",
            json={
                "target_type": "story",
                "target_id": st.json()["story"]["id"],
                "signal_type": "PO_EDIT_VERIFIED",
                "rating": "edited",
                "reason_tag": "Critères sécurité précisés",
                "draft_ai": "Draft initial contenant john.doe@client.com",
                "accepted_po": "Version validée PO sans email avec audit RBAC strict +33 6 12 34 56 78",
                "confirm_human": True,
            },
        )
        assert hitl.status_code == 200

        # 4. MLflow status & DPO JSONL export reflect real traces with zero PII
        status = client.get("/api/mlflow/status")
        assert status.status_code == 200
        sdata = status.json()
        assert sdata["total_interactions"] >= 2
        assert sdata["finetune_dpo_pairs"] == 1

        exp = client.get("/api/mlflow/export-finetune")
        assert exp.status_code == 200
        lines = [line for line in exp.text.splitlines() if line.strip()]
        assert len(lines) == 1
        pair = json.loads(lines[0])
        assert pair["pii_redacted"] is True
        assert "john.doe@client.com" not in pair["rejected"]
        assert "+33 6 12 34 56 78" not in pair["chosen"]
        assert "[REDACTED_EMAIL]" in pair["rejected"]

        # 5. Benchmark sync logs evaluation runs into MLflow ledger
        sync = client.post("/api/mlflow/sync-benchmarks")
        assert sync.status_code == 200
        assert sync.json()["synced_runs"] >= 4


def test_mlflow_resolves_self_hosted_and_databricks_managed_modes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    collector = MLflowTelemetryCollector(trace_dir=tmp_path / "traces")

    # 1. Self-Hosted MLflow with Basic Auth
    monkeypatch.setenv("MLFLOW_TRACKING_URI", "http://127.0.0.1:5000")
    monkeypatch.delenv("MLFLOW_TRACKING_TOKEN", raising=False)
    monkeypatch.delenv("DATABRICKS_TOKEN", raising=False)
    monkeypatch.setenv("MLFLOW_TRACKING_USERNAME", "pulsepo")
    monkeypatch.setenv("MLFLOW_TRACKING_PASSWORD", "secret-pass")

    status_self = collector.get_status()
    assert status_self["configured"] is True
    assert status_self["backend_mode"] == "self_hosted_mlflow"
    assert status_self["tracking_uri"] == "http://127.0.0.1:5000"
    assert collector._headers()["Authorization"].startswith("Basic ")

    # 2. Managed MLflow on Databricks using standard MLFLOW_TRACKING_URI=databricks
    monkeypatch.setenv("MLFLOW_TRACKING_URI", "databricks")
    monkeypatch.setenv("DATABRICKS_HOST", "https://dbc-demo.cloud.databricks.com/")
    monkeypatch.setenv("DATABRICKS_TOKEN", "test-databricks-bearer-token")
    monkeypatch.delenv("MLFLOW_TRACKING_USERNAME", raising=False)
    monkeypatch.delenv("MLFLOW_TRACKING_PASSWORD", raising=False)

    status_dbx = collector.get_status()
    assert status_dbx["configured"] is True
    assert status_dbx["backend_mode"] == "databricks_managed_mlflow"
    assert status_dbx["tracking_uri"] == "https://dbc-demo.cloud.databricks.com"
    assert collector._headers()["Authorization"] == "Bearer test-databricks-bearer-token"
    assert "test-databricks-bearer-token" not in json.dumps(status_dbx)
