# PulsePO — Hub de Documentation

> **Contexte** : Test technique **Thiga Product Builder** — *« Construire un agent IA au service d'un Product Owner »* appliqué à **Kairo PM**, startup SaaS de gestion de projet confrontée à un afflux multicanal de feedbacks clients (emails, tickets, commentaires) et à une repriorisation continue de son backlog.

**PulsePO** applique des principes éprouvés d'ingénierie logicielle et de ML appliqué dans une architecture **sobre, locale-first, vérifiable et démontrable en 30 minutes**. Elle articule un pare-feu déterministe à coût nul (**Tier 0**), des modèles décisionnels calibrés System-1 (**Tier 1**), une synthèse open-source à réflexion bornée (**Tier 2**) et un garde-fou métier de 10 invariants (`PO-I01` à `PO-I10`).

---

## Navigation rapide

| Document | Rôle & Public | Lien |
| :--- | :--- | :--- |
| **Vision UX & Connecteurs In-Flow** | Rythmes cognitifs PO, 3 directions UX challengées (Option B retenue), patterns de confiance calibrée & onboarding connecteurs | [ux-design-vision.md](./ux-design-vision.md) |
| **Design System (`DESIGN.md`)** | Tokens WCAG AA (albâtre/indigo/cuivre), badges connecteurs, jauge sprint, quarantaine Layer 0 et ancre Stitch | [DESIGN.md](../DESIGN.md) |
| **Journal de Réflexion & Challenges** | Parcours chronologique complet (8 étapes) : interne/externe, MCP vs WebApp, QA Shift-Left, UX Monday vs Kanban, Self-Improving Harness | [journal-reflexion-produit.md](./journal-reflexion-produit.md) |
| **Démarche FDE Playbook** | Du problème Kairo PM à l'agent : hypothèses, impasses, itérations, usage contrôlé des assistants IA (20 % barème) | [demarche-fde-playbook.md](./demarche-fde-playbook.md) |
| **Architecture Technique** | Flux de bout en bout, architecture hexagonale locale-first, invariants `PO-I01..PO-I10`, schéma SQLite/FTS5, API & modes runtime | [architecture.md](./architecture.md) |
| **Principes d'Ingénierie IA** | Standards publics (calibration ECE/Brier, séparation System-1/System-2, garde-fous déterministes, Shift-Left QA, autonomie contrôlée) | [engineering-principles.md](./engineering-principles.md) |
| **Filtres IA & Modèles Décisionnels System-1** | `✨ Smart Filters` (proactifs + NL-to-Predicate Zod), rôle System-1 (`choice`/`noul`/`score`) sur les 5 étapes PO, comparatif empirique (`gemini-decision-2`, `jev-1.16`, `nemotron-3.5-decision-8b`) & cascade 2 étages | [decision-models-end-to-end.md](./decision-models-end-to-end.md) |
| **Architecture Decision Records** | Décisions techniques & produit tracées (`ADR-001` à `ADR-010`) : stack locale, System-1/System-2, invariants, mémoire, evals, MCP & QA, UX adoption, Self-Improving Harness, Design System & Zod GenUI, Proactivité & FastAPI MCP | [adr/](./adr/) |
| **Pipeline Données Synthétiques (v2)** | Générateur Clean-Room stratifié 6 axes + 4 portes (Jaccard/Cosine, Meta-Verifier indépendant Jev 1.16, SHA-256) | [synthetic-eval-pipeline.md](./synthetic-eval-pipeline.md) |
| **Guide MLflow (Self-Hosted & Databricks)** | Connexion MLflow Tracking REST v2.0 (buffer local, Self-Hosted Docker/Basic Auth, Managed Databricks) & export DPO | [mlflow-tracking-guide.md](./mlflow-tracking-guide.md) |
| **Sécurité & Scan Antivirus Fichiers** | Chaîne de scan pré-import 5 couches (magic bytes, EICAR, scripts, OWASP CSV/DDE, ClamAV `INSTREAM`, Cloudflare WAF) | [file-import-security.md](./file-import-security.md) |
| **Déploiement Cloudflare (`edc-thiga`)** | Architecture Pages + Workers + Durable Objects SQLite, secrets chiffrés & commandes de redéploiement | [cloudflare-deployment.md](./cloudflare-deployment.md) |
| **Comparatif Architectures, Setup Production & FinOps** | Trajectoire 3 paliers (`sqlite-vec` → `Cloudflare Vectorize` → `Databricks Lakebase pgvector` vs Self-Hosted), Setup Plug-and-Play 3 modes & Alertes Coûts Databricks (`$10/$25/$50/j`) | [architecture-comparison-and-production-setup.md](./architecture-comparison-and-production-setup.md) |
| **Feuille de Route Proactive V2.1, Valeur & Feature Modules** | Veille 3 niveaux & choix UX sans jargon, 5 capacités V2.1 (*Product Intelligence Loop*, *Renewal Countdown*, *Backlog Rot*, *Memory Drift*, *Briefs Pré-Cérémonies*), ARR dédupliqué / Produit Interne / CIR-CII & blueprint package réutilisable `packages/feature-modules` | [proactive-roadmap-and-feature-modules.md](./proactive-roadmap-and-feature-modules.md) |
| **Annexes Techniques Q&A (Architecture, BDD & Caching)** | Diagramme d'architecture vulgarisé (composants & interactions), séquence live `FB-049`, modèle relationnel exact SQLite/FTS5/DO/Lakebase & stratégie de caching 4 niveaux + FinOps | [technical-annexes.md](./technical-annexes.md) |
| **Résultats Empiriques & Benchmarks** | Comparatif calibrage (ECE/Brier), latence, coût et fidélité de grounding entre Tier 0, System-1 Decision Models et LLMs | [benchmarks/empirical-results.md](./benchmarks/empirical-results.md) |
| **Decks de Soutenance 16:9 (3 Slides Exec + 14 Slides Complets)** | Synthèse exécutive 3 slides ([PDF 3 slides](./slides/pulsepo-thiga-executive-3slides.pdf)) + deck complet 14 slides Q&A (11 + 3 Annexes Techniques : [PDF 14 slides](./slides/pulsepo-thiga-soutenance-slides.pdf)) | [slides-outline.md](./slides-outline.md) |
| **Conducteur de Soutenance (30 min)** | Script chronométré (10 min démo live, 5 min architecture, 5 min démarche, 10 min Q&A jury) | [presentation-thiga-30min.md](./presentation-thiga-30min.md) |

