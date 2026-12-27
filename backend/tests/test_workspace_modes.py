"""Business test: Live workspace starts blank and synthesizes backlog features from real feedback."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pulsepo.api.app import create_app


def test_live_blank_workspace_auto_creates_feature_and_story(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "live_mode.db")
    with TestClient(app) as client:
        # 1. Start a clean functional workspace for a custom product
        start = client.post(
            "/api/workspace/start-blank",
            json={"product_name": "Thiga Flow", "sprint_capacity": 20},
        )
        assert start.status_code == 200
        assert start.json()["workspace_mode"] == "live"
        assert start.json()["product_name"] == "Thiga Flow"

        ws = client.get("/api/workspace").json()
        assert ws["product_name"] == "Thiga Flow"
        assert ws["kpis"]["workspace_mode"] == "live"
        assert ws["kpis"]["total_feedbacks"] == 0
        assert len(ws["features"]) == 0
        assert len(ws["memory_constraints"]) == 1

        # 2. Add a real customer feedback -> automatically synthesizes FEAT-01 and ranks it
        fb = client.post(
            "/api/feedbacks",
            json={
                "text": "Nos équipes terrain ont besoin du mode hors-ligne mobile sur iOS en zone blanche.",
                "channel": "support_ticket",
                "language": "fr",
                "segment": "enterprise",
                "arr_eur": 85000,
                "company": "BatiNord",
                "author_role": "Directeur Exploitation",
                "mode": "offline",
            },
        )
        assert fb.status_code == 200
        assert fb.json()["quarantined"] is False

        ws_after = client.get("/api/workspace").json()
        assert ws_after["kpis"]["total_feedbacks"] == 1
        assert len(ws_after["features"]) == 1
        feat_id = ws_after["features"][0]["id"]
        assert ws_after["features"][0]["rank"] == 1

        # 3. Generate a sprint-ready User Story directly from the synthesized feature
        us = client.post("/api/stories/generate", json={"feature_id": feat_id, "mode": "offline"})
        assert us.status_code == 200
        assert us.json()["invariant_report"]["passed"] is True

        # 4. Resetting demo cleanly restores the full 48-feedback Kairo PM sandbox
        reset = client.post("/api/reset-demo")
        assert reset.status_code == 200
        assert reset.json()["product_name"] == "Kairo PM"
        assert reset.json()["kpis"]["workspace_mode"] == "demo"
        assert reset.json()["kpis"]["total_feedbacks"] == 48
