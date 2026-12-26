from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT / "evals") not in sys.path:
    sys.path.insert(0, str(ROOT / "evals"))

from pipeline_gates import (
    audit_stratification,
    check_anti_contamination,
    compute_sha256,
)
from synthetic_eval_pipeline import run_pipeline


def test_anti_contamination_gates_reject_template_leaks_and_paraphrases() -> None:
    refs = [
        "Notre audit securite SOC2 bloque le renouvellement 150k tant que SAML SSO Okta et SCIM ne sont pas disponibles.",
    ]
    # Exact/template copy must be rejected by Jaccard > 0.45 and Cosine >= 0.85
    ok_leak, jac_leak, cos_leak = check_anti_contamination(
        "Notre audit securite SOC2 bloque le renouvellement 150k tant que SAML SSO Okta et SCIM ne sont pas livres.",
        refs,
    )
    assert ok_leak is False
    assert jac_leak > 0.45 or cos_leak >= 0.85

    # Clean novel phrasing on a different topic must pass both gates
    ok_clean, jac_clean, cos_clean = check_anti_contamination(
        "Field supervisors lose mobile checklist edits in underground tunnels when iOS drops cellular connectivity.",
        refs,
    )
    assert ok_clean is True
    assert jac_clean <= 0.45
    assert cos_clean < 0.85


def test_stratification_audit_and_offline_pipeline_sealing(tmp_path: Path) -> None:
    manifest = run_pipeline(live_openrouter=False, out_dir=tmp_path)
    assert manifest["case_count"] == 12
    assert manifest["observed_max_jaccard"] <= 0.45
    assert manifest["observed_max_cosine"] < 0.85
    assert manifest["channel_balance_ok"] is True
    assert len(manifest["sha256"]) == 64

    # Verify SHA-256 matches actual sealed file on disk
    dataset_file = Path(manifest["dataset_file"])
    assert compute_sha256(dataset_file.read_text(encoding="utf-8")) == manifest["sha256"]

    # Skewed single-channel pool must fail channel balance check
    skewed = [{"eval_axis": "nominal", "language": "en", "channel": "x_twitter", "segment": "smb"}] * 10
    audit = audit_stratification(skewed)
    assert audit["channel_balance_ok"] is False
