# ADR-010 — Architecture Clean-Slate v2 : Boîte de Décisions Proactive, FastAPI MCP Natif, Garde-fous d'Arbitrage PO et Stratégie de Preuve Jury

- **Statut :** Accepté (PulsePO v2 — Clean-Slate PO Decision Cockpit)
- **Date :** 2027-01-02
- **Décideur :** FDE & Harness Principal Architect / Product Builder
- **Liens :** [ADR-006](./ADR-006-dual-surface-mcp-extensibility.md) · [ADR-009](./ADR-009-design-system-and-zod-genui-runtime.md) · [Comparatif Architectures & Setup Production](../architecture-comparison-and-production-setup.md) · [Sécurité Import Fichiers](../file-import-security.md) · [Guide MLflow](../mlflow-tracking-guide.md) · [Hub Documentation](../README.md)

---

## 1. Contexte : pourquoi une refonte Clean-Slate v2 ?

La première version de PulsePO a validé les fondations techniques (ingestion sécurisée, calculs RICE/WSJF/MoSCoW déterministes, génération de User Stories INVEST/Gherkin, export brouillon et exposition MCP). Une critique produit rigoureuse révèle toutefois **trois limites majeures** au regard du quotidien réel d'un Product Owner (contexte *Kairo PM*) et de la grille d'évaluation Thiga :

1. **Posture encore trop réactive** : le PO devait lancer manuellement l'analyse sur une liste brute de feedbacks, alors que son besoin critique est le **triage asynchrone** et la réception de **décisions sourcées** sans fatigue d'alertes.
2. **Angles morts méthodologiques en arbitrage** : un score RICE isolé crée une illusion de précision (*false precision*) : *Reach* sans horizon temporel, *Effort* généré par IA sans distinction de confiance face à une estimation Dev, biais mécanique de RICE contre la sécurité/conformité, absence de garde-fou sur l'inflation des *Must Have*, absence de coût d'opportunité explicite et manque de *Definition of Ready* (DoR) avant le *Sprint Refinement*.
3. **Bruit d'ingénierie dans l'interface PO** : afficher des onglets `Benchmarks`, `MCP JSON-RPC` ou des codes d'invariants techniques dans la navigation principale d'un Product Owner brouille l'expérience utilisateur tout en devant rester démontrable techniquement en Q&A.

---

## 2. Architecture Clean-Slate v2 & FDE Playbook (4 standards d'ingénierie publics)

PulsePO v2 abandonne le modèle « chatbot RAG + prompts monolithiques » pour une architecture de décision produit synthétisant **quatre corpus d'ingénierie publics éprouvés**, proportionnés à une startup SaaS B2B :

| Standard public de référence | Apport concret dans PulsePO v2 | Traduction architecturale |
| :--- | :--- | :--- |
| **Palantir FDE & Foundry Ontology** | Modèle de domaine orienté **Objets, Liens et Actions gouvernées** (moitié sémantique + moitié cinétique). | Chaîne de preuve immuable `Feedback → Signal → Opportunity → Decision → UserStory → Outcome`. Toute mutation passe par un **Action Type** transactionnel, audité et réversible (**zéro écriture silencieuse**). |
| **Google Cloud Architecture Framework (AI Agents)** | Séparation stricte **Control Plane vs Execution Plane** et *grounding* déterministe. | **Control Plane** : Layer 0 Firewall (EICAR, OWASP CSV Formula Injection, PII, prompt injection), AuthN/RBAC, Interrupt Budget, moteur d'invariants déterministes, traces & registres MLflow.<br>**Execution Plane** : Proactive Worker, moteur RICE/MoSCoW en Python pur (0 $), LLM Router, Zod UI Composer. Persistance locale-first **SQLite WAL + FTS5** (parité Cloudflare Durable Object en edge). |
| **OpenAI Engineering Practices** | **Structured Outputs** stricts, **Eval-Driven Development (EDD)** par primitive et préparation temps réel. | Chaque sortie LLM est contrainte par un schéma **Pydantic v2** incluant un mécanisme d'abstention explicite (`abstain`). Évaluations segmentées (garde-fous sécurité, grounding, calibration/abstention, qualité User Story, sélection d'outils MCP). Architecture événementielle prête en Horizon 2 pour l'API Realtime vocale. |
| **Anthropic (*Building Effective Agents* & Harness Engineering)** | **Workflows composables déterministes avant agents autonomes** et boucle *Evaluator-Optimizer* bornée. | Le code Python contrôle le graphe (`Ingest → Scan → Deduplicate → Score → Detect → Synthesize → Verify`). Boucle de réparation bornée (`max_iterations = 2`) à **non-régression monotone** avec diagnostic `Error / Explain / Suggest`. Séparation hermétique **Surface Mutable** (prompts, seuils) vs **Oracles Immuables** (invariants métier, scanner sécurité, eval set scellé, suites `pytest`/`Vitest`). |

