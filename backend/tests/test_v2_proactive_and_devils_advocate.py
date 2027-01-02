"""Business & functional tests for PulsePO v2: Proactive Inbox, Devil's Advocate, DoR & Native MCP."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.testclient import TestClient

from pulsepo.api.app import create_app
from pulsepo.domain.models import FeatureCandidate
from pulsepo.services.file_scanner import EICAR_SIGNATURE


def _make_client(tmp_path: Path) -> TestClient:
    app = create_app(db_path=tmp_path / "pulsepo_v2_test.db")
    return TestClient(app, base_url="http://127.0.0.1")


def _parse_mcp_body(resp) -> dict:
    """Parse Streamable HTTP MCP response (handles both JSON and text/event-stream frames)."""
    ct = resp.headers.get("content-type", "")
    if "application/json" in ct:
        return resp.json()
    for line in resp.text.splitlines():
        if line.startswith("data:"):
            raw = line.removeprefix("data:").strip()
            if raw:
                return json.loads(raw)
    raise AssertionError(f"Unparseable MCP response ({resp.status_code}, {ct}): {resp.text[:300]}")


def test_decision_inbox_interrupt_budget_and_moscow_cap_flow(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        resp = client.get("/api/decisions/inbox")
        assert resp.status_code == 200
        inbox = resp.json()

        budget = inbox["interrupt_budget"]
        assert budget["max_critical_alerts_per_day"] == 1
        assert budget["critical_alerts_sent_today"] <= 1
        assert budget["digest_cadence"] == "daily_morning"
        assert budget["cooldown_hours"] == 72

        cap = inbox["moscow_capacity"]
        assert cap["must_cap_pct"] == 60
        assert cap["sprint_capacity"] == 24
        assert cap["must_ratio_pct"] <= 60.0
        assert cap["must_over_capacity"] is False

        decisions = inbox["decisions"]
        assert 1 <= len(decisions) <= 4
        assert all(d["ai_generated"] is True for d in decisions)
        assert sum(1 for d in decisions if d["priority_level"] == "critical") <= 1

        # Explicitly approve promoting the top high-ARR non-Must candidate -> triggers >60% Must cap alert
        promote_dec = next(d for d in decisions if d["kind"] == "promote_must")
        act_resp = client.post(
            f"/api/decisions/{promote_dec['id']}/act",
            json={"action": "approve", "note": "Validé en comité sprint"},
        )
        assert act_resp.status_code == 200
        act_data = act_resp.json()
        assert act_data["status"] == "approved"
        assert "promu en Must" in (act_data["applied_change"] or "")

        updated_inbox = act_data["inbox"]
        assert updated_inbox["moscow_capacity"]["must_over_capacity"] is True
        assert updated_inbox["moscow_capacity"]["must_ratio_pct"] > 60.0
        drop_id = updated_inbox["moscow_capacity"]["proposed_drop_feature_id"]
        assert drop_id is not None

        cap_alert = next(d for d in updated_inbox["decisions"] if d["kind"] == "capacity_alert")
        assert cap_alert["target_feature_id"] == drop_id

        # Approve capacity demotion -> explicitly moves smallest non-security Must back to Should
        demote_resp = client.post(
            f"/api/decisions/{cap_alert['id']}/act",
            json={"action": "approve"},
        )
        assert demote_resp.status_code == 200
        assert demote_resp.json()["inbox"]["moscow_capacity"]["must_points"] < updated_inbox["moscow_capacity"]["must_points"]


def test_decision_dismiss_persists_and_logs_harness_calibration_signal(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        inbox = client.get("/api/decisions/inbox").json()
        dedup_dec = next(d for d in inbox["decisions"] if d["kind"] == "merge_duplicates")

        dismiss_resp = client.post(
            f"/api/decisions/{dedup_dec['id']}/act",
            json={"action": "dismiss", "note": "Déjà regroupé dans le backlog Q2"},
        )
        assert dismiss_resp.status_code == 200
        assert dismiss_resp.json()["status"] == "dismissed"

        # Persisted in SQLite app_state on subsequent reads
        refreshed = client.get("/api/decisions/inbox").json()
        same_dec = next(d for d in refreshed["decisions"] if d["id"] == dedup_dec["id"])
        assert same_dec["status"] == "dismissed"
        assert len(refreshed["acted_log"]) >= 1

        # Harness ledger received the negative calibration signal
        harness = client.get("/api/harness/summary").json()
        assert harness["thumbs_down"] >= 1


def test_simulate_incoming_enterprise_churn_and_duplicate_cluster(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        before_inbox = client.get("/api/decisions/inbox").json()
        before_dedup = before_inbox["interrupt_budget"]["silent_dedup_count"]

        sim = client.post(
            "/api/proactive/simulate-incoming",
            json={"scenario": "enterprise_churn"},
        )
        assert sim.status_code == 200
        data = sim.json()
        assert data["feedback"]["company"] == "Solstice Telecom"
        assert data["feedback"]["quarantined"] is False
        assert data["affected_feature_id"] == "FEAT-02"
        assert data["before_rank"] is not None
        assert data["after_rank"] is not None
        assert data["after_rank"] <= data["before_rank"]
        assert data["new_decision"] is not None
        assert data["inbox"]["moscow_capacity"]["must_over_capacity"] is True

        sim_dup = client.post(
            "/api/proactive/simulate-incoming",
            json={"scenario": "duplicate_cluster"},
        )
        assert sim_dup.status_code == 200
        assert sim_dup.json()["inbox"]["interrupt_budget"]["silent_dedup_count"] > before_dedup


def test_devils_advocate_sensitivity_opportunity_cost_single_customer_and_ui_patches(
    tmp_path: Path,
) -> None:
    app = create_app(db_path=tmp_path / "pulsepo_devil.db")
    # Inject a synthetic single-customer feature to assert single-customer noise warning
    svc = app.state.services
    svc.repo.upsert_feature(
        FeatureCandidate(
            id="FEAT-99",
            title="Connecteur ERP spécifique AlphaCorp",
            theme="custom_dashboards",
            description="Demande spécifique portée par un seul client.",
            segment_focus="enterprise",
            reach=40,
            impact=2.0,
            confidence=0.65,
            effort=2.0,
            story_points=5,
            business_value=6,
            time_criticality=5,
            risk_reduction=4,
            is_security_compliance=False,
            is_tech_debt=False,
            feedback_ids=["FB-001"],
            rank=11,
        )
    )

    with TestClient(app, base_url="http://127.0.0.1") as client:
        # 1. Security feature FEAT-01: Effort flip + RICE bias note + Zod ui_patches
        res_sec = client.post(
            "/api/features/devils-advocate",
            json={"feature_id": "FEAT-01", "simulated_effort": 8.0, "force_must": True},
        )
        assert res_sec.status_code == 200
        d1 = res_sec.json()
        assert d1["reach_unit"] == "utilisateurs / trimestre"
        assert d1["effort_validated_by_dev"] is False
        assert d1["effort_confidence_label"] == "Hypothèse IA · À valider par Dev"
        assert d1["simulated_rice"] < d1["current_rice"]
        assert "Biais RICE" in d1["rice_bias_note"]
        assert d1["single_customer_warning"] is None
        assert d1["distinct_customers"] >= 4

        patches = d1["ui_patches"]
        components = {p["component"]: p["op"] for p in patches}
        assert components["DevilsAdvocateDrawer"] == "upsert_node"
        assert components["OpportunityCostBanner"] == "upsert_node"
        assert components["ComparisonSplitCard"] == "patch_props"

        # 2. Promoting FEAT-02 (8 pts) into Must exceeds 60% capacity and identifies displaced Must feature(s)
        res_oc = client.post(
            "/api/features/devils-advocate",
            json={"feature_id": "FEAT-02", "simulated_effort": 6.5, "force_must": True},
        )
        assert res_oc.status_code == 200
        oc = res_oc.json()["opportunity_cost"]
        assert oc["would_exceed_must_cap"] is True
        assert oc["projected_must_pct"] > 60.0
        assert len(oc["displaced_features"]) >= 1
        assert res_oc.json()["simulated_rank"] > res_oc.json()["current_rank"]

        # 3. Single-customer noise check on FEAT-99
        res_single = client.post(
            "/api/features/devils-advocate",
            json={"feature_id": "FEAT-99"},
        )
        assert res_single.status_code == 200
        d_single = res_single.json()
        assert d_single["distinct_customers"] == 1
        assert d_single["single_customer_warning"] is not None
        assert "un seul client" in d_single["single_customer_warning"]


def test_story_dor_endpoint_and_generate_story_attachment(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        # FEAT-03 is 13 pts (> 8 pts) -> must include mvp_split
        dor_large = client.get("/api/stories/FEAT-03/dor")
        assert dor_large.status_code == 200
        d3 = dor_large.json()
        assert 35 <= d3["ready_score_pct"] <= 95
        assert len(d3["open_questions_tech"]) >= 2
        assert len(d3["open_questions_design"]) >= 2
        assert d3["mvp_split"] is not None
        assert d3["mvp_split"]["required"] is True
        assert d3["mvp_split"]["total_points"] == 13
        assert sum(s["points"] for s in d3["mvp_split"]["proposed_slices"]) == 13

        # FEAT-04 is 5 pts (<= 8 pts) -> mvp_split is None
        dor_small = client.get("/api/stories/FEAT-04/dor")
        assert dor_small.status_code == 200
        assert dor_small.json()["mvp_split"] is None

        # POST /api/stories/generate attaches dor + >= 3 Gherkin criteria
        gen = client.post(
            "/api/stories/generate",
            json={"feature_id": "FEAT-03", "mode": "offline"},
        )
        assert gen.status_code == 200
        body = gen.json()
        assert len(body["story"]["acceptance_criteria"]) >= 3
        assert body["dor"] is not None
        assert body["dor"]["mvp_split"]["required"] is True


def test_native_fastapi_mcp_endpoint_and_legacy_compat(tmp_path: Path) -> None:
    with _make_client(tmp_path) as client:
        info = client.get("/api/mcp/info")
        assert info.status_code == 200
        info_data = info.json()
        assert info_data["native_mcp_endpoint"] == "/mcp"
        assert set(info_data["native_mcp_tools"]) == {
            "analyze_feedbacks",
            "get_decision_inbox",
            "prioritize_backlog",
            "run_devils_advocate",
            "generate_user_story",
            "ask_copilot",
            "scan_import_file",
        }

        mcp_headers = {
            "Accept": "application/json, text/event-stream",
            "Content-Type": "application/json",
        }
        list_resp = client.post(
            "/mcp",
            headers=mcp_headers,
            json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
        )
        assert list_resp.status_code == 200
        list_payload = _parse_mcp_body(list_resp)
        tool_names = {t["name"] for t in list_payload["result"]["tools"]}
        assert "get_decision_inbox" in tool_names
        assert "run_devils_advocate" in tool_names
        assert "scan_import_file" in tool_names

        # Invoke get_decision_inbox via native /mcp
        call_inbox = client.post(
            "/mcp",
            headers=mcp_headers,
            json={
                "jsonrpc": "2.0",
                "id": 2,
                "method": "tools/call",
                "params": {"name": "get_decision_inbox", "arguments": {}},
            },
        )
        assert call_inbox.status_code == 200
        inbox_payload = _parse_mcp_body(call_inbox)
        assert inbox_payload["result"]["isError"] is False
        inbox_json = json.loads(inbox_payload["result"]["content"][0]["text"])
        assert inbox_json["interrupt_budget"]["max_critical_alerts_per_day"] == 1

        # Invoke scan_import_file with EICAR test signature via native /mcp
        call_scan = client.post(
            "/mcp",
            headers=mcp_headers,
            json={
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {
                    "name": "scan_import_file",
                    "arguments": {
                        "content": f"company,text\nAcme,{EICAR_SIGNATURE}\n",
                        "fmt": "csv",
                        "filename": "eicar.csv",
                    },
                },
            },
        )
        assert call_scan.status_code == 200
        scan_payload = _parse_mcp_body(call_scan)
        scan_json = json.loads(scan_payload["result"]["content"][0]["text"])
        assert scan_json["clean"] is False

        # Backward compatibility: legacy /api/mcp still works
        legacy = client.post(
            "/api/mcp",
            json={"jsonrpc": "2.0", "id": 9, "method": "tools/list", "params": {}},
        )
        assert legacy.status_code == 200
        assert len(legacy.json()["result"]["tools"]) >= 7
