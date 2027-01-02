"""PulsePO v2 policy constants: Interrupt Budget, MoSCoW 60% cap & AI hypothesis labels."""

from __future__ import annotations

# --- Proactive Worker & Interrupt Budget ---
INTERRUPT_MAX_CRITICAL_PER_DAY = 1
INTERRUPT_COOLDOWN_HOURS = 72
INTERRUPT_DIGEST_CADENCE = "daily_morning"
V2_DECISIONS_STATE_KEY = "v2_decisions_state"
MAX_DECISION_PROPOSALS = 4

# --- MoSCoW DSDM Capacity Guardrail ---
MOSCOW_MUST_CAP_PCT = 60
CHURN_PROPOSAL_ARR_THRESHOLD = 100_000
DEDUP_MIN_CLUSTER_SIZE = 3

# --- Avocat du Diable & Scoring Transparency ---
REACH_UNIT_LABEL = "utilisateurs / trimestre"
EFFORT_AI_HYPOTHESIS_LABEL = "Hypothèse IA · À valider par Dev"
DEFAULT_EFFORT_SENSITIVITY_DELTA = 2.0
EFFORT_SCAN_DELTAS: tuple[float, ...] = (0.5, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0)

# --- Definition of Ready (DoR) ---
DOR_MIN_GHERKIN_CRITERIA = 3