```mermaid
flowchart TB
    subgraph Channels["Canaux & Surfaces"]
        PO["Cockpit PO React 19\n(4 écrans métier + Zod UIPatch)"]
        MCP_Client["Clients MCP externes\n(Claude, Cursor, Copilot)"]
        Inputs["Flux entrants\n(Email, Ticket, CSV/JSON)"]
        Digest["Digest Matinal\n(Boîte de décisions / Slack / Email)"]
    end

    subgraph Control["Control Plane (Gouvernance & Sûreté)"]
        FW["Layer 0 Ingestion Firewall\n(EICAR · CSV Injection · PII · Prompt Injection)"]
        Auth["AuthN / RBAC & Action Guard\n(REST + FastMCP Auth explicite)"]
        Budget["Interrupt Budget & Cooldown\n(Silencieux · Digest · Max 1 critique/j · 72h)"]
        Oracles["Oracles Immuables 0 $\n(Invariants métier · pytest · Vitest · Eval scellé)"]
        MLflow["MLflow-compatible Logging\n(PO-Edit Diffs · Rejets d'alertes · Traces)"]
    end

    subgraph Execution["Execution Plane (Workflows & Ontologie)"]
        API["FastAPI Backend + app.mcp()\n(REST /api/* + Streamable HTTP /mcp)"]
        Worker["Proactive Worker\n(Event Collector + Detection Engine 0 $)"]
        Calc["Moteur RICE / MoSCoW / Avocat du diable\n(Python pur 0 $, 0 hallucination mathématique)"]
        LLM["LLM Orchestrator\n(Structured Outputs Pydantic v2 · Boucle max 2)"]
    end

    Store[("Ontologie SQLite WAL + FTS5\nFeedback → Signal → Opportunity → Decision → Story → Outcome")]

    Inputs --> FW --> Worker --> Store
    Worker --> Budget
    Budget -->|Seuil & budget OK| LLM
    Budget -->|Hors budget| Digest
    PO <-->|REST + UIPatch| API
    MCP_Client <-->|MCP Streamable HTTP /mcp| API
    API --> Auth
    Auth --> Calc --> Store
    Auth --> LLM --> Oracles
    Oracles -->|Error/Explain/Suggest max 2| LLM
    Oracles --> PO
    Auth -.->|PO-Edit Diffs & Rejets| MLflow
```

### Boucle d'amélioration sans dérive (Surface Mutable vs Oracles Immuables)
En v2 MVP, chaque correction effectuée par le PO (édition de User Story, ajustement d'hypothèse RICE, report ou rejet d'une carte décisionnelle avec motif) est enregistrée localement sous forme de **PO-Edit Diff structuré au format compatible MLflow 3.x** (sans imposer un serveur MLflow live pendant la démo). Aucune modification autonome en production n'est autorisée : toute évolution de prompt ou de seuil (`Surface Mutable`) doit passer 100 % des **Oracles Immuables** hors-ligne avant promotion humaine.

---

## 3. Dual-Channel : FastAPI MCP Natif (`app.mcp()`) vs Proactive Worker & Interrupt Budget

