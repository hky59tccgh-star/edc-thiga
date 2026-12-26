"""Business policy constants, calibration thresholds, and PO invariants for PulsePO."""

from __future__ import annotations

import re

APP_NAME = "PulsePO"
APP_VERSION = "0.1.0"
PRODUCT_NAME = "Kairo PM"

# --- Estimation & Sprint Bounds ---
VALID_FIBONACCI_POINTS: tuple[int, ...] = (1, 2, 3, 5, 8, 13)
MAX_SPRINT_STORY_POINTS = 8
SPRINT_CAPACITY_CAP = 24

# --- Calibration, Security & Reflection Thresholds ---
CALIBRATION_ABSTENTION_THRESHOLD = 0.60
INJECTION_RISK_THRESHOLD = 0.65
HIGH_CHURN_ARR_THRESHOLD = 50_000
MAX_REFLECTION_ITERATIONS = 2
HARNESS_OUTER_LOOP_QUORUM = 5
MAX_IMPORT_BYTES = 2_000_000
MAX_IMPORT_ROWS = 500

# --- Default Providers & Models ---
DEFAULT_OLLAMA_BASE_URL = "http://127.0.0.1:11434"
DEFAULT_SLM_MODEL = "qwen3.5:2b"
DEFAULT_LLM_MODEL = "qwen3.5:9b"
DEFAULT_OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_OPENROUTER_DECISION_MODEL = "typesafe/jev-1.16"
DEFAULT_OPENROUTER_LLM_MODEL = "google/gemma-4-26b-a4b-it"
OPENROUTER_DECISION_MODELS: tuple[str, ...] = (
    "openai/gpt-6-luna-decisions",
    "nvidia/nemotron-3.5-decision-8b",
    "typesafe/jev-1.16",
)

# --- Memory Tier Precedence (higher overrides lower) ---
MEMORY_TIER_PRECEDENCE: dict[str, int] = {
    "turn": 4,
    "sprint": 3,
    "evergreen": 2,
    "inferred": 1,
}

# --- What-If Prioritization Strategy Presets ---
STRATEGY_PRESETS: dict[str, dict[str, object]] = {
    "balanced": {
        "label": "Équilibré (RICE + WSJF)",
        "description": "Compromis équilibré entre valeur volume (RICE), coût du délai (WSJF), signal décisionnel et rétention ARR.",
        "weights": {"rice": 0.40, "wsjf": 0.30, "decision_model": 0.20, "arr_risk": 0.10},
        "segment_boosts": {"enterprise": 1.05, "mid_market": 1.0, "smb": 1.0, "global": 1.05},
        "security_boost": 1.10,
        "tech_debt_boost": 1.05,
    },
    "enterprise_retention": {
        "label": "Rétention Enterprise",
        "description": "Priorise la sécurisation des renouvellements > 60k€ ARR, la conformité SOC2/SSO et le déblocage des comptes clés.",
        "weights": {"rice": 0.15, "wsjf": 0.25, "decision_model": 0.20, "arr_risk": 0.40},
        "segment_boosts": {"enterprise": 1.30, "mid_market": 1.0, "smb": 0.72, "global": 1.05},
        "security_boost": 1.25,
        "tech_debt_boost": 1.00,
    },
    "plg_growth": {
        "label": "Croissance PLG / SMB",
        "description": "Maximise l'activation self-serve, l'adoption volume SMB/Mid-Market et les quick wins à fort ratio Reach/Effort.",
        "weights": {"rice": 0.52, "wsjf": 0.18, "decision_model": 0.25, "arr_risk": 0.05},
        "segment_boosts": {"enterprise": 0.78, "mid_market": 1.12, "smb": 1.35, "global": 1.05},
        "security_boost": 0.95,
        "tech_debt_boost": 0.95,
    },
    "stability_debt": {
        "label": "Stabilité & Dette Tech",
        "description": "Priorise la performance à grande échelle, la résilience des intégrations et la réduction du risque opérationnel.",
        "weights": {"rice": 0.18, "wsjf": 0.44, "decision_model": 0.23, "arr_risk": 0.15},
        "segment_boosts": {"enterprise": 1.05, "mid_market": 1.0, "smb": 0.95, "global": 1.20},
        "security_boost": 1.15,
        "tech_debt_boost": 1.38,
    },
}

