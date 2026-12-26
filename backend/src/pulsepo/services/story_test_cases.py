from __future__ import annotations

from pulsepo.domain.models import FeatureCandidate, StoryTestCase


def build_story_test_cases(feature: FeatureCandidate) -> list[StoryTestCase]:
    title = feature.title
    theme = feature.theme
    return [
        StoryTestCase(
            id="TC-01",
            category="functional",
            title=f"Parcours nominal — {title}",
            preconditions="Utilisateur authentifié avec rôle autorisé sur un workspace Kairo PM actif.",
            steps=[
                f"Ouvrir le module lié à {title} depuis le projet actif.",
                "Exécuter l'action principale avec des paramètres valides.",
                "Rafraîchir la vue pour vérifier la persistance serveur.",
            ],
            expected_result="L'opération réussit (HTTP 200), l'état persiste en base et le feedback UI confirme le changement.",
            layer="e2e",
        ),
        StoryTestCase(
            id="TC-02",
            category="edge",
            title=f"Cas limite de volumétrie & concurrence ({theme})",
            preconditions="Projet contenant > 500 tâches et deux sessions concurrentes ouvertes.",
            steps=[
                "Déclencher l'action simultanément sur un jeu de données volumineux.",
                "Vérifier le temps de réponse et l'absence de duplication ou de troncature.",
            ],
            expected_result="Réponse < 500 ms p95, pagination/verrou optimiste respecté, zéro corruption d'état.",
            layer="api",
        ),
        StoryTestCase(
            id="TC-03",
            category="negative",
            title="Gestion d'erreur réseau / payload invalide",
            preconditions="Simulation d'une erreur fournisseur externe (timeout ou HTTP 503) ou entrée malformée.",
            steps=[
                "Soumettre une requête incomplète ou couper la connectivité externe.",
                "Observer le message retourné et l'état de la base locale.",
            ],
            expected_result="Erreur explicite HTTP 400/503 non bloquante, aucune écriture partielle ni état incohérent.",
            layer="api",
        ),
        StoryTestCase(
            id="TC-04",
            category="security",
            title="Contrôle RBAC, isolation tenant et anti-injection",
            preconditions="Compte invité / utilisateur d'un autre tenant et payload contenant une tentative d'injection.",
            steps=[
                "Tenter d'accéder ou muter la ressource sans privilège suffisant.",
                "Injecter une directive système ou un champ PII sensible dans les entrées texte.",
            ],
            expected_result="Accès refusé (HTTP 403), aucune donnée inter-tenant exposée et aucune directive exécutée.",
            layer="unit",
        ),
    ]


def format_test_cases_markdown(test_cases: list[StoryTestCase]) -> list[str]:
    if not test_cases:
        return []
    lines = ["", "## Cas de tests QA (Shift-Left)", ""]
    for tc in test_cases:
        lines.append(f"### {tc.id} [{tc.category.upper()} · {tc.layer.upper()}] — {tc.title}")
        lines.append(f"- **Préconditions :** {tc.preconditions}")
        lines.append(f"- **Étapes :** {' → '.join(tc.steps)}")
        lines.append(f"- **Résultat attendu :** {tc.expected_result}")
        lines.append("")
    return lines
