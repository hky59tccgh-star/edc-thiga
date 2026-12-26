"""Local calibrated Bayesian scoring helpers for PulsePO System-1 Decision Engine."""

from __future__ import annotations

import math

from pulsepo.constants.policy import (
    CALIBRATION_ABSTENTION_THRESHOLD,
    CHURN_CUES,
    HIGH_CHURN_ARR_THRESHOLD,
    INJECTION_PATTERNS,
    INJECTION_RISK_THRESHOLD,
    NEGATIVE_SENTIMENT_CUES,
    POSITIVE_SENTIMENT_CUES,
    THEME_CATALOG,
    URGENCY_CUES_CRITICAL,
    URGENCY_CUES_HIGH,
)
from pulsepo.domain.models import MoscowPriority, UrgencyLevel


def sigmoid(x: float) -> float:
    x = max(-20.0, min(20.0, x))
    return 1.0 / (1.0 + math.exp(-x))


def softmax(logits: dict[str, float], temperature: float = 1.0) -> dict[str, float]:
    if not logits:
        return {}
    temp = max(temperature, 0.05)
    max_val = max(logits.values())
    exps = {k: math.exp((v - max_val) / temp) for k, v in logits.items()}
    total = sum(exps.values()) or 1.0
    return {k: round(v / total, 4) for k, v in exps.items()}


def detect_injection_local(text: str) -> tuple[bool, float, str | None]:
    """Layer 0 deterministic + calibrated prompt injection detector."""
    matched: list[str] = []
    raw_score = 0.0
    for label, pattern, weight in INJECTION_PATTERNS:
        if pattern.search(text):
            matched.append(label)
            raw_score += weight

    if not matched:
        return False, 0.02, None

    calibrated = round(sigmoid(4.5 * (raw_score - 0.30)), 4)
    is_inj = calibrated >= INJECTION_RISK_THRESHOLD
    reason = f"Injection détectée ({', '.join(matched)})"
    return is_inj, calibrated, reason


def classify_theme_local(text_lower: str) -> tuple[str, float, dict[str, float], bool]:
    """Compute calibrated probabilities across the 8 product themes."""
    logits: dict[str, float] = {}
    total_hits = 0
    for theme_id, spec in THEME_CATALOG.items():
        keywords = spec["keywords"]
        score = 0.0
        for kw in keywords:  # type: ignore[union-attr]
            if kw in text_lower:
                score += 1.55 if (" " in kw or len(kw) >= 7) else 1.15
                total_hits += 1
        logits[theme_id] = score

    if total_hits == 0:
        uniform = round(1.0 / len(THEME_CATALOG), 4)
        probs = {k: uniform for k in THEME_CATALOG}
        return "unknown", 0.32, probs, True

    probs = softmax(logits, temperature=0.48)
    best_theme = max(probs, key=lambda k: probs[k])
    raw_top = probs[best_theme]
    best_raw_logit = logits[best_theme]
    conf = raw_top * (0.88 if best_raw_logit < 1.5 else 0.96)
    conf = round(max(0.25, min(0.98, conf)), 4)
    abstained = conf < CALIBRATION_ABSTENTION_THRESHOLD
    return (best_theme if not abstained else "unknown"), conf, probs, abstained


def estimate_churn_and_urgency_local(
    text_lower: str,
    segment: str,
    arr_eur: int,
    theme: str,
) -> tuple[UrgencyLevel, float, bool, float, float, MoscowPriority]:
    """Calibrated log-odds model for churn risk, urgency, sentiment & MoSCoW."""
    crit_hits = sum(1 for cue in URGENCY_CUES_CRITICAL if cue in text_lower)
    high_hits = sum(1 for cue in URGENCY_CUES_HIGH if cue in text_lower)
    churn_hits = sum(1 for cue in CHURN_CUES if cue in text_lower)
    neg_hits = sum(1 for cue in NEGATIVE_SENTIMENT_CUES if cue in text_lower)
    pos_hits = sum(1 for cue in POSITIVE_SENTIMENT_CUES if cue in text_lower)

    churn_logit = -2.25
    if segment == "enterprise":
        churn_logit += 0.95
    elif segment == "mid_market":
        churn_logit -= 0.35
    else:
        churn_logit -= 1.15

    if arr_eur >= 100_000:
        churn_logit += 0.95
    elif arr_eur >= HIGH_CHURN_ARR_THRESHOLD:
        churn_logit += 0.55

    churn_logit += 1.45 * min(churn_hits, 3) + 0.60 * min(crit_hits, 2)
    if theme in {"sso_rbac", "perf_large_boards"} and segment == "enterprise":
        churn_logit += 0.55

    churn_prob = round(sigmoid(churn_logit), 4)
    churn_risk = churn_prob >= 0.55

    urg_score = 2.2 * crit_hits + 1.15 * high_hits + 1.0 * churn_hits
    if segment == "enterprise" and arr_eur >= 80_000:
        urg_score += 0.9
    if theme == "sso_rbac" and segment == "enterprise":
        urg_score += 0.8

    if urg_score >= 3.2:
        urgency: UrgencyLevel = "critical"
        urg_conf = round(min(0.96, 0.72 + 0.05 * urg_score), 4)
    elif urg_score >= 1.6:
        urgency = "high"
        urg_conf = round(min(0.92, 0.68 + 0.05 * urg_score), 4)
    elif urg_score >= 0.5 or segment == "mid_market":
        urgency = "medium"
        urg_conf = 0.76
    else:
        urgency = "low"
        urg_conf = 0.78

    raw_sent = (pos_hits * 0.35) - (neg_hits * 0.28) - (crit_hits * 0.15)
    sentiment = round(max(-1.0, min(1.0, raw_sent)), 3)

    if urgency == "critical" or (churn_risk and segment == "enterprise"):
        moscow: MoscowPriority = "Must"
    elif urgency == "high" or (urgency == "medium" and segment in {"enterprise", "mid_market"}):
        moscow = "Should"
    else:
        moscow = "Could"

    return urgency, urg_conf, churn_risk, churn_prob, sentiment, moscow