### 3.1 FastAPI MCP Natif (`fastapi[standard,mcp]`) et frontière d'authentification
- **Intégration native** : FastAPI intègre le support officiel du **Model Context Protocol** via `fastapi[standard,mcp]` (adossé à FastMCP) et le montage direct `mcp = app.mcp()` en **Streamable HTTP** sur `/mcp`.
- **Mutualisation domaine** : les routes REST destinées à la SPA React (`/api/decisions/inbox`, `/api/features/devils-advocate`, `/api/stories/generate`, etc.) et les outils/ressources MCP exposés à Claude/Cursor s'appuient sur la **même couche de services métier Python** — zéro duplication de logique.
- **Compatibilité MCP Spec `2026-07-28`** : cœur stateless (`server/discover`), et **zéro utilisation de `sampling/createMessage`** (officiellement déprécié par **SEP-2577**). L'orchestration LLM reste intégralement maîtrisée côté backend.
- **Garde-fou critique de sécurité (Auth Boundary)** : les middlewares et dépendances FastAPI globaux (`Depends(...)`) **ne protègent pas automatiquement** les appels d'outils montés par `app.mcp()`. L'authentification MCP doit donc être déclarée explicitement sur le serveur MCP (`app.mcp(auth=...)` avec vérificateur de jeton / OAuth2 en production) **et** doublée d'une vérification RBAC dans la couche domaine (`ActionService`).
- **Résilience de déploiement** : si un environnement contraint empêche la résolution directe de l'extra `fastapi[mcp]`, la même surface `/mcp` reste exposée de façon transparente via adaptateur FastMCP / JSON-RPC tout en conservant la compatibilité `/api/mcp`.

### 3.2 Pourquoi MCP 2026 ne suffit pas pour la proactivité → Proactive Worker obligatoire

| Capacité MCP 2026 | Comportement spécifié | Pourquoi cela ne résout pas la proactivité PO |
| :--- | :--- | :--- |
| **Protocole JSON-RPC initié par le client** | L'hôte (IDE/client) ouvre la requête et invoque les outils. | Un serveur MCP **ne peut pas réveiller un client fermé** ni pousser une alerte matinale non sollicitée. |
| **Subscriptions & Notifications** | Mises à jour poussées uniquement sur une session active préalablement abonnée. | Inopérant pour un briefing à 08h30 ou un email de menace de churn reçu avant l'ouverture de l'outil. |
| **Elicitation (Form / URL Mode)** | Pause d'un appel d'outil *déjà en cours* pour demander une confirmation humaine. | Confirmation synchrone utile pendant une tâche, mais incapable d'initier une alerte autonome. |
| **Sampling (`SEP-2577`)** | Officiellement **déprécié** (retrait prévu après juillet 2027). | Impossible de s'appuyer dessus pour déclencher une réflexion serveur initiée vers le client. |

**Conséquence architecturale** :
- **`app.mcp()` = Canal Réactif & Interopérable** (le PO interroge PulsePO depuis son IDE ou assistant).
- **`Proactive Worker` = Canal Proactif Gouverné** (collecteur événementiel serveur + moteur de détection déterministe à 0 $ + *Interrupt Budget* alimentant la *Boîte de décisions*, avec parité Cloudflare Durable Object en déploiement edge).

### 3.3 Modèle de Proactivité Contrôlée : l'Interrupt Budget (3 niveaux + Cooldown 72 h)

Inspiré des *Ambient Agents* / *Agent Inbox* (LangChain) et du principe *Design for Silence*, tout signal entrant passe un filtre en entonnoir avant toute dépense LLM ou notification :

| Niveau | Régime | Comportement système | Limite d'interruption |
| :---: | :--- | :--- | :--- |
| **1** | **Silencieux** *(Auto-hygiène)* | Scan sécurité Layer 0, masquage PII, déduplication inter-canaux, rattachement compte/ARR, mise à jour silencieuse des tendances. | **0 notification** *(cible > 80 % du bruit absorbé)* |
| **2** | **Digest programmé** *(Quotidien matin)* | Compile **3 à 5 propositions consolidées** dans la *Boîte de décisions* (doublons à fusionner, dérive capacité `Must > 60 %`, tensions Enterprise vs SMB). | **Asynchrone** *(consulté en < 3 min le matin)* |
| **3** | **Alerte Critique** *(Interrupt Budget)* | Menace de churn contractuelle avérée (ARR stratégique + comptes distincts) ou incident sécurité/RGPD critique. | **Max 1 alerte critique / jour** *(tout excédent bascule en Digest)* |

- **Cooldown de 72 h** : tout clic PO sur `Reporter` place l'opportunité en période de refroidissement de `72 heures` (sauf aggravation objective majeure, ex. doublement de l'ARR exposé).
- **Apprentissage sur rejets** : chaque clic sur `Rejeter` ou `Reporter` enregistre un signal structuré (motif métier) permettant de calibrer les seuils de détection sans aucune réécriture silencieuse des règles stratégiques.

---

## 4. Les 3 upgrades métier d'arbitrage Product Owner

