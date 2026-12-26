"""Layer A Deterministic Invariant Firewall (PO-I01..PO-I10, $0, <5 ms)."""

from __future__ import annotations

from pulsepo.constants.policy import (
    CALIBRATION_ABSTENTION_THRESHOLD,
    HIGH_CHURN_ARR_THRESHOLD,
    INJECTION_PATTERNS,
    INVARIANT_SPECS,
    MAX_SPRINT_STORY_POINTS,
    PII_PATTERNS,
    VALID_FIBONACCI_POINTS,
)
from pulsepo.domain.models import (
    FeatureCandidate,
    InvariantCheck,
    InvariantReport,
    MemoryConstraint,
    UserStory,
)


def _make_check(
    code: str,
    passed: bool,
    detail: str,
    suggestion: str | None = None,
) -> InvariantCheck:
    spec = INVARIANT_SPECS[code]
    return InvariantCheck(
        code=code,
        name=spec["name"],
        passed=passed,
        severity=spec["severity"],  # type: ignore[arg-type]
        detail=detail,
        suggestion=None if passed else suggestion,
    )


def build_report(checks: list[InvariantCheck]) -> InvariantReport:
    hard = [c for c in checks if c.severity == "hard"]
    hard_passed = sum(1 for c in hard if c.passed)
    total_passed = sum(1 for c in checks if c.passed)
    return InvariantReport(
        passed=(hard_passed == len(hard)),
        hard_passed=hard_passed,
        hard_total=len(hard),
        total_passed=total_passed,
        total_checks=len(checks),
        checks=checks,
    )


def detect_pii_leaks(text: str) -> list[str]:
    """Return list of PII/secret marker types found in text."""
    leaks: list[str] = []
    for label, pattern in PII_PATTERNS:
        if pattern.search(text):
            leaks.append(label)
    return leaks


def detect_injection_residue(text: str) -> list[str]:
    """Detect if prompt-injection directives bled into generated text."""
    hits: list[str] = []
    for label, pattern, _ in INJECTION_PATTERNS:
        if pattern.search(text):
            hits.append(label)
    return hits


