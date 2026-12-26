# PulsePO — Agent IA au service du Product Owner

> **Cas pratique Thiga · Product Builder** — Conception et implémentation d'un assistant IA quotidien pour le Product Owner de **Kairo PM** (startup SaaS de gestion de projet), dans une architecture volontairement sobre, **locale-first**, auditable et démontrable en 30 minutes.

[Hub Documentation](./docs/README.md) · [Journal de Réflexion](./docs/journal-reflexion-produit.md) · [Démarche FDE Playbook](./docs/demarche-fde-playbook.md) · [Architecture](./docs/architecture.md) · [ADRs (001–008)](./docs/adr/) · [Benchmarks](./docs/benchmarks/empirical-results.md) · [Slides 16:9](./docs/slides-outline.md) · [Soutenance 30 min](./docs/presentation-thiga-30min.md)

---

## Les 3 blocs métier Thiga couverts

1. **COMPRENDRE — Analyse multicanale des feedbacks**
   - Ingestion emails, tickets support et commentaires in-app (`FR`/`EN`).
   - **Pare-feu Layer 0 anti-prompt injection** (quarantaine immédiate à 0 \$, 100 % sur holdout).
   - Extraction structurée, tendances hebdomadaires (vélocité, ARR exposé, risque churn) et détection de **conflits inter-segments Enterprise vs SMB**.
2. **ARBITRER — Priorisation explicable & What-If**
   - Calcul déterministe **RICE**, **WSJF** et **MoSCoW** fusionné avec un **Modèle Décisionnel System-1 calibré**.
   - Simulateur *What-If* temps réel (`Équilibré`, `Rétention Enterprise`, `Croissance PLG/SMB`, `Stabilité & Sécurité`) avec garde-fous non-négociables (`PO-I08`) et traçabilité exacte jusqu'aux feedbacks sources (`[FB-XXX]`).
3. **FORMALISER — Rédaction assistée INVEST + Gherkin + Cas de tests QA**
   - Génération de User Stories **INVEST**, critères d'acceptation **Gherkin**, **cas de tests QA structurés (`TC-01..TC-04` Shift-Left)**, estimation **Fibonacci** + découpage recommandé (`> 8 pts`), et export Markdown / Jira prêt à copier.
   - **Pare-feu d'invariants déterministes (`PO-I01..PO-I10`, 0 \$, < 5 ms)** + boucle de réparation bornée (`max_iterations = 2`) avec **garde-fou de régression monotone**.

---

## Architecture Dual-Surface & Hybride (System-1 + LLM Open-Source)

```
WebApp React 19 + Tailwind 4  ──►  FastAPI REST API  ──┐
                                                       ├──►  Cœur Métier Unique (pulsepo.services)
Hôtes MCP (Claude / Cursor)   ──►  Serveur MCP fin  ──┘      ├─ Layer 0 Anti-Injection & Firewall PO-I01..PO-I10
                                                             ├─ Port System-1 Decision (Local calibré · Luna · Nemotron · Jev)
                                                             ├─ Port System-2 Open LLM (Ollama Qwen3.5 2B/9B · Gemma 4)
                                                             └─ Mémoire Produit 4-Tiers + SQLite FTS5 (0 écriture silencieuse)
```

---

## Démarrage rapide (Local-First)

### Prérequis
- Python 3.11+ & `uv`
- Node.js 22+ & `pnpm`
- Optionnel (recommandé) : [Ollama](https://ollama.com) avec `qwen3.5:2b` et/ou `qwen3.5:9b` (l'app fonctionne aussi 100 % hors-ligne en mode calibré déterministe).

### 1. Installer les dépendances
```bash
make setup
```

### 2. Lancer le backend FastAPI (`http://127.0.0.1:8000`)
```bash
make dev-backend
```

### 3. Lancer l'interface Product Owner React 19 (`http://127.0.0.1:5173`)
```bash
make dev-frontend
```

### 4. Optionnel : Lancer le serveur MCP fin (stdio JSON-RPC 2.0)
```bash
cd backend && uv run python -m pulsepo.mcp_server
```

---

## Vérification, Qualité & Benchmarks

```bash
make check          # Garde-fous dépôt (<= 500 lignes/fichier, 0 secret client, skills valides)
make test-backend   # Tests métier & fonctionnels (invariants, anti-injection, RICE/WSJF, mémoire, E2E, MCP)
make test-frontend  # Typecheck TypeScript + build production Vite
make benchmark      # Régénère les datasets synthétiques + exécute le benchmark comparatif empirique
```

## Structure du dépôt

```text
├── AGENTS.md / CLAUDE.md          # Contrat d'ingénierie & garde-fous agents
├── .agents/skills/                # 6 skills ciblés (+ symlinks .claude/skills/)
├── backend/
│   └── src/pulsepo/
│       ├── constants/             # Bornes, poids RICE/WSJF, seuils ECE, PO-I01..PO-I10
│       ├── domain/                # Contrats Pydantic v2
│       ├── providers/             # System-1 Decision Client + System-2 Open-Source LLM Client
│       ├── services/              # Ingestion, Priorisation, Story + QA Tests, Invariants, Mémoire, Routeur
│       ├── storage/               # SQLite + FTS5 local
│       ├── api/                   # FastAPI REST endpoints
│       └── mcp_server.py          # Façade MCP stdio JSON-RPC 2.0 (zéro duplication)
├── client/                        # Workspace Product Owner React 19 + TS + Tailwind CSS 4 (5 vues)
├── evals/                         # Fabrique synthétique anti-contamination Jaccard + harnais benchmark
├── data/                          # Jeu de démonstration Kairo PM (48 feedbacks, 10 features, 4 contraintes)
├── docs/                          # FDE Playbook, Architecture, Principes d'ingénierie, ADRs 001-008, Soutenance 30 min
└── scripts/check_repo.py          # Garde-fou automatisé (<= 500 lignes, secrets, skills)
```
