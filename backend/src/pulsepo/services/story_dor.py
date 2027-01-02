"""Definition of Ready (DoR) enrichment & MVP split proposals for User Stories."""

from __future__ import annotations

from typing import Any

from pulsepo.constants.policy import MAX_SPRINT_STORY_POINTS
from pulsepo.constants.v2_policy import DOR_MIN_GHERKIN_CRITERIA
from pulsepo.domain.models import FeatureCandidate, UserStory

_THEME_TECH_QUESTIONS: dict[str, list[str]] = {
    "sso_rbac": [
        "Quel fournisseur d'identité (Okta, Azure AD, Google Workspace) doit être certifié en priorité pour le Lot 1 SAML 2.0 ?",
        "Comment gérer la révocation de session en cours (< 5 min) lors d'un déprovisionnement SCIM ?",
        "Quels rôles RBAC minimaux (Admin Org, Chef de Projet, Lecteur) doivent être figés avant migration des comptes existants ?",
    ],
    "perf_large_boards": [
        "Quel volume cible (2 500 ou 5 000 cartes) sert de référence pour le budget latence p95 < 300 ms ?",
        "Les filtres combinés et actions en masse doivent-ils être paginés côté API ou exécutés via file asynchrone ?",
        "Quelle stratégie d'invalidation du cache client garantit la cohérence lors d'éditions concurrentes ?",
    ],
    "gantt_dependencies": [
        "Faut-il supporter uniquement les liens Fin-à-Début (FS) en MVP ou inclure Début-à-Début (SS) dès le premier sprint ?",
        "Comment éviter les boucles de dépendances circulaires inter-projets lors de la replanification automatique ?",
        "Le recalcul du chemin critique doit-il être persisté côté serveur ou calculé à la volée côté client ?",
    ],
    "jira_github_sync": [
        "Quelle est la source de vérité en cas de conflit simultané de statut entre Jira et Kairo PM ?",
        "Quelle politique de retry et de dead-letter queue appliquer lorsque le webhook GitHub dépasse le rate limit ?",
        "Comment mapper les champs personnalisés de sprint sans casser les workspaces existants ?",
    ],
    "custom_dashboards": [
        "Les exports PDF/CSV auditables doivent-ils être générés de façon synchrone ou via job asynchrone horodaté ?",
        "Quelle durée de rétention et de signature d'intégrité est exigée pour la piste d'audit COMEX ?",
        "Quel plafond de widgets par dashboard évite la dégradation des requêtes SQLite/SQL ?",
    ],
    "billing_seats": [
        "Comment distinguer techniquement un invité lecture seule gratuit d'un membre actif lors de la synchro facturation ?",
        "L'architecture multi-entités nécessite-t-elle un découpage par organisation parente/filiale en base ?",
        "Quels événements Stripe/facturation doivent déclencher un recalcul prorata immédiat ?",
    ],
    "ai_sprint_recap": [
        "Quelles sources exactes (tickets terminés, PR mergées, blocages) alimentent le contexte du digest sans hallucination ?",
        "Comment stocker la validation humaine PO obligatoire avant diffusion vers Slack/Email ?",
        "Quel budget temps/tokens maximal est autorisé par génération de digest hebdomadaire ?",
    ],
    "mobile_offline": [
        "Quelle politique de résolution de conflit (last-write-wins vs fusion champ par champ) appliquer au retour réseau ?",
        "Quelle taille maximale de cache local chiffré est acceptable sur iOS/Android pour les pièces jointes ?",
        "Comment garantir l'idempotence de la file de synchronisation pour éviter tout commentaire en doublon ?",
    ],
}