### Upgrade 1 — Neutraliser les biais de RICE : Reach `/trimestre`, Effort IA non validé & Garde-fou MoSCoW `≤ 60 %`
1. **Reach ancré sur une fenêtre temporelle fixe (`utilisateurs / trimestre`)** : conformément à la méthode RICE originale d'Intercom, interdiction des valeurs abstraites sans unité de temps.
2. **Effort explicitement marqué comme hypothèse IA (`effort_validated_by_dev: false`)** : toute estimation initiale porte le label `✨ Hypothèse IA · À valider par Dev` tant qu'un Tech Lead / développeur ne l'a pas confirmée — préservant la frontière de responsabilité Produit / Ingénierie.
3. **Biais RICE vs protection MoSCoW + Règle DSDM `≤ 60 %` de capacité en `Must`** :
   - Le tiroir *Avocat du diable* détecte automatiquement quand RICE pénalise un sujet sécurité/conformité en raison d'un Effort élevé ou d'un Reach ciblé Enterprise, et explique comment MoSCoW le protège en `Must`.
   - Une jauge déterministe contrôle la part de points allouée aux `Must Have` (seuil **60 %** selon la règle DSDM 60-20-20, laissant 40 % de tampon *Should/Could*).
   - Deux contre-analyses automatiques complètent l'arbitrage : **test de sensibilité Effort** (*à quel seuil d'Effort le rang s'inverse-t-il ?*) et **détecteur « client unique bruyant »** (*N messages provenant d'un seul compte client*).

### Upgrade 2 — Coût d'opportunité explicite (*« Si X entre en Must, Y sort du sprint »*)
Arbitrer ne consiste pas à empiler des priorités mais à **renoncer explicitement**. Dès que la promotion d'une opportunité `X` en `Must` ferait franchir le plafond de `60 %` de la capacité sprint :
- Le moteur déterministe calcule immédiatement le ratio projeté (ex. `67 % > 60 %`) et identifie le ou les items `Must` non-sécurité à plus faible levier à rétrograder en `Should` (ex. *« Faire entrer SSO SAML en Must sort "Exports PDF" (5 pts) du sprint et ramène la capacité Must à 58 % »*).
- Une bannière `OpportunityCostBanner` est injectée par `UIPatch` et requiert une confirmation humaine explicite avant toute mutation.

