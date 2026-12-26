# PulsePO — Règles d'ingénierie et contrat d'agents

Ce dépôt implémente **PulsePO**, un agent IA au service d'un Product Owner (cas pratique Thiga Product Builder), conçu selon une architecture volontairement sobre, locale-first, testable et démontrable en 30 minutes.

## Principes directeurs

1. **Architecture simplifiée mais rigoureuse** :
   - `backend/` : Python 3.11+, FastAPI, Pydantic v2, SQLite + FTS5 (aucune dépendance Databricks/Lakebase/GraphQL superflue).
   - `client/` : React 19, TypeScript, Vite, Tailwind CSS 4 (UI sans friction pour Product Owner).
   - `evals/` : générateur de données synthétiques stratifiées (anti-contamination Jaccard) + harnais de benchmark empirique.
   - `docs/` : démarche FDE Playbook, architecture, principes d'ingénierie, ADRs, résultats de benchmark et conducteur de soutenance.
   - `.agents/skills/` (avec liens `.claude/skills/`) : skills ciblés pour le cycle FDE, les invariants métier et l'évaluation.

2. **Séparation System-1 / System-2 & Déterminisme d'abord** :
   - **Layer 0 (Sécurité & Anti-Injection)** : tout feedback client est traité comme donnée non fiable, jamais comme instruction.
   - **Tier 0 (Déterministe, 0 \$)** : calculs RICE/WSJF/MoSCoW, recherche FTS5, garde-fous invariants `PO-I01..PO-I10`.
   - **Tier 1 (Modèle Décisionnel System-1 + SLM local)** : classification calibrée (`choice` / `noul` / `score`), score de confiance et ECE, abstention honnête sous le seuil de confiance.
   - **Tier 2 (LLM Open-Source + Réflexion Bornée)** : synthèse nuancée et génération de User Stories INVEST/Gherkin avec boucle de réparation bornée (`max_iterations = 2`) et **garde-fou de régression monotone**.

3. **Zéro écriture silencieuse (Autonomy Ladder FDE)** :
   - L'agent analyse, regroupe, score et propose ; il ne modifie jamais silencieusement une contrainte stratégique durable ni un statut backlog validé sans confirmation explicite du Product Owner.

4. **Hygiène de code** :
   - **Limite 500 lignes** : aucun fichier source (`.py`, `.ts`, `.tsx`, `.css`) ne dépasse 500 lignes. Vérifié par `python3 scripts/check_repo.py`.
   - **Constantes centralisées** : tous les poids, seuils de calibration et bornes métier vivent dans `backend/src/pulsepo/constants/`.
   - **Zéro secret côté client** : aucune clé API dans `client/` ni via `VITE_*`. Les clés éventuelles (`OPENROUTER_API_KEY`, `OLLAMA_BASE_URL`) restent strictement côté backend.
   - **Tests métier et fonctionnels uniquement** : chaque test prouve un comportement métier observable (invariant `PO-I01..PO-I10`, blocage prompt injection, calcul RICE/MoSCoW/WSJF, résolution de conflit mémoire, non-régression monotone, parcours API complet). Aucun test superflu de constantes ou de mocks circulaires.
   - **React 19 propre** : privilégier les états dérivés, gestionnaires d'événements explicites et effets strictement réservés à la synchronisation externe avec nettoyage.

## Commandes de vérification

```bash
make check          # Garde-fous repo (<=500 lignes, secrets, skills-doctor)
make lint           # Ruff (backend) + ESLint (frontend)
make test-backend   # Tests métier & fonctionnels pytest
make test-frontend  # ESLint + Typecheck + Vitest + build production client
make coverage       # Couverture backend par couche + couverture frontend Vitest
make benchmark      # Génération synthétique + benchmark comparatif
```

## Skills du dépôt

Consulter `.agents/skills/` avant toute évolution majeure :
- `fde-product-discovery` — Appliquer les 5 phases du FDE Playbook
- `decision-model-eval` — Évaluer et calibrer (ECE/Brier) modèles décisionnels vs LLMs
- `po-invariants-guard` — Vérifier les 10 invariants `PO-I01..PO-I10`
- `synthetic-eval-factory` — Générer des datasets synthétiques anti-contamination
- `react-ui-quality` — Garantir une UX Product Owner sans friction
- `jury-demo-rehearsal` — Préparer et vérifier la démo Thiga 30 min
- `skills-doctor` — Auditer la santé et la parité des skills (`.agents` ↔ `.claude`)
- `repo-security-audit` — Auditer vulnérabilités, OWASP LLM, secrets, CORS et bornes DoS
- `code-quality-refactor` — Guide partagé de qualité de code, lint, tests et refactoring