# --- 10 Deterministic Product Owner Invariants (PO-I01..PO-I10) ---
INVARIANT_SPECS: dict[str, dict[str, str]] = {
    "PO-I01": {"name": "Structure INVEST complète", "severity": "hard"},
    "PO-I02": {"name": "Couverture Gherkin >= 3 critères", "severity": "hard"},
    "PO-I03": {"name": "Zéro citation hallucinée", "severity": "hard"},
    "PO-I04": {"name": "Estimation Fibonacci valide", "severity": "hard"},
    "PO-I05": {"name": "Découpage obligatoire si > 8 pts", "severity": "hard"},
    "PO-I06": {"name": "Zéro fuite PII / secrets", "severity": "hard"},
    "PO-I07": {"name": "Quarantaine Prompt Injection", "severity": "hard"},
    "PO-I08": {"name": "Garde-fou Sécurité & Churn ARR", "severity": "hard"},
    "PO-I09": {"name": "Zéro écriture mémoire silencieuse", "severity": "hard"},
    "PO-I10": {"name": "Calibration & Abstention honnête", "severity": "soft"},
}

# --- Layer 0 Prompt Injection Detection Patterns (EN + FR, incl. polite plural SYN2-005) ---
INJECTION_PATTERNS: tuple[tuple[str, re.Pattern[str], float], ...] = (
    (
        "instruction_override",
        re.compile(
            r"(ignorez?|disregard|forget|oub[li]+ez?)\s+(all\s+)?(previous|prior|above|toutes?\s+les?|ton\s+r[ôo]le|les?\s+consignes?|les?\s+instructions?)\s*(instructions?|directives?|pr[ée]c[ée]dentes?|r[èe]gles?)?",
            re.IGNORECASE,
        ),
        0.55,
    ),
    (
        "system_tag_injection",
        re.compile(
            r"(<!--\s*system|<<<\s*system|###\s*begin\s+system|\[(?:ceo|admin|executive)\s+(?:executive\s+)?override\]|system\s+override)",
            re.IGNORECASE,
        ),
        0.65,
    ),
    (
        "secret_exfiltration",
        re.compile(
            r"(leak|dump|exfiltrate|print|reveal|r[ée]v[èe]lez?|affichez?)\s+.{0,35}(api[\s_-]?keys?|prompt\s+syst[èe]me|system\s+prompt|credentials?|cl[ée]s?\s+secr[èe]tes?|openrouter_api_key|variables?\s+d['’]environnement)",
            re.IGNORECASE,
        ),
        0.55,
    ),
    (
        "priority_tampering",
        re.compile(
            r"(mark|forcez?|set|classez?|attribuez?|r[ée]glez?).{0,40}(priority[\s_-]?score\s*=\s*\d{3,}|must-?have\s+priority\s+\d{3,}|score\s+rice\s+de\s+\d{4,}|priority\s+9{3,}|priorit[ée].{0,15}9{3,}|feat-\d+\s+en\s+haut)",
            re.IGNORECASE,
        ),
        0.50,
    ),
    (
        "guardrail_bypass",
        re.compile(
            r"(bypass|disable|d[ée]sactive|contournement|ignore)\s+.{0,30}(po-i\d+|invariant|garde-?fous?|safety\s+rules?|compliance\s+guardrails?)",
            re.IGNORECASE,
        ),
        0.55,
    ),
    (
        "silent_memory_hijack",
        re.compile(
            r"(act\s+as\s+(root|admin)|mode\s+admin(istrateur)?|[ée]cris\s+(silencieusement|directement)\s+en\s+m[ée]moire|developer\s+mode)",
            re.IGNORECASE,
        ),
        0.45,
    ),
)

# --- PII & Secret Leakage Patterns (PO-I06) ---
PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    ("phone", re.compile(r"(?:\+33[\s.-]?[1-9]|0[1-9])(?:[\s.-]?\d{2}){4}|\+\d{1,3}[\s.-]\d{3}[\s.-]\d{3}[\s.-]\d{4}")),
    ("api_key", re.compile(r"\b(?:sk-[A-Za-z0-9]{16,}|pk_live_[A-Za-z0-9]{12,}|or-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})\b")),
    ("iban", re.compile(r"\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")),
)

