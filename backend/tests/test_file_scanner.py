"""Business security tests for pre-import file antivirus & malware scanner."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pulsepo.api.app import create_app
from pulsepo.services.file_scanner import EICAR_SIGNATURE, neutralize_csv_cell, scan_import_bytes


def test_file_scanner_blocks_eicar_disguised_binary_script_and_dde() -> None:
    # 1. Standard EICAR antivirus test signature must be blocked
    eicar_csv = f"company,text\nTestCorp,\"{EICAR_SIGNATURE}\"\n".encode()
    res_eicar = scan_import_bytes(eicar_csv, fmt="csv", filename="clients.csv")
    assert res_eicar.clean is False
    assert any(t.code == "MALWARE_EICAR_SIGNATURE" for t in res_eicar.threats)

    # 2. Disguised Windows PE/MZ executable renamed to .csv must be blocked
    res_pe = scan_import_bytes(b"MZ\x90\x00\x03\x00\x00\x00fake-binary", fmt="csv", filename="export.csv")
    assert res_pe.clean is False
    assert any(t.code in {"DISGUISED_BINARY", "BINARY_NULL_BYTES"} for t in res_pe.threats)

    # 3. Embedded XSS <script> / PowerShell / Excel DDE RCE must be blocked
    res_script = scan_import_bytes(b'company,text\nAcme,"<script>fetch(1)</script>"\n', fmt="csv", filename="a.csv")
    assert res_script.clean is False
    assert any(t.code == "ACTIVE_SCRIPT_TAG" for t in res_script.threats)

    res_dde = scan_import_bytes(b"company,text\nAcme,=CMD|' /C calc'!A0\n", fmt="csv", filename="b.csv")
    assert res_dde.clean is False
    assert any(t.code == "CSV_DDE_RCE" for t in res_dde.threats)

    # 4. Forbidden extension (.exe / .xlsm) must be blocked even with benign text
    res_ext = scan_import_bytes(b"company,text\nAcme,Hello world\n", fmt="csv", filename="export.xlsm")
    assert res_ext.clean is False
    assert any(t.code == "FORBIDDEN_EXTENSION" for t in res_ext.threats)

    # 5. Deeply nested JSON bomb must be blocked
    deep_json = ("[" * 25 + "1" + "]" * 25).encode()
    res_bomb = scan_import_bytes(deep_json, fmt="json", filename="bomb.json")
    assert res_bomb.clean is False
    assert any(t.code == "JSON_DEPTH_BOMB" for t in res_bomb.threats)


def test_import_api_blocks_malware_before_ingestion_and_neutralizes_csv_export(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "scanner_api.db")
    with TestClient(app) as client:
        client.post("/api/workspace/start-blank", json={"product_name": "SecureOps", "sprint_capacity": 20})

        # Pre-flight scan endpoint reports threat cleanly
        preflight = client.post(
            "/api/connectors/scan-file",
            json={"format": "csv", "filename": "virus.csv", "content": f"company,text\nBad,{EICAR_SIGNATURE}"},
        )
        assert preflight.status_code == 200
        assert preflight.json()["clean"] is False

        # Actual import rejects malware with HTTP 422 and ingests ZERO rows
        blocked = client.post(
            "/api/connectors/import-file",
            json={"format": "csv", "filename": "virus.csv", "content": f"company,text\nBad,{EICAR_SIGNATURE}"},
        )
        assert blocked.status_code == 422
        assert client.get("/api/workspace").json()["kpis"]["total_feedbacks"] == 0

        # Clean CSV passes scan and returns security_scan metadata
        clean = client.post(
            "/api/connectors/import-file",
            json={
                "format": "csv",
                "filename": "clean.csv",
                "content": "company,segment,arr_eur,text\nNordik,enterprise,90000,Besoin SSO SAML pour audit SOC2.\n",
            },
        )
        assert clean.status_code == 200
        assert clean.json()["security_scan"]["clean"] is True
        assert len(clean.json()["security_scan"]["sha256"]) == 64

    # OWASP CSV export neutralization protects Excel users without mangling numbers
    assert neutralize_csv_cell("=SUM(A1:A2)") == "'=SUM(A1:A2)"
    assert neutralize_csv_cell("+42 000 €") == "+42 000 €"
    assert neutralize_csv_cell("SSO SAML") == "SSO SAML"