### Upgrade 3 — Studio User Story avec *Definition of Ready* (DoR) et découpage MVP (`> 8 pts`)
Une User Story générée par IA échoue souvent en *Sprint Refinement* parce qu'elle masque les angles morts techniques et UX. PulsePO v2 enrichit systématiquement le studio (`GET /api/stories/{feature_id}/dor` et sortie de `POST /api/stories/generate`) avec :
- **Exigences de complétude déterministes** : format **INVEST**, **≥ 3 scénarios Gherkin** (nominal, cas limite, cas d'erreur), **4 cas de tests QA** et **export *Draft-Only* Jira/Linear**.
- **Questions ouvertes DoR ciblées** : 2 à 4 questions concrètes adressées au **Tech Lead** et au **Product Designer** pour lever les ambiguïtés *avant* l'entrée en sprint (ex. choix du fournisseur IdP, gestion des comptes invités existants), accompagnées d'un indicateur de préparation (`ready_score_pct`).
- **Proposition de découpage MVP automatique (`> 8 pts`)** : toute demande dépassant 8 story points (ex. `13 pts`) déclenche une proposition `✨ Découpage MVP` en lots livrables (ex. *Lot 1 MVP SAML 5–8 pts* + *Lot 2 Provisioning SCIM*) cohérente avec la capacité sprint arbitrée.

---

## 5. Stratégie de Preuve Technique Jury (Q&A) sans polluer l'UI Product Owner

Pour maximiser simultanément l'expérience utilisateur (15 % du barème) et la qualité technique / démarche (35 % du barème), PulsePO v2 applique une **séparation stricte entre la surface métier PO et la surface d'audit ingénierie** :

### Ce que voit le Product Owner (100 % langage métier, 0 jargon IA)
- Navigation centrée sur les **4 écrans décisionnels** : `1. Boîte de décisions` → `2. Fil de preuves` → `3. Arbitrage` → `4. User Stories` (+ accès discret `Copilote & Règles` et `Intégrations`).
- **Supprimés / masqués de la navigation PO** : onglets `Benchmarks & Evals`, `MCP JSON-RPC Playground`, badges `Tier 0/1/2`, `System-1`, `ECE/Brier`, `PO-I01..I10`, `MLflow`.
- **Traduction métier systématique** : les contrôles continuent de s'exécuter intégralement côté backend, mais s'affichent en langage produit (*« Fichier vérifié · 0 menace »*, *« 1 message suspect isolé »*, *« 4 clients distincts · 6 verbatims liés »*, *« ✨ Hypothèse IA · À valider par Dev »*, *« Proposition en attente de votre validation »*).

### Ce que vérifie le jury technique en Q&A (preuve instantanée via CLI & docs)

| Question jury attendue | Preuve exécutable immédiatement (< 15 s) | Artefact de référence |
| :--- | :--- | :--- |
| *« Comment prouvez-vous l'hygiène du dépôt et l'absence de secrets client ? »* | `make check` (`python3 scripts/check_repo.py`) | Règle `≤ 500 lignes`, 0 clé API côté client, intégrité skills |
| *« Vos calculs RICE, la règle Must 60 %, l'anti-injection et le DoR sont-ils testés ? »* | `make test-backend` (`uv run pytest -q`) | Tests métier déterministes, Layer 0 EICAR/CSV/injection, `devils_advocate`, `story_dor` |
| *« Comment mesurez-vous la qualité, la calibration et la non-régression ? »* | `make benchmark` | Harnais stratifié anti-contamination Jaccard + `docs/benchmarks/empirical-results.md` |
| *« Votre serveur MCP FastAPI fonctionne-t-il vraiment avec un client externe ? »* | `uv run fastmcp list http://127.0.0.1:8000/mcp` | Module `native_mcp.py` (`app.mcp()`, Streamable HTTP `/mcp`, auth explicite) |
| *« Comment l'agent apprend-il des corrections du PO sans dériver ? »* | Inspection du journal local **PO-Edit Diffs** (export compatible **MLflow 3.x**) | Séparation Surface Mutable vs Oracles Immuables (aucune auto-écriture en prod) |

---

## 6. Caching 4 Niveaux, Trajectoire 3 Paliers Vecteurs & FinOps (`ai-finops-cost-guard`)

Pour maîtriser la latence et les coûts à grande échelle sans alourdir le MVP, PulsePO v2 associe une stratégie de **caching sur 4 couches**, une **trajectoire data/vecteurs en 3 paliers** et un **audit FinOps automatisé** ([architecture-comparison-and-production-setup.md](../architecture-comparison-and-production-setup.md)) :

### 6.1 Stratégie de Caching 4 niveaux
1. **Niveau 1 — Exact Hash Cache (Layer 0, `0 $`)** : empreinte normalisée des feedbacks entrants pour absorber les ré-imports CSV/webhooks identiques sans ré-invoquer aucun modèle.
2. **Niveau 2 — Cache Sémantique & Clusters (`384` dims)** : réutilisation des centroïdes de thèmes et scores de similarité avant tout nouvel appel d'embedding ou de classification System-1.
3. **Niveau 3 — Prompt Prefix Cache** : préfixes système et schémas structurés figés côté backend pour maximiser le taux de *prefix cache hit* lors des générations User Story / DoR.
4. **Niveau 4 — UI & Decision Snapshot Cache** : mise en cache des snapshots déterministes de la *Boîte de décisions* et invalidation différentielle (`UIPatch`) uniquement sur mutation d'état.

### 6.2 Trajectoire 3 Paliers Vecteurs & Arbitrage Lakebase vs Self-Hosted
- **Palier 1 — Local (`SQLite WAL + FTS5 + sqlite-vec`, `384` dims)** : `0 $`, `< 5 ms`, souveraineté totale pour pilote 1–5 POs et démo 30 min.
- **Palier 2 — Edge (`Cloudflare Durable Objects + Vectorize`)** : Free tier (`5M` dims requêtées / `30M` dims stockées), Paid `$0.01/M` dims requêtées et `$0.05/100M` dims stockées, **`0 $` egress** (`384` dims = 4× moins cher que `1536` dims).
- **Palier 3 — Production Entreprise (`PostgreSQL + pgvector` / `lakebase_vector` + `lakebase_text` sur Databricks Lakebase)** : préféré au self-hosted (`Postgres/FAISS/Qdrant/Milvus`) pour les déploiements **internes multi-squads et SaaS externes multi-tenants** grâce au **Zero-ETL**, **Unity Catalog**, ***Scale-to-Zero***, **MLflow Managed intégré**, **TCO réduit** et à la **portabilité PostgreSQL standard sans lock-in**. Le self-hosted reste réservé aux environnements **air-gapped**.

### 6.3 Gouvernance FinOps IA (`ai-finops-cost-guard` & Alertes Coûts Databricks)
- **Audit automatisé `make finops` (`scripts/finops_audit.py`)** : vérifie en continu les 5 règles **F1..F5** (F1 sur-usage Tier 2 ≤ 25 %, F2 front de Pareto System-1, F3 doublons/caching 4 niveaux, F4 bruit proactif/Interrupt Budget, F5 vecteurs `384` dims & *Scale-to-Zero*) et projette les coûts à `1k / 10k / 100k` feedbacks.
- **Alertes coûts journaliers Databricks** (`Account Budget Policies` + `SQL Alerts` sur `system.billing.usage`) : **`$10/j` Warning** (`make finops`), **`$25/j` Action** (bascule Cascade Tier 1 + TTL cache étendu), **`$50/j` Critique** (Circuit-Breaker Tier 2 + maintien Tier 0 déterministe), complétées par un plafond quotidien sur la clé OpenRouter.

---

## 7. Proportionnalité : MVP v2 démontrable vs Horizon 2

- **Construit & démontré en MVP v2 (30 min)** : ontologie complète SQLite WAL + FTS5, Proactive Worker + déclencheur démo local en 1 clic (`POST /api/proactive/simulate-incoming`), Interrupt Budget, FastAPI `app.mcp()`, moteur déterministe RICE × MoSCoW 60 % + *Avocat du diable* + *Opportunity Cost*, DoR + découpage MVP, Zod `UIPatch` ciblé, export *Draft-Only*, audit FinOps (`make finops`) et traces locales compatibles MLflow.
- **Assumé en Horizon 2 (hors sur-ingénierie MVP)** : connecteurs OAuth bidirectionnels temps réel (Zendesk/Intercom/Slack/Jira/Linear), bascule plug-and-play vers **Databricks Lakebase (`pgvector` + *Scale-to-Zero*) + MLflow Managed**, adaptateurs A2UI / MCP Apps (`ui://`), et briefing vocal sur OpenAI Realtime API.

---

## 8. Références publiques

- **Thiga** — *Product Builder à l'ère de l'IA* & guides de priorisation produit (RICE / MoSCoW) — `https://www.thiga.co/`
- **Sean McBride (Intercom, 2018)** — *RICE: Simple prioritization for product managers* (`Reach /trimestre`, échelle Impact, Confidence, Effort)
- **Agile Business Consortium — DSDM Agile Project Framework** — *MoSCoW Prioritisation & 60 % Must Have Rule (60-20-20)* — `https://www.agilebusiness.org/`
- **Teresa Torres (2021)** — *Continuous Discovery Habits* & *Opportunity Solution Tree* — `https://www.producttalk.org/`
- **LangChain (2025–2026)** — *Ambient Agents* & *Agent Inbox* — `https://blog.langchain.dev/`
- **Linear (*Triage Intelligence*), Enterpret (*Customer Context Graph*), Productboard** — `https://linear.app/` · `https://www.enterpret.com/` · `https://www.productboard.com/`
- **Model Context Protocol Specification (`2026-07-28`)** — Stateless Core, SEP-2596, SEP-2577 (dépréciation Sampling), SEP-1865 (MCP Apps) — `https://modelcontextprotocol.io/`
- **FastAPI Native MCP (`fastapi[standard,mcp]`, `app.mcp()`, FastMCP)** — `https://fastapi.tiangolo.com/tutorial/mcp/`
- **Palantir Foundry Ontology & FDE** — `https://www.palantir.com/docs/foundry/ontology/`
- **Google Cloud Architecture Framework (AI Agents)** — `https://cloud.google.com/architecture/`
- **OpenAI Structured Outputs & Eval-Driven Development** — `https://platform.openai.com/docs/`
- **Anthropic — *Building Effective Agents*** — `https://www.anthropic.com/research/building-effective-agents`
- **MLflow 3.x GenAI (Tracing, Feedback & Prompt Registry)** — `https://mlflow.org/docs/latest/genai/`
- **OWASP CSV Formula Injection & Standard EICAR** — `https://owasp.org/www-community/attacks/CSV_Injection`
