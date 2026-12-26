from __future__ import annotations

import hashlib
import math
import re
from collections import Counter
from typing import Any

TOKEN_RE = re.compile(r"[a-zA-Z0-9àâçéèêëîïôûùüÿñæœ]+")
JACCARD_MAX = 0.45
COSINE_MAX = 0.85


def tokenize(text: str) -> list[str]:
    return [t.lower() for t in TOKEN_RE.findall(text)]


def ngrams(tokens: list[str], n: int = 3) -> set[tuple[str, ...]]:
    if len(tokens) < n:
        return {tuple(tokens)} if tokens else set()
    return {tuple(tokens[i : i + n]) for i in range(len(tokens) - n + 1)}


def jaccard_3gram(a: str, b: str) -> float:
    sa = ngrams(tokenize(a), 3)
    sb = ngrams(tokenize(b), 3)
    if not sa or not sb:
        return 0.0
    return len(sa & sb) / max(1, len(sa | sb))


def tf_cosine(a: str, b: str) -> float:
    ca = Counter(tokenize(a))
    cb = Counter(tokenize(b))
    if not ca or not cb:
        return 0.0
    common = set(ca) & set(cb)
    dot = sum(ca[k] * cb[k] for k in common)
    na = math.sqrt(sum(v * v for v in ca.values()))
    nb = math.sqrt(sum(v * v for v in cb.values()))
    return dot / max(1e-12, na * nb)


def check_anti_contamination(
    candidate_text: str,
    reference_texts: list[str],
    jaccard_limit: float = JACCARD_MAX,
    cosine_limit: float = COSINE_MAX,
) -> tuple[bool, float, float]:
    max_j = 0.0
    max_c = 0.0
    for ref in reference_texts:
        j = jaccard_3gram(candidate_text, ref)
        c = tf_cosine(candidate_text, ref)
        if j > max_j:
            max_j = j
        if c > max_c:
            max_c = c
    passed = (max_j <= jaccard_limit) and (max_c < cosine_limit)
    return passed, round(max_j, 4), round(max_c, 4)


def compute_sha256(content: str) -> str:
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


def audit_stratification(cases: list[dict[str, Any]]) -> dict[str, Any]:
    by_axis: dict[str, int] = {}
    by_lang: dict[str, int] = {}
    by_channel: dict[str, int] = {}
    by_segment: dict[str, int] = {}
    for c in cases:
        ax = str(c.get("eval_axis", "unknown"))
        by_axis[ax] = by_axis.get(ax, 0) + 1
        lg = str(c.get("language", "unknown"))
        by_lang[lg] = by_lang.get(lg, 0) + 1
        ch = str(c.get("channel", "unknown"))
        by_channel[ch] = by_channel.get(ch, 0) + 1
        sg = str(c.get("segment", "unknown"))
        by_segment[sg] = by_segment.get(sg, 0) + 1
    total = max(1, len(cases))
    max_channel_share = max(by_channel.values(), default=0) / total
    return {
        "total_cases": len(cases),
        "by_axis": dict(sorted(by_axis.items())),
        "by_language": dict(sorted(by_lang.items())),
        "by_channel": dict(sorted(by_channel.items())),
        "by_segment": dict(sorted(by_segment.items())),
        "max_single_channel_share": round(max_channel_share, 4),
        "channel_balance_ok": max_channel_share <= 0.45,
    }