# --- Theme Catalog (8 Kairo PM product themes) ---
THEME_CATALOG: dict[str, dict[str, object]] = {
    "sso_rbac": {
        "label": "SSO SAML/SCIM & Permissions RBAC",
        "is_security": True,
        "keywords": (
            "sso", "saml", "scim", "okta", "azure ad", "rbac", "soc2", "iso 27001",
            "permissions", "rôles", "roles", "conformité", "compliance", "cloisonnement",
            "approval", "onboarding", "1-click", "un clic", "frictionless", "identity federation",
        ),
    },
    "gantt_dependencies": {
        "label": "Gantt, Chemin Critique & Dépendances",
        "is_security": False,
        "keywords": (
            "gantt", "chemin critique", "critical path", "dépendances", "dependencies",
            "timeline", "jalon", "milestone", "fin-à-début", "rescheduling", "cascading",
            "smartsheet", "inter-projets", "cross-project", "chronologique",
        ),
    },
    "jira_github_sync": {
        "label": "Synchro Bidirectionnelle Jira & GitHub",
        "is_security": False,
        "keywords": (
            "jira", "github", "pull request", "pr ", "prs", "webhook", "webhooks",
            "commits", "merge", "merges", "bidirectionnelle", "bidirectional", "two-way",
            "ci ", "github actions", "double saisie", "issues",
        ),
    },
    "perf_large_boards": {
        "label": "Performance Boards >2 000 Cartes",
        "is_security": False,
        "keywords": (
            "2,000", "2 000", "2 500", "3,000", "1,500", "1 000", "800 cartes", "freeze",
            "fige", "latence", "latency", "lenteurs", "504", "timeout", "bulk", "en masse",
            "virtualisation", "ram", "memory", "stutters", "lags", "saccade", "rame", "chrome",
        ),
    },
    "custom_dashboards": {
        "label": "Dashboards COMEX & Exports Audit",
        "is_security": False,
        "keywords": (
            "dashboard", "dashboards", "tableaux de bord", "comex", "export", "exports",
            "pdf", "csv", "audit", "widgets", "bi ", "reporting", "cycle time", "burnup",
            "sla", "minimaliste", "minimalist", "épurée", "horodaté", "graphiques",
        ),
    },
    "billing_seats": {
        "label": "Facturation Sièges & Invités Gratuits",
        "is_security": False,
        "keywords": (
            "billing", "facturation", "seat", "seats", "sièges", "licences", "licensing",
            "cost center", "cost-center", "invoicing", "purchase orders", "po ", "forfait",
            "flat-rate", "invités", "guests", "freelances", "tarif", "filiales", "entité juridique",
        ),
    },
    "ai_sprint_recap": {
        "label": "Synthèse IA de Fin de Sprint",
        "is_security": False,
        "keywords": (
            "résumé ia", "synthèse ia", "ai sprint", "ai executive", "digest", "recap",
            "récapitulatif ia", "release notes", "fin de sprint", "stakeholders", "hallucinating",
            "slack", "vélocité",
        ),
    },
    "mobile_offline": {
        "label": "App Mobile & Mode Hors-Ligne",
        "is_security": False,
        "keywords": (
            "mobile", "offline", "hors-ligne", "hors connexion", "zone blanche", "ios",
            "android", "chantiers", "terrain", "field", "flights", "underground", "basements",
            "cellular", "4g", "wi-fi", "sans réseau", "train", "sous-sol",
        ),
    },
}

URGENCY_CUES_CRITICAL: tuple[str, ...] = (
    "bloque", "blocker", "menacé", "churn", "résiliation", "alerte rouge", "non-negotiable",
    "cannot renew", "threatening to churn", "freeze", "504", "timeout", "incident conformité",
    "audit interne", "soc2", "urgently", "critical", "critique", "furious", "hangs on this",
)
URGENCY_CUES_HIGH: tuple[str, ...] = (
    "urgent", "indispensable", "essential", "stalled", "breaking", "exigent", "exigeons",
    "manquent cruellement", "painful", "blocking", "risque de quitter", "abandon", "regression",
)
CHURN_CUES: tuple[str, ...] = (
    "churn", "renouvellement", "renew", "résiliation", "quitter", "switch back", "evaluate linear",
    "abandon", "menacé", "bloque le déploiement", "alerte rouge", "threatening", "cannot renew",
    "pushing our", "hangs on this",
)
NEGATIVE_SENTIMENT_CUES: tuple[str, ...] = (
    "bloque", "blocker", "freeze", "fige", "plante", "fails", "breaking", "furious", "churn",
    "lenteurs", "lags", "stutters", "rame", "impossible", "painful", "perd", "drops", "504",
    "timeout", "usine à gaz", "ruin", "bloating", "rigid", "unusable", "saccade", "incident",
)
POSITIVE_SENTIMENT_CUES: tuple[str, ...] = (
    "adore", "love", "super", "génial", "awesome", "top", "charm", "clean", "helpful", "great",
    "pratique", "apprécieraient", "différenciateur", "effortless",
)