---

## Couverture des trois blocs métier Thiga

```mermaid
flowchart LR
    A["Flux multicanal Kairo PM\n(Emails · Tickets · Commentaires)"] --> B["1. COMPRENDRE\nAnalyse & Clustering\n(Layer 0 + Tier 1 Calibré)"]
    B --> C["2. ARBITRER\nScoring RICE · WSJF · MoSCoW\n(Tier 0 Déterministe + Explications)"]
    C --> D["3. FORMALISER\nUser Stories INVEST + Gherkin\n(Tier 2 Réflexion Bornée + PO-I01..I10)"]
    D --> E["Validation PO en 1 clic\n(Zéro écriture silencieuse)"]
```

1. **COMPRENDRE** — Ingestion sécurisée (pare-feu anti-injection Layer 0), déduplication/clustering thématique, détection de signaux de churn et extraction structurée de demandes de fonctionnalités avec traçabilité stricte vers les IDs `FB-XXX`.
2. **ARBITRER** — Scoring déterministe auditable (RICE, WSJF, MoSCoW), détection des conflits stratégiques entre segments (Enterprise vs SMB), justification transparente et garde-fous sécurité/churn (`PO-I08`).
3. **FORMALISER** — Génération de User Stories INVEST complètes, critères d'acceptation Gherkin testables, estimation Fibonacci cohérente et recommandation automatique de découpage (`PO-I05`), le tout garanti par une boucle de réparation bornée à non-régression monotone.

---

## Architecture Decision Records (`docs/adr/`)

Les décisions d'architecture structurantes sont consignées dans [`docs/adr/`](./adr/) :

