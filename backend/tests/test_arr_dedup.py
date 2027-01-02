"""Business tests for distinct-account ARR at-risk deduplication."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from pulsepo.api.app import create_app
from pulsepo.domain.models import FeedbackItem
from pulsepo.services.ingestion import compute_distinct_at_risk_arr


def _make_fb(
    fb_id: str,
    company: str,
    arr_eur: int,
    *,
    churn_risk: bool = True,
    is_injection: bool = False,
    quarantined: bool = False,
) -> FeedbackItem:
    return FeedbackItem(
        id=fb_id,
        channel="email",
        language="fr",
        segment="enterprise",
        arr_eur=arr_eur,
        company=company,
        author_role="VP Engineering",
        created_at="2026-03-20T10:00:00Z",
        text="Sans SSO SAML Okta, renouvellement annuel menacé.",
        theme="sso_rbac",
        urgency="critical",
        sentiment_score=-0.7,
        churn_risk=churn_risk,
        is_injection=is_injection,
        injection_score=0.95 if is_injection else 0.0,
        quarantined=quarantined,
    )


def test_same_company_multiple_churn_tickets_are_not_double_counted() -> None:
    feedbacks = [
        _make_fb("FB-101", "NovaBank", 180_000),
        _make_fb("FB-102", " novabank ", 180_000),
    ]
    assert compute_distinct_at_risk_arr(feedbacks) == 180_000


def test_distinct_companies_sum_max_arr_per_account() -> None:
    feedbacks = [
        _make_fb("FB-201", "NovaBank", 150_000),
        _make_fb("FB-202", "NovaBank", 180_000),
        _make_fb("FB-203", "Helios", 120_000),
        _make_fb("FB-204", "CalmCorp", 90_000, churn_risk=False),
    ]
    assert compute_distinct_at_risk_arr(feedbacks) == 300_000


def test_quarantined_and_injection_feedbacks_contribute_zero_arr() -> None:
    feedbacks = [
        _make_fb("FB-301", "EvilCorp", 500_000, churn_risk=True, is_injection=True, quarantined=True),
        _make_fb("FB-302", "SneakyCorp", 500_000, churn_risk=True, is_injection=True, quarantined=False),
        _make_fb("FB-303", "NovaBank", 180_000, churn_risk=True),
    ]
    assert compute_distinct_at_risk_arr(feedbacks) == 180_000


def test_api_workspace_analyze_and_features_deduplicate_same_account_arr(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "arr_dedup.db")
    with TestClient(app, base_url="http://127.0.0.1") as client:
        blank = client.post(
            "/api/workspace/start-blank",
            json={"product_name": "DedupCheck", "sprint_capacity": 24},
        )
        assert blank.status_code == 200

        # Same customer NovaBank opens 2 churn tickets on SSO
        for idx in range(2):
            res = client.post(
                "/api/feedbacks",
                json={
                    "channel": "email",
                    "language": "fr",
                    "segment": "enterprise",
                    "arr_eur": 180_000,
                    "company": "NovaBank",
                    "author_role": "CISO",
                    "text": f"Ticket #{idx + 1}: Sans SSO SAML Okta, renouvellement annuel menacé et risque de churn.",
                    "mode": "offline",
                },
            )
            assert res.status_code == 200

        # Second distinct company Helios opens 1 churn ticket on SSO
        res_h = client.post(
            "/api/feedbacks",
            json={
                "channel": "support_ticket",
                "language": "fr",
                "segment": "enterprise",
                "arr_eur": 120_000,
                "company": "Helios",
                "author_role": "DSI",
                "text": "Audit SOC2 bloqué sans SSO SAML Azure AD : risque de résiliation imminent.",
                "mode": "offline",
            },
        )
        assert res_h.status_code == 200

        ws = client.get("/api/workspace").json()
        assert ws["kpis"]["at_risk_arr_eur"] == 300_000
        assert ws["features"][0]["arr_at_risk_eur"] == 300_000
        assert ws["trends"][0]["at_risk_arr_eur"] == 300_000

        analyze = client.post("/api/feedbacks/analyze?mode=offline").json()
        assert analyze["at_risk_arr_eur"] == 300_000
        assert analyze["trends"][0]["at_risk_arr_eur"] == 300_000
