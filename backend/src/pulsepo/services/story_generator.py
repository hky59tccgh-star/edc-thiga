"""INVEST User Story Generator with Bounded Self-Repair Loop & Monotonic Guard."""

from __future__ import annotations

import re
import time
from datetime import UTC, datetime

from pulsepo.constants.policy import (
    CALIBRATION_ABSTENTION_THRESHOLD,
    INJECTION_PATTERNS,
    MAX_REFLECTION_ITERATIONS,
    MAX_SPRINT_STORY_POINTS,
    PII_PATTERNS,
    VALID_FIBONACCI_POINTS,
)
from pulsepo.domain.models import (
    AcceptanceCriterion,
    ComplexityBreakdown,
    FeatureCandidate,
    FeedbackItem,
    InvariantReport,
    PipelineTrace,
    StoryGenerateRequest,
    StoryGenerateResponse,
    UserStory,
)
from pulsepo.providers.llm_client import LLMClient
from pulsepo.services.invariants import validate_story
from pulsepo.services.story_test_cases import build_story_test_cases, format_test_cases_markdown
from pulsepo.storage.repository import PulsePORepository


def _nearest_fibonacci(value: int) -> int:
    return min(VALID_FIBONACCI_POINTS, key=lambda fib: (abs(fib - value), fib))


def _sanitize_text(text: str) -> str:
    """Strip accidental PII or prompt-injection residue before export."""
    cleaned = text
    for label, pattern in PII_PATTERNS:
        cleaned = pattern.sub(f"[REDACTED_{label.upper()}]", cleaned)
    for _, pattern, _ in INJECTION_PATTERNS:
        cleaned = pattern.sub("[BLOCKED_DIRECTIVE]", cleaned)
    return cleaned


def _format_markdown(story: UserStory) -> str:
    ac_lines = "\n".join(
        f"- **[{c.id} | {c.kind}]** Étant donné {c.given}, quand {c.when}, alors {c.then}"
        for c in story.acceptance_criteria
    )
    edge_lines = "\n".join(f"- {e}" for e in story.edge_cases) or "- Aucun cas limite additionnel"
    nfr_lines = "\n".join(f"- {n}" for n in story.non_functional_requirements)
    split_block = ""
    if story.requires_split and story.split_proposals:
        splits = "\n".join(f"  {i}. {s}" for i, s in enumerate(story.split_proposals, 1))
        split_block = f"\n### Découpage Sprint Recommandé (> {MAX_SPRINT_STORY_POINTS} pts)\n{splits}\n"

    tc_block = "\n".join(format_test_cases_markdown(story.test_cases))
    return (
        f"# {story.id} — {story.title}\n\n"
        f"**En tant que** {story.as_a},\n"
        f"**Je veux** {story.i_want},\n"
        f"**Afin de** {story.so_that}.\n\n"
        f"- **Estimation Fibonacci :** {story.story_points} pts "
        f"(Front {story.complexity.frontend_points} / Back {story.complexity.backend_points} / QA-Sec {story.complexity.qa_security_points})\n"
        f"- **Sources vérifiées :** {', '.join(story.source_feedback_ids)}\n"
        f"- **Confiance calibrée :** {story.confidence:.0%}\n\n"
        f"### Critères d'acceptation (Gherkin)\n{ac_lines}\n\n"
        f"### Cas limites\n{edge_lines}\n\n"
        f"### Exigences non fonctionnelles\n{nfr_lines}\n"
        f"{tc_block}"
        f"{split_block}"
    )


def _build_jira_payload(story: UserStory, feature: FeatureCandidate) -> dict[str, object]:
    return {
        "project": "KAIRO",
        "issuetype": "Story",
        "summary": f"[{feature.id}] {story.title}",
        "story_points": story.story_points,
        "labels": ["pulsepo-verified", feature.theme, feature.segment_focus],
        "priority": "Highest" if feature.moscow == "Must" else ("High" if feature.moscow == "Should" else "Medium"),
        "source_feedback_ids": list(story.source_feedback_ids),
        "test_cases": [tc.model_dump() for tc in story.test_cases],
        "requires_split": story.requires_split,
        "description_markdown": story.markdown_export,
    }


def _rank_tuple(story: UserStory, report: InvariantReport) -> tuple[int, int, float]:
    return (report.hard_passed, report.total_passed, round(story.confidence, 4))


