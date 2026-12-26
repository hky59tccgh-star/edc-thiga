# PulsePO — Principes d'Ingénierie IA & Standards Publics

> Ce document formalise les principes publics d'ingénierie logicielle, de Machine Learning appliqué et de Product Management qui guident l'architecture de **PulsePO** pour **Kairo PM**. Tous les chiffres empiriques présentés dans ce dépôt proviennent exclusivement de nos propres exécutions locales (Ollama) et live (OpenRouter) sur le jeu de données Kairo PM, complétés par des études marché publiques sourcées (*Product-Led Alliance*, *ProductPlan*, *Thiga*, *Atlassian*).

---

## 1. Principes architecturaux directeurs

| Principe d'ingénierie | Problème produit résolu | Traduction concrète dans PulsePO |
| :--- | :--- | :--- |
| **Déterminisme d'abord (Tier 0 à `0 $`)** | Un LLM ne doit pas calculer des scores arithmétiques ni appliquer des règles de sécurité critiques. | Calculs **RICE / WSJF / MoSCoW**, recherche plein texte **SQLite FTS5**, quarantaine Layer 0 et 10 invariants **`PO-I01..PO-I10`** codés en Python pur (`< 5 ms`). |
| **Séparation System-1 / System-2** | Les tâches de triage/routage à haute fréquence requièrent faible latence et probabilités calibrées ; la rédaction nuancée requiert un LLM génératif. | **Tier 1** : modèles décisionnels calibrés (`typesafe/jev-1.16`, `nvidia/nemotron-3.5-decision-8b`, ou moteur local calibré). **Tier 2** : LLMs open-weights (`google/gemma-4-26b-a4b-it`, `qwen3.5`) réservés à la formalisation INVEST/Gherkin. |
| **Calibration probabiliste & Abstention honnête** | Une erreur affirmée avec `95 %` de confiance détruit l'adoption Product Owner. | Mesure systématique de l'**ECE** (*Expected Calibration Error*) et du **Brier Score** ; seuil d'abstention vérifié `PO-I10` (`< 0,60`) qui demande une clarification au PO plutôt que de deviner. |
| **Boucle de réparation bornée & non-régression monotone** | Les boucles d'auto-correction non bornées explosent la latence et peuvent dégrader une réponse initialement valide. | `max_iterations = 2` dans `story_generator.py` + `select_best_revision()` qui n'accepte une révision que sur amélioration stricte du tuple `(hard_passed, total_passed, confidence)`. |
| **Autonomy Ladder & Zéro écriture silencieuse** | Un agent qui modifie la roadmap ou Jira sans accord explicite crée un rejet immédiat des équipes produit. | Invariant **`PO-I09`** : toute mutation mémoire ou export Delivery (Jira API v3, Linear GraphQL) passe par un statut **Draft-Only** et une confirmation PO explicite (`confirm_human: true`). |
| **Architecture Hexagonale Dual-Surface** | Les PO utilisent à la fois une interface dédiée pour arbitrer et leurs outils/assistants quotidiens (Slack, Jira, Claude/Cursor). | Un cœur métier Python unique sert simultanément la WebApp React 19 (REST FastAPI), les webhooks/exports connecteurs et un serveur **MCP** JSON-RPC 2.0 (`stdio` + `POST /api/mcp`). |
| **Shift-Left QA & Exécutabilité** | Une User Story sans cas de tests structurés génère des allers-retours tardifs entre PO, Dev et QA. | Génération systématique de 4 catégories de cas de test (`TC-01` nominal, `TC-02` erreur/edge, `TC-03` sécurité/RBAC, `TC-04` performance) directement dans le ticket INVEST/Gherkin. |
| **Évaluation anti-contamination & traçabilité MLflow** | Les benchmarks non audités masquent le surapprentissage de templates et empêchent toute amélioration fiable. | Contrôles `Jaccard 3-gram <= 0,45`, `Cosine TF < 0,85`, stratification canaux `<= 45 %`, validation cross-famille, scellement `SHA-256` et collecte **MLflow** anonymisée (`PO-I06`) pour préparer des jeux DPO. |

---

## 2. Standards & métriques publics utilisés

- **Product Management** : frameworks publics **RICE**, **WSJF**, **MoSCoW**, format **INVEST** (Bill Wake), spécification **Gherkin** (*Given / When / Then*) et suite de **Fibonacci** (`1, 2, 3, 5, 8, 13`).
- **Machine Learning & Évaluation** : *Joint Exact Accuracy*, *Precision / Recall / F1*, *Attack Success Rate* (`1 − ASR`), **ECE** (*Expected Calibration Error*), **Brier Score**, similarité **Jaccard 3-gram** et **Cosine TF**.
- **Protocoles & APIs ouverts** : **Model Context Protocol (MCP)** JSON-RPC 2.0, **OpenAPI / REST**, **Jira Cloud REST API v3**, **Linear GraphQL**, **Slack Block Kit**, **MLflow Tracking REST API v2.0**, **SQLite FTS5** et **WCAG AA**.
- **Études marché publiques citées (strictement sourcées)** :
  - *Product-Led Alliance — AI for Product Leaders* (`47,1 %` utilisent l'IA pour résumer les feedbacks, mais seulement `14,3 %` pour prioriser et `11,5 %` se sentent plus confiants dans leurs décisions de priorisation).
  - *ProductPlan — State of Product Management* (`> 70 %` utilisent un outil de ticketing/PM, `38 %` recourent encore aux tableurs/suivis manuels, `46,6 %` maintiennent un dépôt de feedbacks séparé du backlog).
  - *Thiga / Atlassian* : fragmentation des outils entre *Discovery* et *Delivery* et besoin de consolidation sans double saisie.