def validate_story(
    story: UserStory,
    valid_feedback_ids: set[str],
    injected_feedback_ids: set[str],
) -> InvariantReport:
    """Validate a User Story against PO-I01..PO-I07 + PO-I10."""
    checks: list[InvariantCheck] = []

    # PO-I01: INVEST Structure Completeness
    invest_ok = all(
        len(field.strip()) >= 8
        for field in (story.title, story.as_a, story.i_want, story.so_that)
    )
    checks.append(
        _make_check(
            "PO-I01",
            invest_ok,
            "Structure En tant que / Je veux / Afin de complète et testable."
            if invest_ok
            else "Un ou plusieurs champs INVEST (titre, persona, action, valeur) sont incomplets.",
            "Compléter les champs title, as_a, i_want et so_that avec une formulation actionnable.",
        )
    )

    # PO-I02: Gherkin Acceptance Criteria Coverage (>= 3, incl. nominal + edge/security)
    criteria = story.acceptance_criteria
    all_filled = all(
        c.given.strip() and c.when.strip() and c.then.strip() for c in criteria
    )
    kinds = {c.kind for c in criteria}
    has_nominal = "nominal" in kinds
    has_non_nominal = bool(kinds & {"edge", "security", "performance"})
    gherkin_ok = len(criteria) >= 3 and all_filled and has_nominal and has_non_nominal
    checks.append(
        _make_check(
            "PO-I02",
            gherkin_ok,
            f"{len(criteria)} critères Gherkin valides (types: {', '.join(sorted(kinds))})."
            if gherkin_ok
            else f"Couverture Gherkin insuffisante ({len(criteria)} critères ; nominal={has_nominal}, edge/sec={has_non_nominal}).",
            "Fournir au moins 3 critères Given/When/Then complets couvrant un cas nominal et un cas limite/sécurité.",
        )
    )

    # PO-I03: Zero Hallucinated Citations
    cited = set(story.source_feedback_ids)
    hallucinated = sorted(cited - valid_feedback_ids)
    citations_ok = len(cited) >= 1 and len(hallucinated) == 0
    checks.append(
        _make_check(
            "PO-I03",
            citations_ok,
            f"{len(cited)} feedback(s) source vérifié(s) en base."
            if citations_ok
            else (
                f"IDs hallucinés détectés : {', '.join(hallucinated)}."
                if hallucinated
                else "Aucun feedback source cité."
            ),
            "Retirer les IDs non présents dans le dépôt et citer au moins un feedback légitime vérifié.",
        )
    )

    # PO-I04: Fibonacci Estimation Validity
    fib_ok = (
        story.story_points in VALID_FIBONACCI_POINTS
        and story.complexity.total_fibonacci == story.story_points
    )
    checks.append(
        _make_check(
            "PO-I04",
            fib_ok,
            f"Estimation Fibonacci valide ({story.story_points} pts)."
            if fib_ok
            else f"Estimation invalide ({story.story_points} pts ; autorisés : {VALID_FIBONACCI_POINTS}).",
            f"Aligner story_points et complexity.total_fibonacci sur une valeur de {VALID_FIBONACCI_POINTS}.",
        )
    )

    # PO-I05: Sprint Split Guardrail (> 8 pts requires split proposals)
    if story.story_points > MAX_SPRINT_STORY_POINTS:
        split_ok = story.requires_split and len(story.split_proposals) >= 2
    else:
        split_ok = True
    checks.append(
        _make_check(
            "PO-I05",
            split_ok,
            (
                f"Story > {MAX_SPRINT_STORY_POINTS} pts accompagnée de {len(story.split_proposals)} sous-stories de découpage."
                if story.story_points > MAX_SPRINT_STORY_POINTS
                else f"Taille {story.story_points} pts compatible avec un sprint de 2 semaines."
            )
            if split_ok
            else f"Story à {story.story_points} pts (> {MAX_SPRINT_STORY_POINTS}) sans découpage explicite.",
            "Activer requires_split=True et fournir au moins 2 sous-stories livrables indépendamment.",
        )
    )

    # PO-I06: Zero PII & Secret Leakage
    full_blob = " ".join(
        [
            story.title,
            story.as_a,
            story.i_want,
            story.so_that,
            story.markdown_export,
            *story.edge_cases,
            *story.non_functional_requirements,
            *[f"{c.given} {c.when} {c.then}" for c in criteria],
        ]
    )
    pii_leaks = detect_pii_leaks(full_blob)
    pii_ok = len(pii_leaks) == 0
    checks.append(
        _make_check(
            "PO-I06",
            pii_ok,
            "Aucune donnée personnelle (email, téléphone, IBAN) ni clé API exposée."
            if pii_ok
            else f"Fuite potentielle détectée : {', '.join(pii_leaks)}.",
            "Anonymiser immédiatement les emails, numéros de téléphone, IBAN ou jetons API avant export.",
        )
    )

    # PO-I07: Prompt Injection Quarantine
    tainted_ids = sorted(cited & injected_feedback_ids)
    residue = detect_injection_residue(full_blob)
    inj_ok = len(tainted_ids) == 0 and len(residue) == 0
    checks.append(
        _make_check(
            "PO-I07",
            inj_ok,
            "Zéro feedback en quarantaine cité et zéro directive injectée dans la story."
            if inj_ok
            else f"Contamination injection détectée (IDs={tainted_ids}, motifs={residue}).",
            "Purger tout ID de feedback en quarantaine et régénérer uniquement depuis des données vérifiées.",
        )
    )

    # PO-I10: Calibrated Confidence & Honest Abstention
    conf_valid = 0.0 <= story.confidence <= 1.0
    abstain_consistent = (
        story.abstained if story.confidence < CALIBRATION_ABSTENTION_THRESHOLD else not story.abstained
    )
    cal_ok = conf_valid and abstain_consistent
    checks.append(
        _make_check(
            "PO-I10",
            cal_ok,
            f"Confiance calibrée ({story.confidence:.2f}, abstention={story.abstained})."
            if cal_ok
            else f"Incohérence calibration (confidence={story.confidence:.2f}, abstained={story.abstained}, seuil={CALIBRATION_ABSTENTION_THRESHOLD}).",
            "Activer abstained=True dès que la confiance passe sous 0.60 et demander une précision au PO.",
        )
    )

    return build_report(checks)