- [ADR-001 — Architecture hexagonale locale-first](./adr/ADR-001-local-first-hexagonal-architecture.md) : stack locale-first proportionnée (`FastAPI` + `SQLite/FTS5` + `React 19`) vs infrastructure distribuée.
- [ADR-002 — Routage hybride Modèles Décisionnels System-1 & LLMs Open-Source](./adr/ADR-002-hybrid-decision-models-open-llm.md) : routage adaptatif 3-Tier et séparation System-1 / System-2.
- [ADR-003 — Pare-feu d'invariants & boucle monotone bornée](./adr/ADR-003-invariants-firewall-monotonic-loop.md) : 10 invariants déterministes (`PO-I01..PO-I10`) et non-régression monotone.
- [ADR-004 — Vues mémoire produit & détection de conflits](./adr/ADR-004-product-memory-views-conflict-detection.md) : mémoire hiérarchique 4 niveaux, conflits inter-segments et zéro écriture silencieuse.
- [ADR-005 — Évaluations synthétiques & métriques de calibration](./adr/ADR-005-synthetic-evals-calibration-metrics.md) : harnais stratifié anti-contamination (Jaccard) et calibration ECE/Brier.
- [ADR-006 — Architecture Hexagonale Dual-Surface (WebApp/API + Serveur MCP fin) & Cas de Tests QA](./adr/ADR-006-dual-surface-mcp-extensibility.md) : extensibilité multi-surfaces sans duplication et Shift-Left QA dans les User Stories.
- [ADR-007 — Stratégie UX d'adoption PO, Périmètre Interne → Externe (SaaS) & Vues (Monday vs Kanban)](./adr/ADR-007-ux-adoption-vues-decisionnelles-et-perimetre-saas.md) : *In-Flow First*, *Form follows cognitive task* et trajectoire *dogfooding* SaaS.
- [ADR-008 — Concevoir PulsePO comme un *Self-Improving Agent Harness*](./adr/ADR-008-self-improving-agent-harness.md) : différence Agent vs Harness, boucle Inner/Outer à 2 niveaux, surface modifiable vs oracles immuables, archive Pareto et promotion par PR.
- [ADR-009 — Design System (`shadcn/ui` + Base UI v1.0 + Tailwind CSS 4 + TanStack Table), Runtime Zod Generative UI et Politique de Signifiants IA](./adr/ADR-009-design-system-and-zod-genui-runtime.md) : benchmark pondéré 5 options, contrats Zod `UI/Action/Data` avec `UIPatch` différentiel et politique stricte d'icônes `Sparkles` (✨) matérialisant la frontière Déterminisme vs IA.
- [ADR-010 — Architecture Clean-Slate v2 : Boîte de Décisions Proactive, FastAPI MCP Natif, Garde-fous d'Arbitrage PO et Stratégie de Preuve Jury](./adr/ADR-010-proactive-decision-inbox-and-fastapi-mcp.md) : architecture FDE Playbook v2 (Palantir, Google Cloud, OpenAI, Anthropic), `app.mcp()` vs Proactive Worker + Interrupt Budget, garde-fous RICE × MoSCoW ≤ 60 % / Coût d'opportunité / DoR et stratégie Q&A jury.

---

## Skills d'ingénierie du dépôt (`.agents/skills/`)

Les agents de développement (Codex, Claude Code, Antigravity) s'appuient sur **11 skills ciblés** (6 métier + 5 transverses), synchronisés via liens symboliques dans `.claude/skills/` :

| Skill | Objectif opérationnel | Fichier |
| :--- | :--- | :--- |
| `fde-product-discovery` | Exécuter les 5 phases du FDE Playbook et l'Autonomy Ladder | [SKILL.md](../.agents/skills/fde-product-discovery/SKILL.md) |
| `decision-model-eval` | Évaluer et calibrer (ECE, Brier, abstention) modèles décisionnels System-1 vs LLMs | [SKILL.md](../.agents/skills/decision-model-eval/SKILL.md) |
| `po-invariants-guard` | Implémenter, auditer et tester les 10 invariants métier `PO-I01..PO-I10` | [SKILL.md](../.agents/skills/po-invariants-guard/SKILL.md) |
| `synthetic-eval-factory` | Générer des jeux d'évaluation stratifiés avec filtre anti-contamination Jaccard | [SKILL.md](../.agents/skills/synthetic-eval-factory/SKILL.md) |
| `react-ui-quality` | Maintenir une interface Product Owner React 19 sobre, accessible et sans friction | [SKILL.md](../.agents/skills/react-ui-quality/SKILL.md) |
| `jury-demo-rehearsal` | Préparer, chronométrer et fiabiliser la démonstration Thiga de 30 minutes | [SKILL.md](../.agents/skills/jury-demo-rehearsal/SKILL.md) |
| `skills-doctor` | Auditer la santé, la taille et la parité `.agents/skills` ↔ `.claude/skills` | [SKILL.md](../.agents/skills/skills-doctor/SKILL.md) |
| `repo-security-audit` | Auditer vulnérabilités, OWASP LLM, secrets, CORS, DoS et dépendances | [SKILL.md](../.agents/skills/repo-security-audit/SKILL.md) |
| `code-quality-refactor` | Standards partagés qualité de code, lint Ruff/ESLint, couverture et refactoring | [SKILL.md](../.agents/skills/code-quality-refactor/SKILL.md) |
| `ai-finops-cost-guard` | Auditer en continu les coûts IA/Cloud (règles F1..F5, Vectorize, Lakebase, alertes Databricks) | [SKILL.md](../.agents/skills/ai-finops-cost-guard/SKILL.md) |
| `pulsepo-gitflow` | Appliquer le Gitflow trunk-based `main`-only (`feat/<topic>` & `fix/<topic>`, rebase, hook `pre-push`, PR) | [SKILL.md](../.agents/skills/pulsepo-gitflow/SKILL.md) |

---

## Vérification rapide du dépôt

```bash
make check          # Garde-fous repo (<= 500 lignes/fichier, 0 secret client, intégrité skills)
make finops         # Audit FinOps IA (règles F1..F5, projections 1k/10k/100k, alertes Databricks)
make test-backend   # Tests métier & fonctionnels pytest (invariants, anti-injection, RICE/WSJF)
make test-frontend  # Vérification TypeScript + build de production Vite
make benchmark      # Génération synthétique stratifiée + benchmark empirique System-1 vs LLM
```
