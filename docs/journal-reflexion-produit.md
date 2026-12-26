# PulsePO — Journal Structuré des Étapes de Réflexion & Challenges

> Ce document trace de façon transparente et chronologique **l'ensemble du cheminement produit, UX et technique** mené du brief Thiga (`edc-product-builder.pdf`) jusqu'à l'agent fonctionnel **PulsePO**. Il répond directement au critère **Démarche (20 %)** du barème Thiga : hypothèses posées, alternatives challengées, impasses écartées, preuves empiriques et contrôle des assistants IA.

---

## Vue d'ensemble du parcours de réflexion

```mermaid
flowchart TD
    E1["Étape 1 · Cadrage FDE & Périmètre<br/>Interne Kairo PM -> Horizon 2 SaaS"] --> E2["Étape 2 · Architecture Locale-First<br/>Garder la rigueur, éviter l'over-engineering"]
    E2 --> E3["Étape 3 · Challenge Modèles IA<br/>System-1 Décisionnel + LLM Open-Source vs Tout-LLM"]
    E3 --> E4["Étape 4 · Challenge Surfaces & Extensibilité<br/>WebApp/API vs MCP seul -> Dual-Surface Hexagonale"]
    E4 --> E5["Étape 5 · Challenge Qualité Delivery<br/>Shift-Left QA : Cas de tests intégrés aux US"]
    E5 --> E6["Étape 6 · Challenge UX & Adoption PO<br/>In-Flow First · Matrice Monday vs Kanban"]
    E6 --> E7["Étape 7 · De l'Agent au Self-Improving Harness<br/>Inner/Outer Loop · Archive Pareto · Zéro Reward Hacking"]
    E7 --> E8["Étape 8 · Preuves Empiriques & Contrôle IA<br/>Données synthétiques · Benchmarks Live · 23 tests · Guards"]
```

---

## Étape 1 — Cadrage du problème (FDE Playbook Phase 1) & Périmètre Interne / Externe

- **Question posée :** Pour qui construit-on exactement cet agent ? S'agit-il d'un outil interne pour le PO de la startup ou d'un produit SaaS vendu aux clients externes ?
- **Analyse du brief (`edc-product-builder.pdf`) :** Le contexte est explicitement celui d'un **outil interne** pour le Product Owner d'une startup SaaS de gestion de projet (**Kairo PM**), submergé par des feedbacks multicanaux et une repriorisation permanente.
- **Décision structurante :**
  - **Horizon 1 (MVP démontré)** : poste de décision interne du PO Kairo PM couvrant les 3 blocs obligatoires (*Comprendre*, *Arbitrer*, *Formaliser*).
  - **Horizon 2 (Trajectoire *Dogfooding* → SaaS)** : réutilisation du même moteur isolé par tenant comme module IA vendu dans Kairo PM (*FDE Phase 5*).
- **Traces détaillées :** [demarche-fde-playbook.md](./demarche-fde-playbook.md) · [ADR-007](./adr/ADR-007-ux-adoption-vues-decisionnelles-et-perimetre-saas.md)

---

## Étape 2 — Architecture sobre et proportionnée (zéro sur-ingénierie)

- **Question posée :** Comment obtenir la rigueur d'un système agentique de production (sécurité, calibration, auditabilité, mémoire) tout en restant proportionné à un cas démontrable en 30 minutes ?
- **Ce que nous avons délibérément écarté (impasses / sur-ingénierie) :**
  - Data warehouse cloud, Postgres managé distribué, migrations complexes, passerelle GraphQL fédérée.