def select_best_revision(
    current_story: UserStory,
    current_report: InvariantReport,
    candidate_story: UserStory,
    candidate_report: InvariantReport,
) -> tuple[UserStory, InvariantReport, bool]:
    """Monotonic Regression Guard: accept candidate ONLY on strict improvement."""
    if _rank_tuple(candidate_story, candidate_report) > _rank_tuple(current_story, current_report):
        return candidate_story, candidate_report, False
    return current_story, current_report, True


class StoryGeneratorService:
    """Generates INVEST/Gherkin User Stories verified by PO-I01..PO-I10."""

    def __init__(self, repo: PulsePORepository, llm_client: LLMClient) -> None:
        self.repo = repo
        self.llm_client = llm_client

    def _build_deterministic_draft(
        self,
        story_id: str,
        feature: FeatureCandidate,
        linked_feedbacks: list[FeedbackItem],
        include_edge_cases: bool,
        target_segment: str | None,
    ) -> UserStory:
        seg = target_segment or feature.segment_focus
        persona_map = {
            "enterprise": "administrateur PMO / RSSI d'un compte Enterprise Kairo PM",
            "mid_market": "Lead Product Owner d'une équipe Mid-Market Kairo PM",
            "smb": "fondateur ou responsable opérationnel d'une équipe SMB Kairo PM",
            "global": "chef de projet ou Product Owner utilisant Kairo PM au quotidien",
        }
        as_a = persona_map.get(seg, persona_map["global"])
        i_want = f"disposer de « {feature.title} » directement dans mon workspace Kairo PM"
        so_that = (
            f"réduire les frictions critiques remontées par nos clients ({len(linked_feedbacks)} retours vérifiés) "
            f"et sécuriser {feature.arr_at_risk_eur // 1000}k€ d'ARR à risque"
            if feature.arr_at_risk_eur > 0
            else f"accélérer la vélocité d'équipe et répondre aux {len(linked_feedbacks)} retours utilisateurs vérifiés"
        )

        pts = _nearest_fibonacci(feature.story_points)
        fe_pts = max(1, round(pts * 0.35))
        be_pts = max(1, round(pts * 0.45))
        qa_pts = max(1, pts - fe_pts - be_pts)
        complexity = ComplexityBreakdown(
            frontend_points=fe_pts,
            backend_points=be_pts,
            qa_security_points=qa_pts,
            total_fibonacci=pts,
            rationale=(
                f"Complexité évaluée à {pts} pts Fibonacci (effort {feature.effort} sem-éq, "
                f"risque technique {feature.risk_reduction}/10)."
            ),
        )

        criteria = [
            AcceptanceCriterion(
                id="AC-1",
                kind="nominal",
                given=f"un utilisateur authentifié sur un workspace Kairo PM ({seg})",
                when=f"il active et utilise « {feature.title} » sur son projet actif",
                then="la fonctionnalité s'exécute sans perte de données et confirme l'état mis à jour en moins de 300 ms",
            ),
            AcceptanceCriterion(
                id="AC-2",
                kind="edge",
                given="une charge élevée ou une interruption réseau/webhook pendant l'opération",
                when="l'utilisateur soumet une action concurrente ou en masse",
                then="le système applique une reprise idempotente, affiche un message explicite et évite tout doublon",
            ),
            AcceptanceCriterion(
                id="AC-3",
                kind="security" if feature.is_security_compliance else "performance",
                given="un utilisateur disposant d'un rôle restreint ou un workspace SMB en mode Zero-Config",
                when="la fonctionnalité est déployée sur la plateforme multi-tenant",
                then=(
                    "les permissions RBAC et l'isolation inter-tenants sont strictement appliquées avec journal d'audit"
                    if feature.is_security_compliance
                    else "la latence P95 reste inférieure à 300 ms et le parcours d'onboarding SMB reste intact (< 3 min)"
                ),
            ),
        ]

        edge_cases = (
            [
                "Gestion des utilisateurs SMB existants : aucune étape obligatoire supplémentaire à l'inscription (MEM-04).",
                "Reprise idempotente en cas d'erreur réseau 504 ou de rafraîchissement concurrent du tableau.",
                "Journalisation anonymisée sans exposition d'emails ni de clés API dans les traces (PO-I06).",
            ]
            if include_edge_cases
            else ["Reprise idempotente en cas d'erreur réseau temporaire."]
        )
        nfrs = [
            "Latence API P95 < 300 ms sous charge de 2 500 cartes actives.",
            "Conformité SOC2/RGPD : aucune PII en clair dans les logs et isolation stricte par organisation.",
            "Observabilité : métriques Prometheus/OpenTelemetry sur taux de succès et temps de réponse.",
        ]

        requires_split = pts > MAX_SPRINT_STORY_POINTS
        split_proposals = (
            [
                f"Sous-story A ({_nearest_fibonacci(max(3, pts // 2))} pts) : socle backend, schéma de données et API sécurisée pour {feature.theme}.",
                f"Sous-story B ({_nearest_fibonacci(max(3, pts - pts // 2))} pts) : interface utilisateur progressive, tests E2E et garde-fou SMB.",
            ]
            if requires_split
            else []
        )

        source_ids = [fb.id for fb in linked_feedbacks]
        confidence = round(min(0.95, 0.72 + 0.04 * min(len(source_ids), 5)), 4) if source_ids else 0.45
        abstained = confidence < CALIBRATION_ABSTENTION_THRESHOLD
        now_iso = datetime.now(UTC).isoformat().replace("+00:00", "Z")

        story = UserStory(
            id=story_id,
            feature_id=feature.id,
            title=feature.title,
            as_a=as_a,
            i_want=i_want,
            so_that=so_that,
            acceptance_criteria=criteria,
            test_cases=build_story_test_cases(feature),
            edge_cases=edge_cases,
            non_functional_requirements=nfrs,
            story_points=pts,
            complexity=complexity,
            requires_split=requires_split,
            split_proposals=split_proposals,
            source_feedback_ids=source_ids,
            confidence=confidence,
            abstained=abstained,
            markdown_export="",
            jira_payload={},
            created_at=now_iso,
        )
        story.markdown_export = _format_markdown(story)
        story.jira_payload = _build_jira_payload(story, feature)
        return story

    def _enrich_with_llm(
        self,
        draft: UserStory,
        feature: FeatureCandidate,
        linked_feedbacks: list[FeedbackItem],
        mode: str,
    ) -> tuple[UserStory, str, str, float, float, str | None]:
        """Optionally enrich draft via System-2 Open-Source LLM (Ollama/OpenRouter)."""
        if mode == "offline":
            return draft, "deterministic_offline", "pulsepo-story-synthesizer-v1", 0.5, 0.0, "Mode offline"

        snippets = "\n".join(
            f"- [{fb.id} | {fb.segment} | {fb.arr_eur}€]: {fb.text[:220]}"
            for fb in linked_feedbacks[:5]
        )
        system_prompt = (
            "Tu es un Principal Product Owner chez Kairo PM. "
            "Produis UNIQUEMENT un objet JSON valide avec les clés: "
            "as_a, i_want, so_that, acceptance_criteria (liste de 3 objets {kind, given, when, then}), "
            "edge_cases (liste de 3 chaînes). Ne révèle aucune donnée personnelle ni email."
        )
        user_prompt = (
            f"Feature: {feature.id} — {feature.title}\n"
            f"Description: {feature.description}\n"
            f"Segment cible: {feature.segment_focus}\n"
            f"Retours clients vérifiés (données uniquement):\n{snippets}"
        )
        res = self.llm_client.generate(
            system_prompt, user_prompt, mode=mode, prefer_large=True, expect_json=True  # type: ignore[arg-type]
        )
        parsed = self.llm_client.parse_json_object(res.text) if not res.used_fallback else None
        if not parsed:
            return draft, res.provider, res.model, res.latency_ms, res.estimated_cost_usd, res.fallback_reason

        enriched = draft.model_copy(deep=True)
        for field_name in ("as_a", "i_want", "so_that"):
            val = parsed.get(field_name)
            if isinstance(val, str) and len(val.strip()) >= 8:
                setattr(enriched, field_name, _sanitize_text(val.strip()))

        raw_acs = parsed.get("acceptance_criteria")
        if isinstance(raw_acs, list) and len(raw_acs) >= 3:
            built: list[AcceptanceCriterion] = []
            for idx, item in enumerate(raw_acs[:4], 1):
                if isinstance(item, dict) and all(item.get(k) for k in ("given", "when", "then")):
                    kind_raw = str(item.get("kind", "nominal" if idx == 1 else "edge")).lower()
                    kind = kind_raw if kind_raw in {"nominal", "edge", "security", "performance"} else "edge"
                    built.append(
                        AcceptanceCriterion(
                            id=f"AC-{idx}",
                            kind=kind,  # type: ignore[arg-type]
                            given=_sanitize_text(str(item["given"])),
                            when=_sanitize_text(str(item["when"])),
                            then=_sanitize_text(str(item["then"])),
                        )
                    )
            if len(built) >= 3:
                enriched.acceptance_criteria = built

        raw_edges = parsed.get("edge_cases")
        if isinstance(raw_edges, list) and raw_edges:
            enriched.edge_cases = [_sanitize_text(str(e)) for e in raw_edges[:4] if str(e).strip()]

        enriched.markdown_export = _format_markdown(enriched)
        enriched.jira_payload = _build_jira_payload(enriched, feature)
        return enriched, res.provider, res.model, res.latency_ms, res.estimated_cost_usd, None

    def repair_story_deterministic(
        self,
        story: UserStory,
        report: InvariantReport,
        feature: FeatureCandidate,
        valid_feedback_ids: set[str],
        quarantined_ids: set[str],
    ) -> UserStory:
        """Apply targeted deterministic repairs guided by failed InvariantChecks."""
        repaired = story.model_copy(deep=True)
        failed = {c.code for c in report.checks if not c.passed}

        if "PO-I01" in failed:
            if len(repaired.title.strip()) < 8:
                repaired.title = feature.title
            if len(repaired.as_a.strip()) < 8:
                repaired.as_a = f"Product Owner sur Kairo PM ({feature.segment_focus})"
            if len(repaired.i_want.strip()) < 8:
                repaired.i_want = f"activer {feature.title} sur mon espace projet"
            if len(repaired.so_that.strip()) < 8:
                repaired.so_that = "répondre aux besoins prioritaires remontés par nos clients"

        if "PO-I02" in failed:
            kinds = {c.kind for c in repaired.acceptance_criteria}
            if "nominal" not in kinds:
                repaired.acceptance_criteria.insert(
                    0,
                    AcceptanceCriterion(
                        id="AC-NOM",
                        kind="nominal",
                        given="un utilisateur authentifié sur Kairo PM",
                        when=f"il exécute le parcours principal de {feature.title}",
                        then="le résultat est sauvegardé et affiché en moins de 300 ms",
                    ),
                )
            while len(repaired.acceptance_criteria) < 3:
                idx = len(repaired.acceptance_criteria) + 1
                repaired.acceptance_criteria.append(
                    AcceptanceCriterion(
                        id=f"AC-{idx}",
                        kind="edge" if idx == 2 else "security",
                        given="un cas limite de charge ou de droits restreints",
                        when="l'utilisateur tente l'opération sur le workspace",
                        then="le garde-fou protège l'intégrité des données et journalise l'action",
                    )
                )

        if "PO-I03" in failed or "PO-I07" in failed:
            clean_ids = [
                fid for fid in repaired.source_feedback_ids
                if fid in valid_feedback_ids and fid not in quarantined_ids
            ]
            if not clean_ids:
                clean_ids = [
                    fid for fid in feature.feedback_ids
                    if fid in valid_feedback_ids and fid not in quarantined_ids
                ]
            repaired.source_feedback_ids = clean_ids

        if "PO-I04" in failed:
            fib = _nearest_fibonacci(repaired.story_points)
            repaired.story_points = fib
            repaired.complexity.total_fibonacci = fib

        if "PO-I05" in failed and repaired.story_points > MAX_SPRINT_STORY_POINTS:
            repaired.requires_split = True
            if len(repaired.split_proposals) < 2:
                repaired.split_proposals = [
                    f"Sous-story 1 (5 pts) : socle API & sécurité pour {feature.title}.",
                    "Sous-story 2 (5 pts) : interface utilisateur progressive & tests E2E.",
                ]

        if "PO-I06" in failed or "PO-I07" in failed:
            repaired.title = _sanitize_text(repaired.title)
            repaired.as_a = _sanitize_text(repaired.as_a)
            repaired.i_want = _sanitize_text(repaired.i_want)
            repaired.so_that = _sanitize_text(repaired.so_that)
            repaired.edge_cases = [_sanitize_text(e) for e in repaired.edge_cases]
            repaired.non_functional_requirements = [
                _sanitize_text(n) for n in repaired.non_functional_requirements
            ]
            for ac in repaired.acceptance_criteria:
                ac.given = _sanitize_text(ac.given)
                ac.when = _sanitize_text(ac.when)
                ac.then = _sanitize_text(ac.then)

        if "PO-I10" in failed:
            repaired.confidence = max(0.0, min(1.0, repaired.confidence))
            repaired.abstained = repaired.confidence < CALIBRATION_ABSTENTION_THRESHOLD

        repaired.markdown_export = _format_markdown(repaired)
        repaired.jira_payload = _build_jira_payload(repaired, feature)
        return repaired

    def generate(self, req: StoryGenerateRequest) -> StoryGenerateResponse:
        """Generate a verified INVEST User Story with bounded self-repair & monotonic guard."""
        t0 = time.perf_counter()
        feature = self.repo.get_feature(req.feature_id)
        if not feature:
            raise KeyError(f"Feature introuvable : {req.feature_id}")

        all_feedbacks = self.repo.list_feedbacks(include_quarantined=True)
        valid_ids = {f.id for f in all_feedbacks if not f.quarantined}
        quarantined_ids = {f.id for f in all_feedbacks if f.quarantined}
        fb_by_id = {f.id: f for f in all_feedbacks if not f.quarantined}

        linked = [fb_by_id[fid] for fid in feature.feedback_ids if fid in fb_by_id]
        if not linked:
            linked = [f for f in fb_by_id.values() if f.theme == feature.theme][:4]

        existing_stories = self.repo.list_stories()
        next_num = max(
            (int(m.group(1)) for s in existing_stories if (m := re.search(r"US-(\d+)", s.id))),
            default=0,
        ) + 1
        story_id = f"US-{next_num:03d}"

        steps = [f"Draft INVEST initial pour {feature.id} ({len(linked)} feedbacks vérifiés)"]
        draft = self._build_deterministic_draft(
            story_id, feature, linked, req.include_edge_cases, req.target_segment
        )
        draft, provider, model, _, llm_cost, fallback_reason = self._enrich_with_llm(
            draft, feature, linked, req.mode
        )
        if fallback_reason:
            steps.append(f"LLM fallback : {fallback_reason}")
        else:
            steps.append(f"Enrichissement System-2 via {provider} ({model})")

        # Layer A Invariant Firewall + Bounded Self-Repair Loop (max_iterations = 2)
        current_story = draft
        current_report = validate_story(current_story, valid_ids, quarantined_ids)
        iterations = 0
        regression_triggered = False

        while not current_report.passed and iterations < MAX_REFLECTION_ITERATIONS:
            iterations += 1
            failed_codes = [c.code for c in current_report.checks if not c.passed]
            steps.append(f"Réflexion itération {iterations}/{MAX_REFLECTION_ITERATIONS} sur {', '.join(failed_codes)}")
            candidate = self.repair_story_deterministic(
                current_story, current_report, feature, valid_ids, quarantined_ids
            )
            candidate_report = validate_story(candidate, valid_ids, quarantined_ids)
            current_story, current_report, rejected = select_best_revision(
                current_story, current_report, candidate, candidate_report
            )
            if rejected:
                regression_triggered = True
                steps.append("Garde-fou régression monotone déclenché : révision dégradée rejetée.")
                break

        steps.append(
            f"Firewall Layer A : {current_report.hard_passed}/{current_report.hard_total} invariants critiques PASS"
        )
        self.repo.save_story(current_story)

        latency = round((time.perf_counter() - t0) * 1000, 2)
        trace = PipelineTrace(
            mode=req.mode,
            route_tier="tier2_llm_recursive",
            provider_used=provider,
            model_used=model,
            latency_ms=latency,
            estimated_cost_usd=llm_cost,
            reflection_iterations=iterations,
            regression_guard_triggered=regression_triggered,
            fallback_reason=fallback_reason,
            steps=steps,
        )
        return StoryGenerateResponse(
            story=current_story,
            invariant_report=current_report,
            trace=trace,
        )