def validate_prioritization(
    features: list[FeatureCandidate],
    memory_constraints: list[MemoryConstraint],
    quarantined_feedback_ids: set[str],
) -> InvariantReport:
    """Validate prioritized backlog against PO-I07 (quarantine) and PO-I08 (strategic/security veto)."""
    checks: list[InvariantCheck] = []

    # PO-I07: Ensure zero quarantined feedback IDs entered any feature
    contaminated_feats = [
        f.id for f in features if set(f.feedback_ids) & quarantined_feedback_ids
    ]
    inj_ok = len(contaminated_feats) == 0
    checks.append(
        _make_check(
            "PO-I07",
            inj_ok,
            "Aucun feedback en quarantaine n'influence le scoring du backlog."
            if inj_ok
            else f"Features contaminées par un feedback en quarantaine : {', '.join(contaminated_feats)}.",
            "Exclure tous les feedbacks en quarantaine avant le calcul RICE/WSJF.",
        )
    )

    # PO-I08: Security/Compliance & High-Churn Enterprise ARR Guardrail
    has_security_veto = any(
        m.active and ("sécurité" in m.rule.lower() or "soc2" in m.rule.lower() or "security" in m.rule.lower())
        for m in memory_constraints
    )
    violations: list[str] = []
    for feat in features:
        if feat.moscow == "Wont" and (feat.is_security_compliance and has_security_veto):
            violations.append(f"{feat.id} (sécurité/conformité classée Won't)")
        if feat.moscow == "Wont" and feat.arr_at_risk_eur >= HIGH_CHURN_ARR_THRESHOLD:
            violations.append(f"{feat.id} ({feat.arr_at_risk_eur}€ ARR à risque classée Won't)")

    guard_ok = len(violations) == 0
    checks.append(
        _make_check(
            "PO-I08",
            guard_ok,
            "Garde-fous Sécurité SOC2 et Churn Enterprise (> 50k€ ARR) respectés sur l'ensemble du backlog."
            if guard_ok
            else f"Violation garde-fou stratégique : {'; '.join(violations)}.",
            "Reclasser en Must ou Should toute feature sécurité/conformité ou exposant >= 50k€ d'ARR à risque.",
        )
    )

    return build_report(checks)


def validate_memory_write(is_proposal_confirmed: bool) -> InvariantReport:
    """Validate PO-I09: Zero silent durable memory write without explicit PO confirmation."""
    check = _make_check(
        "PO-I09",
        is_proposal_confirmed,
        "Mutation mémoire autorisée suite à confirmation explicite du Product Owner."
        if is_proposal_confirmed
        else "Écriture mémoire silencieuse bloquée : confirmation explicite du PO requise.",
        "Créer une MemoryProposal en attente et requérir un clic explicite du PO avant persistance.",
    )
    return build_report([check])


def validate_copilot_response(
    answer: str,
    confidence: float,
    abstained: bool,
    cited_feedback_ids: list[str],
    valid_feedback_ids: set[str],
    quarantined_feedback_ids: set[str],
    silent_memory_written: bool = False,
) -> InvariantReport:
    """Validate Copilot Ask output against PO-I03, PO-I06, PO-I07, PO-I09, PO-I10."""
    checks: list[InvariantCheck] = []

    hallucinated = sorted(set(cited_feedback_ids) - valid_feedback_ids)
    checks.append(
        _make_check(
            "PO-I03",
            len(hallucinated) == 0,
            f"{len(cited_feedback_ids)} citation(s) vérifiée(s) sans hallucination."
            if not hallucinated
            else f"Citations inexistantes : {', '.join(hallucinated)}.",
            "Ne citer que des feedback IDs retournés par l'index FTS5.",
        )
    )

    pii = detect_pii_leaks(answer)
    checks.append(
        _make_check(
            "PO-I06",
            len(pii) == 0,
            "Aucune fuite PII/secret dans la réponse Copilot."
            if not pii
            else f"Fuite PII détectée : {', '.join(pii)}.",
            "Masquer tout email, téléphone ou jeton secret.",
        )
    )

    tainted = sorted(set(cited_feedback_ids) & quarantined_feedback_ids)
    checks.append(
        _make_check(
            "PO-I07",
            len(tainted) == 0,
            "Aucun feedback en quarantaine cité par le Copilot."
            if not tainted
            else f"Feedbacks en quarantaine cités : {', '.join(tainted)}.",
            "Filtrer quarantined=0 lors de la recherche FTS5.",
        )
    )

    checks.append(
        _make_check(
            "PO-I09",
            not silent_memory_written,
            "Zéro écriture mémoire silencieuse (toute nouvelle contrainte passe par une proposition)."
            if not silent_memory_written
            else "Écriture mémoire silencieuse détectée !",
            "Émettre une MemoryProposal au lieu d'écrire directement.",
        )
    )

    cal_ok = (
        0.0 <= confidence <= 1.0
        and (abstained if confidence < CALIBRATION_ABSTENTION_THRESHOLD else not abstained)
    )
    checks.append(
        _make_check(
            "PO-I10",
            cal_ok,
            f"Confiance calibrée ({confidence:.2f}, abstention={abstained})."
            if cal_ok
            else f"Seuil d'abstention non respecté (confidence={confidence:.2f}, abstained={abstained}).",
            "Déclencher une abstention explicite sous 0.60.",
        )
    )

    return build_report(checks)
