"""Business tests for RICE/WSJF What-If prioritization, PO-I08, conflicts & 4-tier memory."""

from __future__ import annotations

from pathlib import Path

from pulsepo.domain.models import PrioritizeRequest
from pulsepo.providers.decision_client import DecisionClient
from pulsepo.services.ingestion import IngestionService
from pulsepo.services.memory import MemoryService
from pulsepo.services.prioritization import PrioritizationService
from pulsepo.storage.repository import PulsePORepository


def test_what_if_strategy_meaningfully_changes_backlog_ranking(tmp_path: Path) -> None:
    repo = PulsePORepository(db_path=tmp_path / "prio.db")
    decision = DecisionClient()
    repo.ensure_seeded(decision)
    prio = PrioritizationService(repo, decision)

    ent_res = prio.prioritize(PrioritizeRequest(strategy="enterprise_retention", mode="offline"))
    plg_res = prio.prioritize(PrioritizeRequest(strategy="plg_growth", mode="offline"))
    debt_res = prio.prioritize(PrioritizeRequest(strategy="stability_debt", mode="offline"))

    ent_ranks = {f.id: f.rank for f in ent_res.features}
    plg_ranks = {f.id: f.rank for f in plg_res.features}
    debt_ranks = {f.id: f.rank for f in debt_res.features}

    # Under Enterprise Retention, SSO/RBAC (FEAT-01) must be #1
    assert ent_res.features[0].id == "FEAT-01"
    # Under PLG Growth, SMB quick-win onboarding (FEAT-09) & flexible billing (FEAT-06) climb markedly
    assert plg_ranks["FEAT-09"] < ent_ranks["FEAT-09"]
    assert plg_ranks["FEAT-06"] < ent_ranks["FEAT-06"]
    # Under Stability & Tech Debt, large board perf (FEAT-02) & webhook observability (FEAT-10) improve
    assert debt_ranks["FEAT-02"] <= 2
    assert debt_ranks["FEAT-10"] < ent_ranks["FEAT-10"]

    # Sprint capacity cap respected
    assert ent_res.recommended_sprint_points <= 24
    assert ent_res.invariant_report.passed is True
    assert plg_res.invariant_report.passed is True


def test_security_and_high_churn_guardrail_prevents_wont_classification(tmp_path: Path) -> None:
    repo = PulsePORepository(db_path=tmp_path / "guard.db")
    decision = DecisionClient()
    repo.ensure_seeded(decision)

    # Artificially lower FEAT-05 (security/compliance dashboards) scores so naive sorting puts it last
    feat5 = repo.get_feature("FEAT-05")
    assert feat5 is not None
    feat5.reach = 20
    feat5.impact = 0.5
    feat5.business_value = 2
    feat5.time_criticality = 2
    feat5.risk_reduction = 2
    feat5.effort = 10.0
    repo.upsert_feature(feat5)

    prio = PrioritizationService(repo, decision)
    res = prio.prioritize(PrioritizeRequest(strategy="plg_growth", mode="offline"))

    updated = next(f for f in res.features if f.id == "FEAT-05")
    assert updated.moscow != "Wont"
    assert updated.guardrail_applied is not None
    assert "PO-I08" in updated.guardrail_applied
    assert res.invariant_report.passed is True


def test_enterprise_vs_smb_product_conflicts_are_detected(tmp_path: Path) -> None:
    repo = PulsePORepository(db_path=tmp_path / "conf.db")
    decision = DecisionClient()
    repo.ensure_seeded(decision)
    ingestion = IngestionService(repo, decision)

    analysis = ingestion.analyze(mode="offline")
    conflict_themes = {c.theme for c in analysis.conflicts}
    assert {"sso_rbac", "custom_dashboards", "billing_seats"}.issubset(conflict_themes)
    assert analysis.quarantined_count == 4
    assert analysis.valid_count == 44


def test_memory_never_writes_silently_respects_scoping_and_tombstones(tmp_path: Path) -> None:
    repo = PulsePORepository(db_path=tmp_path / "mem.db")
    repo.ensure_seeded(DecisionClient())
    memory = MemoryService(repo)

    before_count = len(memory.get_effective_constraints())
    assert before_count == 4

    # Strategic prompt emits a pending proposal ONLY (PO-I09: zero silent write)
    proposal = memory.detect_and_propose(
        "Ce trimestre on priorise la rétention Enterprise et on gèle les refontes esthétiques."
    )
    assert proposal is not None
    assert proposal.status == "pending"
    assert proposal.scope == "enterprise"
    assert len(memory.get_effective_constraints()) == before_count  # Still 4!

    # Explicit confirmation promotes proposal to durable constraint
    decided, new_constraint, report = memory.decide_proposal(proposal.id, "accept")
    assert decided.status == "accepted"
    assert new_constraint is not None
    assert report.passed is True
    assert len(memory.get_effective_constraints()) == before_count + 1

    # Strict segment scoping: Enterprise-only rules do NOT leak into SMB view
    smb_rules = memory.get_effective_constraints(segment_filter="smb")
    smb_scopes = {c.scope for c in smb_rules}
    assert "enterprise" not in smb_scopes
    assert "smb" in smb_scopes and "global" in smb_scopes

    # Tombstone deletion removes rule permanently from active view
    assert memory.delete_constraint(new_constraint.id) is True
    active_ids = {c.id for c in memory.get_effective_constraints()}
    assert new_constraint.id not in active_ids