_THEME_DESIGN_QUESTIONS: dict[str, list[str]] = {
    "sso_rbac": [
        "Comment masquer entièrement les écrans RBAC avancés pour les workspaces SMB afin de préserver l'onboarding < 3 min ?",
        "Quel message d'erreur guidera un utilisateur dont le compte SSO a été suspendu par son IT ?",
        "Faut-il un aperçu des permissions effectives par rôle avant d'appliquer un changement global ?",
    ],
    "perf_large_boards": [
        "Quel retour visuel (squelette ou barre de progression) afficher pendant une action en masse sur > 200 cartes ?",
        "Comment conserver la position de scroll et la sélection active lors de la virtualisation des colonnes ?",
    ],
    "gantt_dependencies": [
        "Comment rendre lisibles les alertes de conflit de dates sans surcharger la frise chronologique ?",
        "Quelle interaction (glisser-déposer vs tiroir latéral) privilégier pour éditer un lien de dépendance ?",
    ],
    "jira_github_sync": [
        "Comment signaler clairement une désynchronisation webhook sans générer de bruit pour les PM ?",
        "Où afficher le lien vers la PR GitHub / ticket Jira sur la carte Kairo sans alourdir la vue Kanban ?",
    ],
    "custom_dashboards": [
        "Comment activer l'onglet Analytics & Audit à la demande sur Enterprise tout en le gardant caché sur SMB ?",
        "Quels 3 KPIs COMEX doivent apparaître dans le modèle par défaut au premier chargement ?",
    ],
    "billing_seats": [
        "Comment clarifier la limite d'invités gratuits dans le flux d'invitation d'équipe ?",
        "Quel récapitulatif de coût afficher avant confirmation d'un ajout de siège payant ?",
    ],
    "ai_sprint_recap": [
        "Comment différencier visuellement le brouillon IA des champs édités par le PO avant envoi ?",
        "Les références de tickets cités doivent-elles ouvrir un aperçu latéral au clic ?",
    ],
    "mobile_offline": [
        "Quel indicateur persistant informe l'utilisateur qu'il travaille hors connexion et combien d'actions attendent la synchro ?",
        "Comment présenter une résolution de conflit sur petit écran mobile sans perte de saisie ?",
    ],
}


def _build_mvp_split(feature: FeatureCandidate, total_points: int) -> dict[str, Any] | None:
    """Return a structured 2-slice MVP split proposal whenever story exceeds sprint limit (> 8 pts)."""
    if total_points <= MAX_SPRINT_STORY_POINTS:
        return None
    if total_points >= 13:
        mvp_pts = 5
        followup_pts = total_points - mvp_pts
    else:
        mvp_pts = min(5, total_points - 3)
        followup_pts = total_points - mvp_pts

    return {
        "required": True,
        "total_points": total_points,
        "proposed_slices": [
            {
                "title": f"Lot 1 — MVP cœur de valeur ({feature.id})",
                "points": mvp_pts,
                "scope": (
                    f"Parcours nominal vérifié, garde-fous essentiels et instrumentation pour « {feature.title} » "
                    "(livrable en 1 sprint)."
                ),
            },
            {
                "title": f"Lot 2 — Extension & cas avancés ({feature.id})",
                "points": followup_pts,
                "scope": (
                    "Cas limites multi-équipes, personnalisation avancée et automatisations complémentaires "
                    "après validation terrain du Lot 1."
                ),
            },
        ],
    }


def build_story_dor(
    feature: FeatureCandidate,
    story: UserStory | None = None,
) -> dict[str, Any]:
    """Compute Definition of Ready (DoR) readiness score, open Tech/Design questions & MVP split."""
    points = story.story_points if story is not None else feature.story_points
    evidence_count = len(story.source_feedback_ids) if story is not None else len(feature.feedback_ids)
    ac_count = len(story.acceptance_criteria) if story is not None else 0
    confidence = story.confidence if story is not None else feature.confidence

    score = 20  # Base grounded opportunity
    if story is not None:
        score += 20
    if ac_count >= DOR_MIN_GHERKIN_CRITERIA:
        score += 18
    if evidence_count >= 2:
        score += 14
    if points <= MAX_SPRINT_STORY_POINTS:
        score += 16
    if confidence >= 0.75:
        score += 7
    # Never 100% until Tech Lead / Designer resolve open questions & validate effort
    ready_score_pct = max(35, min(95, score))

    tech_questions = list(
        _THEME_TECH_QUESTIONS.get(
            feature.theme,
            [
                f"Quelles dépendances backend/API doivent être figées avant de démarrer « {feature.title} » ?",
                "Quelle couverture de tests (unitaires, API, sécurité) est exigée pour passer en Done ?",
                "L'estimation d'effort IA est-elle confirmée par l'équipe technique en chiffrage sprint ?",
            ],
        )
    )
    design_questions = list(
        _THEME_DESIGN_QUESTIONS.get(
            feature.theme,
            [
                f"Quels états vides et messages d'erreur encadrent le parcours « {feature.title} » ?",
                "L'expérience reste-t-elle sans friction pour les équipes SMB comme pour les comptes Enterprise ?",
            ],
        )
    )

    return {
        "feature_id": feature.id,
        "story_id": story.id if story is not None else None,
        "ready_score_pct": ready_score_pct,
        "open_questions_tech": tech_questions,
        "open_questions_design": design_questions,
        "mvp_split": _build_mvp_split(feature, points),
    }