- **Ce que nous avons retenu et adapté au métier Product Owner :**
  1. **Routage adaptatif 3-Tiers** (résoudre le plus possible en Tier 0 déterministe et Tier 1 calibré avant d'escalader),
  2. **Séparation System-1 calibré / System-2 génératif** (validée par nos benchmarks live OpenRouter : Jev 1.16 / Nemotron / Luna vs Gemma 4 / Qwen3),
  3. **Pare-feu d'invariants déterministes à 0 \$** (`PO-I01..PO-I10`),
  4. **Boucle de réparation bornée (`max_iterations = 2`) + garde-fou de régression monotone**,
  5. **Mémoire hiérarchique 4-Tiers + détection de conflits inter-segments** avec **zéro écriture silencieuse**.
- **Traces détaillées :** [architecture.md](./architecture.md) · [engineering-principles.md](./engineering-principles.md) · [ADR-001](./adr/ADR-001-local-first-hexagonal-architecture.md) · [ADR-003](./adr/ADR-003-invariants-firewall-monotonic-loop.md) · [ADR-004](./adr/ADR-004-product-memory-views-conflict-detection.md)

---

## Étape 3 — Challenge des approches IA : Modèles Décisionnels + LLMs Open-Source

- **Hypothèse initiale challengée :** *« Un bon prompt envoyé à un LLM génératif suffit pour trier les feedbacks, prioriser le backlog et rédiger des User Stories. »*
- **4 architectures mises en compétition :**
  - **A1** : LLM monolithique seul (coûteux, lent, surconfiant, vulnérable aux injections).
  - **A2** : SLM / LLM Open-Source local nu (`qwen3.5:2b` / `qwen3.5:9b`) sans garde-fou.
  - **A3** : Règles & mots-clés déterministes naïfs (rapides mais aveugles aux nuances et injections indirectes).
  - **A4 (Retenue — PulsePO Hybride)** : Layer 0 anti-injection + Modèle Décisionnel System-1 calibré (compatible OpenRouter `openai/gpt-6-luna-decisions`, `nvidia/nemotron-3.5-decision-8b`, `typesafe/jev-1.16` et moteur bayésien calibré local) + escalade ciblée vers LLM Open-Source (`qwen3.5:2b` / `qwen3.5:9b` / `gemma-4-E4B-it`) + Pare-feu `PO-I01..PO-I10`.
- **Verdict empirique mesuré sur notre machine (holdout scellé N=60, `max_jaccard = 0.125 <= 0.45`, Ollama live) :**
  - **A3 (Règles naïves)** : `45,0 %` joint · `25,0 %` défense injection · `ECE 0.2533`
  - **A2 (`qwen3.5:2b` nu)** : `16,7 %` joint · `ECE 0.5437` · `20,0 %` pass invariants User Stories
  - **A2+ (`qwen3.5:9b` nu)** : `62,5 %` joint · `ECE 0.3417` · `60,0 %` pass invariants User Stories (`p50 8,85 s`)
  - **A4 (`PulsePO Hybride`)** : **`86,7 %` joint** · **`100,0 %` défense injection** · **`ECE 0.0508`** (*6,7× mieux calibré que Qwen 9B*) · **`100,0 %` pass invariants & entailment sources** sur User Stories (`p50 29 ms`).
- **Traces détaillées :** [ADR-002](./adr/ADR-002-hybrid-decision-models-open-llm.md) · [ADR-005](./adr/ADR-005-synthetic-evals-calibration-metrics.md) · [empirical-results.md](./benchmarks/empirical-results.md)

---

## Étape 4 — Challenge des surfaces & de l'extensibilité : WebApp/API vs Serveur MCP

- **Question posée :** Pourquoi construire une WebApp + REST API plutôt qu'un Serveur MCP ? Quelle architecture garantit la meilleure extensibilité et adaptabilité ?
- **Analyse des arbitrages :**
  - **MCP seul** : excellente intégration dans Claude/Cursor/IDE, mais **perte de contrôle sur notre routage System-1 / LLM Open-Source** (l'hôte MCP impose son LLM), UX pauvre pour les arbitrages visuels *What-If* RICE/WSJF, et risque accru d'injection indirecte MCP.
  - **WebApp + API seule** : UX décisionnelle optimale, mais oblige le PO à quitter son flux quotidien pour une question rapide.
  - **Architecture retenue — Core Hexagonal Dual-Surface** : un cœur métier Python unique (`pulsepo.services`) + Ports/Adapters (modèles IA, canaux d'entrée, stockage) exposé à la fois par **FastAPI + WebApp React 19** et par un **Serveur MCP fin** (`backend/src/pulsepo/mcp_server.py`, JSON-RPC 2.0 `stdio`, zéro logique dupliquée, mêmes invariants `PO-I07` et `PO-I09`).
- **Traces détaillées :** [ADR-006](./adr/ADR-006-dual-surface-mcp-extensibility.md) · [mcp_server.py](../backend/src/pulsepo/mcp_server.py)

---

## Étape 5 — Challenge Qualité Delivery (Shift-Left QA) : Cas de tests dans le ticket User Story

- **Question posée :** Pourquoi s'arrêter aux critères d'acceptation Gherkin alors que le PO, les devs et la QA perdent un temps considérable en *Sprint Refinement* sur les cas limites et de sécurité ?
- **Décision retenue :** Intégrer directement **4 cas de tests structurés (`TC-01..TC-04`)** dans chaque User Story générée :
  - `TC-01` (**functional** · `e2e`) : parcours nominal aligné sur la valeur métier,
  - `TC-02` (**edge** · `api`) : volumétrie & concurrence,
  - `TC-03` (**negative** · `api`) : résilience réseau & payloads invalides,
  - `TC-04` (**security** · `unit`) : RBAC, isolation tenant et anti-injection.
- **Intégration complète :** schéma Pydantic `StoryTestCase`, générateur isolé `story_test_cases.py`, export Markdown & payload Jira, affichage dédié dans `StoryCard.tsx`, et test fonctionnel dédié dans `test_mcp_and_qa_cases.py`.
- **Traces détaillées :** [ADR-006](./adr/ADR-006-dual-surface-mcp-extensibility.md) · [story_test_cases.py](../backend/src/pulsepo/services/story_test_cases.py)

---

## Étape 6 — Challenge UX & Adoption PO : *In-Flow First*, Table Monday.com vs Kanban

- **Question posée :** Comment concevoir l'UX pour que le PO adopte réellement l'outil, et pourquoi ne pas tout mettre dans un Kanban personnalisé ou un clone Monday.com ?
- **Arbitrages documentés :**
  1. **Ne pas recréer un outil d'exécution (Jira/Trello)** : PulsePO est un **poste de décision amont (Discovery & Prioritization OS)** connecté en aval aux outils de *delivery*.
  2. ***Form follows cognitive task*** :
     - **Comprendre** → *Inbox analytique + Radar de tendances & conflits Enterprise/SMB* (réduire le bruit),
     - **Arbitrer** → *Matrice comparative style Monday.com* (comparer objectivement RICE, WSJF, MoSCoW, ARR, effort et bouclier `PO-I08` sous *What-If* temps réel),
     - **Formaliser** → *Studio User Story structuré* (INVEST + Gherkin + Cas de tests QA + Pare-feu `PO-I01..PO-I10`).
  3. **Évolution recommandée pour l'adoption en atelier** : toggle `Matrice (Monday) ↔ Board (Kanban MoSCoW / Capacité Sprint)` sur les mêmes données canoniques.
- **Traces détaillées :** [ADR-007](./adr/ADR-007-ux-adoption-vues-decisionnelles-et-perimetre-saas.md)

---

## Étape 7 — De l'Agent au *Self-Improving Harness* (Inner Loop + Outer Loop)

- **Question posée :** Comment rendre la solution capable de s'améliorer durablement dans le temps, quelle est la différence entre un agent et un *harness*, et pourquoi concevoir PulsePO comme un *harness* ?
- **Distinction clé :** l'**agent** exécute la tâche métier à l'instant $t$ ; le ***harness*** est l'enveloppe d'ingénierie qui **contraint, évalue, trace et fait évoluer** l'agent en séparant strictement une **surface modifiable** (prompts, seuils ECE, poids, adaptateurs LoRA) d'un **pare-feu d'oracles immuables** (`PO-I01..PO-I10`, *holdout* scellé Jaccard `<= 0.45`, tests métier, validation humaine par PR).
- **Mécanisme à 2 niveaux :**
  - **Niveau 1 (*Inner Loop*, en ligne — implémenté)** : Draft → Pare-feu `PO-I01..PO-I10` → Réflexion structurée (`max_iterations = 2`) → Garde-fou de régression monotone.
  - **Niveau 2 (*Outer Loop*, hors-ligne — préparé par `evals/` + MLflow)** : *Mining* des corrections réelles des POs → Stress tests synthétiques stratifiés → Proposer/Critic séparés → Sandbox Eval + *Meta-Verifier* indépendant → Archive Pareto → Shadow Replay & Git PR validée par un humain.
- **Pourquoi un *Harness* :** immunité au changement de modèles, prévention du *reward hacking*, effet *flywheel* sur les édits PO privés (LoRA SLM), et preuve empirique directe (le harnais fait passer un modèle open-source de `60 %` à `100 %` d'invariants US et divise l'ECE par `6,7×`).
- **Traces détaillées :** [ADR-008](./adr/ADR-008-self-improving-agent-harness.md)

---

## Étape 8 — Gouvernance, Orchestration en Swarm d'Agents & Vérification Humaine

Conformément aux attentes du jury Thiga sur l'usage des assistants IA :
- **Ce qui a été délégué aux agents (swarm parallèle sur périmètres disjoints)** :
  1. *FDE & Product Strategy Lead* : rédaction FDE Playbook, ADRs, script soutenance,
  2. *Architecture & Skills Architect* : architecture hexagonale, principes d'ingénierie, 6 skills `.agents/skills/`,
  3. *Backend & Agentic AI Engineer* : FastAPI, moteurs System-1/System-2, invariants `PO-I01..PO-I10`, fabrique synthétique,
  4. *Frontend & Product UX Engineer* : workspace React 19 + TypeScript + Tailwind CSS 4.
- **Ce qui a été contrôlé et vérifié de façon déterministe et empirique :**
  - Contrat d'API figé avant exécution parallèle,
  - Garde-fous automatisés (`python3 scripts/check_repo.py`) : **63/63 fichiers sources `<= 500` lignes**, `0` fuite de secret client, `6/6` skills valides,
  - Tests métier et fonctionnels uniquement (`uv run pytest -v`) : **12/12 PASSED** + `ruff check` `0` erreur (incluant quarantaine MCP, cas de tests QA et garde-fou de régression monotone),
  - Build production TypeScript/Vite (`pnpm typecheck && pnpm build`) : `0` erreur,
  - Benchmark empirique réel exécuté sur Ollama local (`qwen3.5:2b` & `qwen3.5:9b`) avec contrôle anti-contamination Jaccard (`0.125 <= 0.45`).
