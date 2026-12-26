"""4-Tier Product Memory Views with segment scoping, tombstones & zero silent writes."""

from __future__ import annotations

import re
from datetime import UTC, datetime

from pulsepo.constants.policy import MEMORY_TIER_PRECEDENCE
from pulsepo.domain.models import (
    InvariantReport,
    MemoryConstraint,
    MemoryCreateRequest,
    MemoryProposal,
    MemoryScope,
    MemoryTier,
)
from pulsepo.services.invariants import validate_memory_write
from pulsepo.storage.repository import PulsePORepository

_CONSTRAINT_TRIGGER_RE = re.compile(
    r"(ce\s+trimestre|priorise[rz]?|objectif|okr|garde\s+en\s+m[ée]moire|r[èe]gle\s+produit|"
    r"contrainte|capacit[ée]\s+sprint|ne\s+jamais|interdit\s+de|dor[ée]navant|"
    r"from\s+now\s+on|this\s+quarter|always\s+prioritize|never\s+ship|memory\s+rule)",
    re.IGNORECASE,
)


class MemoryService:
    """Manages 4-tier Product Memory Views (turn > sprint > evergreen > inferred)."""

    def __init__(self, repo: PulsePORepository) -> None:
        self.repo = repo

    def get_effective_constraints(
        self,
        segment_filter: MemoryScope | None = None,
    ) -> list[MemoryConstraint]:
        """Return active constraints ordered by 4-tier precedence with strict segment scoping."""
        active = self.repo.list_memory_constraints(active_only=True)
        scoped: list[MemoryConstraint] = []
        for mem in active:
            if segment_filter in (None, "global") or mem.scope in ("global", segment_filter):
                scoped.append(mem)

        scoped.sort(
            key=lambda m: (MEMORY_TIER_PRECEDENCE.get(m.tier, 0), m.created_at),
            reverse=True,
        )
        return scoped

    def detect_and_propose(self, prompt: str) -> MemoryProposal | None:
        """Detect a strategic directive in a PO prompt and emit a pending proposal (PO-I09).

        NEVER writes directly to durable memory_constraints!
        """
        if not _CONSTRAINT_TRIGGER_RE.search(prompt):
            return None

        lower = prompt.lower()
        scope: MemoryScope = "global"
        if "enterprise" in lower or "grands comptes" in lower or "comex" in lower:
            scope = "enterprise"
        elif "smb" in lower or "pme" in lower or "plg" in lower or "tpe" in lower:
            scope = "smb"
        elif "mid-market" in lower or "mid_market" in lower or "eti" in lower:
            scope = "mid_market"

        tier: MemoryTier = "sprint" if ("sprint" in lower or "semaine" in lower) else "evergreen"
        if "ce trimestre" in lower or "this quarter" in lower or "okr" in lower:
            tier = "evergreen"

        existing = self.repo.list_memory_proposals(pending_only=False)
        next_num = max(
            (int(m.group(1)) for p in existing if (m := re.search(r"PROP-(\d+)", p.id))),
            default=0,
        ) + 1
        prop_id = f"PROP-{next_num:03d}"

        title = self._extract_title(prompt, scope)
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        proposal = MemoryProposal(
            id=prop_id,
            tier=tier,
            scope=scope,
            title=title,
            rule=prompt.strip(),
            rationale=(
                f"Directive stratégique détectée (niveau {tier}, périmètre {scope}). "
                "Conformément à PO-I09, aucune écriture silencieuse n'a été effectuée : "
                "confirmez en 1 clic pour activer cette règle en Mémoire Produit."
            ),
            source_prompt=prompt.strip(),
            status="pending",
            created_at=now_iso,
        )
        self.repo.save_memory_proposal(proposal)
        return proposal

    @staticmethod
    def _extract_title(prompt: str, scope: MemoryScope) -> str:
        lower = prompt.lower()
        if "rétention" in lower or "retention" in lower:
            return f"Priorité Rétention ({scope.capitalize()})"
        if "capacité" in lower or "capacity" in lower or "sprint" in lower:
            return "Ajustement Capacité Sprint"
        if "onboarding" in lower or "simplicité" in lower:
            return f"Garde-fou Expérience ({scope.upper()})"
        if "sécurité" in lower or "security" in lower or "soc2" in lower:
            return "Exigence Sécurité / Conformité"
        snippet = prompt.strip().rstrip(".!?")
        return snippet[:62] + ("…" if len(snippet) > 62 else "")

    def decide_proposal(
        self,
        proposal_id: str,
        decision: str,
    ) -> tuple[MemoryProposal, MemoryConstraint | None, InvariantReport]:
        """Explicit PO decision (accept/reject) on a pending MemoryProposal (PO-I09)."""
        proposal = self.repo.get_memory_proposal(proposal_id)
        if not proposal:
            raise KeyError(f"Proposition mémoire introuvable : {proposal_id}")

        if decision == "reject":
            proposal.status = "rejected"
            self.repo.save_memory_proposal(proposal)
            return proposal, None, validate_memory_write(True)

        # Explicitly confirmed by Product Owner -> promote to durable MemoryConstraint
        proposal.status = "accepted"
        self.repo.save_memory_proposal(proposal)

        existing = self.repo.list_memory_constraints(active_only=False)
        next_num = max(
            (int(m.group(1)) for c in existing if (m := re.search(r"MEM-(\d+)", c.id))),
            default=0,
        ) + 1
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        constraint = MemoryConstraint(
            id=f"MEM-{next_num:02d}",
            tier=proposal.tier,
            scope=proposal.scope,
            title=proposal.title,
            rule=proposal.rule,
            source=f"PO Confirmation ({proposal.id})",
            confirmed=True,
            active=True,
            created_at=now_iso,
        )
        self.repo.upsert_memory_constraint(constraint)
        return proposal, constraint, validate_memory_write(True)

    def create_manual(self, req: MemoryCreateRequest) -> tuple[MemoryConstraint, InvariantReport]:
        """Explicit manual creation by the Product Owner via UI/API."""
        existing = self.repo.list_memory_constraints(active_only=False)
        next_num = max(
            (int(m.group(1)) for c in existing if (m := re.search(r"MEM-(\d+)", c.id))),
            default=0,
        ) + 1
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")
        constraint = MemoryConstraint(
            id=f"MEM-{next_num:02d}",
            tier=req.tier,
            scope=req.scope,
            title=req.title.strip(),
            rule=req.rule.strip(),
            source=req.source,
            confirmed=True,
            active=True,
            created_at=now_iso,
        )
        self.repo.upsert_memory_constraint(constraint)
        return constraint, validate_memory_write(True)

    def delete_constraint(self, constraint_id: str) -> bool:
        """Tombstone an active constraint so it never leaks back into context."""
        return self.repo.tombstone_memory_constraint(constraint_id)
