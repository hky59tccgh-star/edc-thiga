# PulsePO v2 — Conducteur de Soutenance Thiga (30 minutes)

> **Format officiel du brief Thiga** : **20 minutes de présentation** (10 min de démonstration live + 5 min d'architecture & choix techniques + 5 min de démarche, impasses & usage de l'IA) + **10 minutes de questions-réponses avec le jury**.  
> **Démo live en production** : **`https://edc-thiga.pages.dev`** (Cloudflare Pages + Worker Durable Objects `https://edc-thiga-api.malembetirick.workers.dev`) · Parité locale complète (`FastAPI 0.170.9` + MCP natif `/mcp` + SQLite/FTS5).  
> **Terrain de démonstration** : **Kairo PM**, startup SaaS de gestion de projet (48 feedbacks multicanaux préchargés, 60 cas *holdout* benchmarkés dans [empirical-results.md](./benchmarks/empirical-results.md) et [decision-models-end-to-end.md](./decision-models-end-to-end.md)).  
> **Critères jury ciblés** : Compréhension métier (20 %), Démarche (20 %), Présentation (20 %), Qualité technique (15 %), Expérience utilisateur (15 %), Complétude (10 %).

---

## Préparation avant d'entrer en salle (Checklist T-5 min)

- [ ] Ouvrir **`https://edc-thiga.pages.dev`** dans le navigateur (plein écran, zoom 100 %, onglet propre) et vérifier l'accès Dual-Mode (*Bac à sable Kairo PM* ↔ *Mon espace produit*).
- [ ] Avoir un terminal prêt en arrière-plan (pour les **10 min de Q&A technique**, jamais ouvert pendant les 10 min de démo PO) :
  - `make check` → fichiers sources `<= 500` lignes, `0` secret client, skills valides (`skills-doctor`) ;
  - `make finops` → audit FinOps `F1..F5`, projections `1k/10k/100k` et seuils d'alertes coûts journaliers Databricks (`$10 / $25 / $50/j`) ;
  - `make test-backend` (`42` tests `pytest`, incluant déduplication ARR par compte distinct) & `pnpm test` (`20` tests `Vitest`, incluant `Developer Playground MCP` & tutoriel guidé FR/EN) ;
  - `uv run fastmcp list http://127.0.0.1:8000/mcp` (serveur MCP natif FastAPI `0.170.9`).
- [ ] Garder dans le presse-papiers un exemple de requête **`✨ Filtres IA`** (`Enterprise churn > 50k sur SSO`) et un fichier CSV/EICAR de démonstration pour le scanner antivirus 5 couches.

---

## Minuteur global de la soutenance

| Créneau | Séquence | Objectif clé devant le jury |
| :---: | :--- | :--- |
| **00:00 – 00:45** | Accroche & thèse produit v2 | Poser la douleur réelle du PO et la promesse : *un Poste de Décision Proactif & Auditable, zéro jargon IA dans l'UI, zéro écriture silencieuse* |
| **00:45 – 10:00** | **Démonstration live (5 temps sur `edc-thiga.pages.dev`)** | Accueil Dual-Mode + Scan 5 couches → `1. Boîte de décisions` → `2. Fil de preuves` + `✨ Filtres IA` → `3. Arbitrage RICE × MoSCoW ≤ 60 %` + `✨ Avocat du diable` → `4. Studio US + DoR` + `✨ Copilote IA` |
| **10:00 – 15:00** | **Architecture & choix techniques** | Thèse *Simplicité par spécialisation*, Cascade System-1 à 2 étages, FastAPI MCP natif vs Proactive Worker, Zod GenUI interne + politique `Sparkles` ✨ |
| **15:00 – 20:00** | **Démarche FDE, impasses, 3 cercles de métriques & contrôle IA** | Cycle FDE, 3 impasses assumées, benchmarks réels (`N=24` / `N=60`), 3 cercles de métriques (IA · UX/Filtres · Business) et garde-fous repo |
| **20:00 – 30:00** | **Q&A Jury (questions pièges & preuves CLI)** | Réponses directes aux 3 pièges PO/Tech + preuves exécutables en direct (`make check`, `pytest`, `fastmcp list`, MLflow) |

---

## Séquence 1 — 00:00 à 10:00 : Démonstration Live PulsePO v2 (`https://edc-thiga.pages.dev`)

> **Règle d'or de la démo** : 100 % langage Product Owner pendant ces 10 minutes. Aucun onglet technique (`Benchmarks`, `MCP Playground`, codes d'invariants) ne pollue l'interface PO — toutes les preuves d'ingénierie sont prêtes pour la séquence Architecture et le Q&A.

### 00:00 – 00:45 | Ouverture & Accueil Dual-Mode (45 s)

- **Action à l'écran** :
  1. Ouvrir **`https://edc-thiga.pages.dev`** sur l'écran d'accueil Dual-Mode : **`Bac à sable Kairo PM`** (scénario préchargé) vs **`Mon espace produit`** (espace vierge prêt à l'emploi dès le jour 1 avec import CSV/JSON protégé par notre **scanner antivirus pré-import 5 couches** : magic bytes, signature EICAR, scripts actifs, OWASP CSV/DDE, ClamAV `INSTREAM`).
  2. Entrer dans **`Bac à sable Kairo PM`**.
- **Message clé à dire** :  
  *« Un Product Owner chez Kairo PM ne manque pas de feedbacks — il se noie dedans. Son vrai problème n'est pas de résumer du texte dans un chatbot, mais de décider quoi prioriser sans céder au client le plus bruyant, sans casser sa capacité sprint, et sans jamais subir d'écriture silencieuse. Voici **PulsePO v2**, déployé en live, conçu comme un cockpit de décision sobre où l'icône `✨` signale uniquement ce que l'IA propose — jamais les chiffres déterministes. »*

---

### Temps 1 (00:45 – 02:30) | `1. Boîte de décisions` — Proactivité gouvernée & Simulation temps réel

- **Action à l'écran** :
  1. Montrer l'écran d'arrivée par défaut **`1. Boîte de décisions`** : panneau **Veille · 3 niveaux** (*N1 Silencieux · N2 Briefing matin · N3 Alerte critique ≤ 1/j + cooldown 72 h*), bandeau de santé **capacité MoSCoW ≤ 60 % Must**, et cartes de décision sourcées (`✨ Proposition IA`, **ARR dédupliqué par compte client distinct**, `[Approuver]`, `[✨ Avocat du diable]`, `[Reporter]`). *(Parti pris UX : zéro jargon « proactif » dans le cockpit quotidien — la mécanique proactive est expliquée dans le **tutoriel guidé 4 étapes FR/EN** et les slides).*
  2. Cliquer en 1 clic sur **`Simuler email client entrant`** → un nouvel email critique arrive en direct (**`FB-049 · EuroFinances SA · 215 k€ ARR`**), passe le pare-feu de sécurité et génère immédiatement une carte actionnable sourcée dans la Boîte de décisions.
- **Ce que le jury voit** :
  - L'agent absorbe le bruit en arrière-plan et ne dérange le PO que dans un budget d'interruption strict.
  - Aucune priorité n'est modifiée automatiquement : la proposition reste en attente d'un clic explicite du PO (**zéro écriture silencieuse**).
- **Phrase d'ancrage** : *« Un serveur MCP seul ne peut pas réveiller un PO le matin. Notre worker proactif filtre 80 % du bruit en silence et respecte un budget d'une seule alerte critique par jour. »*

---

### Temps 2 (02:30 – 04:30) | `2. Fil de preuves` + `✨ Filtres IA` & Sécurité pré-import

- **Action à l'écran** :
  1. Ouvrir **`2. Fil de preuves`** et montrer la **chaîne de preuve horizontale en 4 étapes** (`1. Verbatim client → 2. Thème → 3. Opportunité → 4. User Story`) ainsi que le badge sécurité déterministe (`Scan sécurité actif` / import CSV avec badge **`Fichier vérifié · 0 menace`** — volontairement **sans `✨`**).
  2. Montrer la barre **`✨ Filtres IA`** :
     - Cliquer d'abord sur une **puce proactive suggérée** (*`✨ Churn Enterprise > 50 k€`* ou *`✨ Tensions Enterprise vs SMB`*) avec son compteur tabulaire déterministe.
     - Puis taper une intention naturelle dans la barre **NL-to-Predicate** : **`Enterprise churn > 50k sur SSO`** → cliquer sur `Appliquer`.
- **Ce que le jury voit** :
  - L'IA traduit l'intention en **prédicat structuré Zod** affiché en puces auditées (`Segment: Enterprise`, `ARR >= 50 k€`, `Churn: Oui`, `SSO`), puis le filtrage et les comptages s'exécutent de manière **100 % déterministe** (*« Prédicat suggéré par IA · Filtrage 100 % déterministe »*).
  - Impossible d'inventer un ticket ou un montant ARR.
- **Phrase d'ancrage** : *« L'IA suggère le filtre, le code filtre les données. C'est toute la différence entre une recherche fluide et une hallucination dangereuse. »*

---

### Temps 3 (04:30 – 07:15) | `3. Arbitrage RICE × MoSCoW` + `✨ Avocat du diable` (What-If & Coût d'opportunité)

- **Action à l'écran** :
  1. Ouvrir **`3. Arbitrage`** : table **TanStack Table** triable affichant explicitement **`Reach (/trim.)`** (standard Intercom), les scores **RICE** déterministes, le nombre de **clients distincts**, et le badge **`✨ Hypothèse IA · À valider par Dev`** sur la colonne Effort (`effort_validated_by_dev: false`).
  2. Montrer la **jauge de capacité MoSCoW ≤ 60 % Must** (règle DSDM 60-20-20) et le filtre proactif *`✨ Effort IA à valider par Dev`* / *`✨ Sujets bruyants (1 client)`*.
  3. Cliquer sur **`✨ Avocat du diable`** sur *SSO SAML & SCIM* pour ouvrir le **tiroir collant** alimenté par le Runtime **Zod `UIPatch`** :
     - **Test de sensibilité *What-If*** : déplacer le **slider Base UI d'Effort** (ex. de `3` à `5`) → recalcul instantané (`< 5 ms`, `0 $`), inversion de rang affichée en direct sans recharger la page ni perdre le focus ;
     - **Détecteur de biais RICE vs MoSCoW** : explication claire de pourquoi RICE pénalise mécaniquement la sécurité/conformité et comment MoSCoW la protège ;
     - **Coût d'opportunité explicite** : si la promotion en `Must` fait dépasser la barre des `60 %`, la bannière `OpportunityCostBanner` indique exactement quel item doit sortir du sprint en `Should` pour préserver l'engagement.
- **Phrase d'ancrage** : *« L'IA ne flatte pas le Product Owner : elle challenge ses hypothèses d'effort, démasque le client unique bruyant et chiffre le coût d'opportunité avant le comité produit. »*

---

### Temps 4 (07:15 – 09:30) | `4. Studio User Story + DoR` & `✨ Copilote IA` (Generative UI Zod)

- **Action à l'écran** :
  1. Passer sur **`4. User Stories`** et cliquer sur **`✨ Générer la Story`** pour *SSO SAML & SCIM*.
  2. Parcourir la sortie structurée prête pour le *Sprint Refinement* :
     - **Format INVEST** (`En tant que… Je veux… Afin de…`) ;
     - **3 scénarios Gherkin** (nominal, cas limite, cas d'erreur) + **4 cas de tests QA Shift-Left (`TC-01..TC-04`)** ;
     - **Panneau Zones d'ombre — Definition of Ready (DoR)** : `ready_score_pct`, **questions ouvertes concrètes** destinées au **Tech Lead** et au **Product Designer**, et proposition **`✨ Découpage MVP`** automatique dès que l'estimation dépasse **`8 pts`** ;
     - Clic sur **`Exporter en brouillon Jira / Linear`** (mode **Draft-Only** strict).
  3. Terminer par une requête dans la barre **`✨ Copilote IA`** (*« Compare nos priorités Enterprise vs SMB »*) → rendu instantané d'une **carte comparative structurée `ComparisonSplitCard`** validée par Zod (0 HTML généré librement).
- **Phrase d'ancrage** : *« On ne livre pas un texte générique : on livre un ticket prêt pour le Refinement, avec les questions ouvertes pour le Tech Lead et le Designer et un découpage MVP actionnable. »*

---

### Temps 5 (09:30 – 10:00) | Clôture Démo & Transition Architecture (30 s)

> **Phrase de transition** :  
> *« Vous avez vu un parcours 100 % Product Owner, fluide, sans jargon technique. Ouvrons maintenant le capot en 5 minutes pour voir pourquoi cette architecture est à la fois sobre, souveraine et vérifiable. »*

---

## Séquence 2 — 10:00 à 15:00 : Architecture & Choix Techniques (5 min)

### 10:00 – 11:15 | Thèse directrice : Simplicité & Proportionnalité

> **Phrase clé à poser devant le jury :**  
> ***« La simplicité n'est pas de mettre un LLM partout, c'est d'utiliser le bon outil au bon niveau d'incertitude. »***

- **3 couches spécialisées, zéro sur-ingénierie** :
  1. **Code déterministe (`0 $`, `< 5 ms`)** : scanner antivirus pré-import 5 couches, anti-injection Layer 0, filtrage TanStack/FTS5, formules RICE/MoSCoW ≤ 60 %, coût d'opportunité, 10 invariants métier (`PO-I01..PO-I10`).
  2. **Modèles décisionnels System-1 calibrés (`choice` / `noul` / `score`)** : triage, churn, détection de conflits, routage dans l'Interrupt Budget, abstention honnête sous `0,60`.
  3. **LLM Open-Source (`google/gemma-4-26b-a4b-it` / `qwen3`)** : mobilisé *uniquement* pour la nuance rédactionnelle (Avocat du diable, User Story INVEST/Gherkin/DoR), borné à `max_iterations = 2` avec garde-fou de non-régression monotone.
- **Zéro infra lourde & Trajectoire Data/Vecteurs en 3 paliers ([architecture-comparison-and-production-setup.md](./architecture-comparison-and-production-setup.md))** :
  - **Palier 1 · Local-First** : **1 seul backend FastAPI (`0.170.9`)** exposant REST + **MCP natif (`app.mcp()` sur `/mcp`)**, `SQLite WAL + FTS5 + sqlite-vec` (`384` dims, `0 $`).
  - **Palier 2 · Cloudflare Edge** : Durable Objects SQLite + **Cloudflare Vectorize** (`$0.01/M` dims requêtées, `$0.05/100M` dims stockées, **`0 $` egress**), déployé live sur `edc-thiga.pages.dev`.
  - **Palier 3 · Production Entreprise** : **Databricks Lakebase (`PostgreSQL + pgvector` · `lakebase_vector` + `lakebase_text`)** — supérieur au self-hosted pour usages internes multi-squads & SaaS externes (**Zero-ETL**, **Unity Catalog**, ***Scale-to-Zero***, **MLflow Managed**, portabilité Postgres standard sans lock-in ; self-hosted réservé à l'*air-gapped*).
  - **Setup Plug-and-Play** documenté en 3 étapes copiables par mode (`Local`, `Cloudflare edc-thiga`, `Databricks Lakebase`) + **Runtime Zod Generative UI interne** (~150–350 lignes, sans framework tiers lourd).

### 11:15 – 12:45 | Cascade System-1 à 2 étages & Benchmarks Live (`N = 24` · [decision-models-end-to-end.md](./decision-models-end-to-end.md))

- **Pourquoi une Cascade System-1 à 2 étages (`~ $0.012–$0.014 / 1k décisions`)** :
  - **Étage 1 (Frontal — ~80–85 % du trafic)** :
    - Mode vitesse/coût : **`typesafe/jev-1.16`** (`87,5 %` joint, `100 %` thèmes, ECE `0.0274`, **`180,1 ms` #1**, **`$0.0094/1k` #1**) ;
    - Mode souverain RGPD (Open-Weight 8B) : **`nvidia/nemotron-3.5-decision-8b`** (`91,7 %` joint #2, **ECE `0.0230` #1**, **Brier `0.0050` #1**, **p95 `730,4 ms` #1**, `$0.0184/1k`).
  - **Étage 2 (Escalade sélective — ~15–20 % zones grises / Enterprise ≥ 50 k€)** :
    - **`google/gemini-decision-2`** (**`95,8 %` joint #1**, **`95,8 %` churn #1**, `100 %` thèmes, ECE `0.0441`, `1 098,9 ms`, `$0.0254/1k`).
  - *Vs LLM génératif nu (`qwen3.5:9b`)* : seulement `62,5 %` joint et ECE `0.3417` (**×15 plus mal calibré** que `Nemotron 8B`).

### 12:45 – 14:00 | Dual-Channel : FastAPI MCP Natif (`app.mcp()`) vs Proactive Worker ([ADR-010](./adr/ADR-010-proactive-decision-inbox-and-fastapi-mcp.md))

- **FastAPI `0.170.9` MCP Natif** (`fastapi[standard,mcp]`, `fastmcp-slim 4.2.12`, `mcp 2.4.1`) : monte `/mcp` en Streamable HTTP sur les mêmes services domaine que REST, avec **frontière d'authentification explicite** (`app.mcp(auth=...)`) et zéro usage du *sampling* déprécié (MCP `2026-07-28`, SEP-2577).
- **Pourquoi un Proactive Worker externe est indispensable** : MCP reste initié par le client et ne peut pas réveiller un PO hors session. Le Proactive Worker exécute l'entonnoir `Layer 0 → Détection 0 $ → Interrupt Budget (Silencieux / Digest / Max 1 critique/j + cooldown 72 h)`.

### 14:00 – 15:00 | Design System & Runtime Zod GenUI ([ADR-009](./adr/ADR-009-design-system-and-zod-genui-runtime.md))

- **Benchmark pondéré 5 options** : **`shadcn/ui` + Base UI v1.0 (`9,29/10`)** retenu devant `shadcn/ui` + Radix (`9,20`), Mantine v8 (`8,41`), Custom TW4 (`8,32`) et Ant Design v6 (`7,25`), couplé à **Tailwind CSS 4** (charte Thiga 2026 + tokens WCAG AA `#047857` / `#B45309`) et **TanStack Table**.
- **Runtime Zod interne (3 contrats séparés)** : `UI Schema` / `Data Schema` / `Action Schema` + patches différentiels `UIPatch` (`upsert_node`, `patch_props`, `set_status`, `remove_node`) ciblés sur *Avocat du diable* et *Copilote comparatif* — zéro JSX généré par le LLM.
- **Politique UX des Sparkles (`✨`)** : `✨` **uniquement** sur le probabiliste/IA (`Proposition IA`, `Filtres IA`, `Hypothèse IA · À valider par Dev`, `Avocat du diable`, `Générer la Story`, `Découpage MVP`, `Copilote IA`) et **jamais** sur les métriques déterministes (RICE, barre MoSCoW 60 %, ARR, clients distincts, badge antivirus).

---

## Séquence 3 — 15:00 à 20:00 : Démarche FDE, Impasses, 3 Cercles de Métriques & Contrôle IA (5 min)

### 15:00 – 16:30 | Démarche FDE Playbook & Clean-Slate v2 ([demarche-fde-playbook.md](./demarche-fde-playbook.md))

- **Ancrage public FDE** : ontologie traçable `Feedback → Signal → Opportunity → Decision → UserStory → Outcome` (Palantir), séparation *Control Plane / Execution Plane* (Google Cloud), *Structured Outputs* & EDD par primitive (OpenAI), workflows déterministes composables avant agents autonomes (Anthropic).
- **Décision produit majeure entre v1 et v2** : couper tous les onglets d'ingénierie de l'UI PO (`Benchmarks`, `MCP Playground`, `PO-I01..I10`) pour maximiser l'adoption UX tout en conservant 100 % des preuves techniques exécutables via CLI & documentation (`ADR-001` à `ADR-010`).

### 16:30 – 18:00 | Trois impasses assumées (honnêteté de démarche)

1. **Un score RICE seul induit en erreur** : sans unité de *Reach* (`/trimestre`), sans distinction entre hypothèse IA d'Effort et estimation Dev, et sans garde-fou MoSCoW ≤ 60 %, l'outil donne une illusion de rigueur. Corrigé par l'Avocat du diable et le coût d'opportunité.
2. **Similarité cosinus pure aveugle aux conflits** : deux avis opposés sur le SSO ont un cosinus élevé. Corrigé par la détection explicite de tensions inter-segments (*Enterprise vs SMB*) + filtre proactif dédié.
3. **Un SLM 2B/9B nu sans harnais échoue sur les contrats produit** : `20 %` (`qwen3.5:2b`) à `60 %` (`qwen3.5:9b`) de conformité User Story sans pare-feu → porté à **`100 %`** grâce aux oracles déterministes et à la boucle monotone bornée.

### 18:00 – 20:00 | Les 3 Cercles de Métriques & Discipline d'ingénierie IA

| Cercle de pilotage | Métriques suivies dans PulsePO v2 | Cible / Mesure actuelle |
| :--- | :--- | :--- |
| **1. Fiabilité IA** *(Oracles & Benchmarks)* | `ECE`, `Brier Score`, `Entailment PO-I03`, `Pass Invariants`, `Anti-Injection (1-ASR)` | ECE `0.0230–0.0274`, `100 %` entailment & anti-injection, `100 %` invariants US |
| **2. Utilisabilité UX & Télémétrie Filtres** | **`Quick-Undo < 5 s`** (annulation rapide d'un filtre/action IA), **Taux de conversion `Filtre → Action`** (filtre menant à un arbitrage ou une US), **`PO-Edit Distance`** (diff brouillon IA vs version validée PO), temps de revue matinale | Revue matinale `< 3 min`, suppression bruit `> 80 %`, collecte locale des *PO-Edit Diffs* au format MLflow |
| **3. Impact Business Produit** | **ARR retenu / churn évité** sur comptes Enterprise, **baisse des tickets support / rework à `J+30`**, **`DoR Rejection Rate`** en *Sprint Refinement* | Réduction mesurable des allers-retours Dev/Design grâce aux questions ouvertes DoR et au découpage `> 8 pts` |

- **Contrôle rigoureux des assistants IA & FinOps continu** : `make check` (`scripts/check_repo.py` : fichiers `<= 500` lignes, `0` secret client, skills vérifiés dont **`ai-finops-cost-guard`**), **`make finops`** (`scripts/finops_audit.py` vérifiant les 5 règles **F1..F5**, Caching 4 niveaux et **alertes coûts journaliers Databricks `$10/j Warning` · `$25/j Action Cascade Tier 1` · `$50/j Circuit-Breaker`** sur `system.billing.usage`), tests automatisés `pytest` + `Vitest`, `ruff` + `eslint` + `tsc` à 0 erreur, et traçabilité complète **`ADR-001` à `ADR-010`**.

---

## Séquence 4 — 20:00 à 30:00 : Q&A Jury Blindé (Questions Pièges + Preuves CLI)

### Boîte à outils Q&A Technique (exécutable en < 15 s si demandé)
- **Annexes techniques dédiées (slides `A1..A3` du PDF complet + [technical-annexes.md](./technical-annexes.md))** : diagramme d'architecture vulgarisé (composants & interactions), modèle relationnel exact SQLite/FTS5/DO/Lakebase `384d`, stratégie de caching 4 niveaux, sécurité 5 couches, MCP `10` outils, `feature-modules` et FinOps.
- **Dans le navigateur (accès discret en pied de barre latérale, sans polluer l'UI PO)** : **`Developer Playground`** — testeur **MCP JSON-RPC 2.0 en direct** (`POST /api/mcp`, 10 outils dont `get_decision_inbox`, `run_devils_advocate`, `scan_import_file` avec payload EICAR pré-rempli) + **tutoriels pas-à-pas copiables** pour **Claude Desktop / Claude Code**, **ChatGPT Connectors**, **Gemini CLI / Google Antigravity** et **Cursor / FastMCP CLI**.
- `make check` → garde-fou repo (fichiers `<= 500` lignes, `0` secret client, skills vérifiés).
- `make finops` → audit **FinOps IA (`F1..F5`)**, projections `1k / 10k / 100k` (`sqlite-vec`, `Cloudflare Vectorize`, `Databricks Lakebase`) et **seuils d'alertes coûts Databricks (`$10 / $25 / $50/j`)**.
- `make test-backend` → tests métier `pytest` (Layer 0, EICAR/CSV, RICE/MoSCoW 60 %, Avocat du diable, DoR, MCP `/mcp` & `/api/mcp`).
- `cd client && pnpm test` → tests `Vitest` (Zod `UIPatch`, `✨ Smart Filters`, `AiSparkleBadge`, `DecisionInboxView`, `DeveloperPlaygroundView`).
- `uv run fastmcp list http://127.0.0.1:8000/mcp` → preuve live des outils MCP natifs FastAPI `0.170.9`.
- `make benchmark` / [`evals/results/benchmark_report.json`](../evals/results/benchmark_report.json) & logs MLflow locaux (*PO-Edit Diffs*).

---

### Piège Jury #1 — « Comment osez-vous estimer un Effort sans les développeurs ? Ne cassez-vous pas le contrat Produit / Tech ? »
**Réponse directe** : Justement, **PulsePO protège explicitement ce contrat** au lieu de le masquer.
1. Toute estimation initiale porte le drapeau backend **`effort_validated_by_dev: false`** et s'affiche avec le badge ambre **`✨ Hypothèse IA · À valider par Dev`** — jamais comme une vérité gravée dans le marbre.
2. Le filtre proactif **`✨ Effort IA non validé par Dev`** permet au PO d'isoler en 1 clic les sujets prioritaires à chiffrer avec le Tech Lead avant tout engagement.
3. Dans l'**Avocat du diable**, le test de sensibilité *What-If* montre immédiatement le point de bascule (*« si le Dev estime finalement 5 au lieu de 3, ce sujet passe du rang #1 au rang #3 »*), et le **panneau DoR** génère les questions techniques ouvertes pour le *Refinement*.

### Piège Jury #2 — « Et si un très gros client Enterprise exige une feature classée Won't Have ou hors sprint ? »
**Réponse directe** : PulsePO refuse le faux dilemme entre rigidité algorithmique et capitulation commerciale :
1. Si la demande touche à la **sécurité, conformité RGPD ou churn critique**, notre garde-fou **`PO-I08`** et l'*Avocat du diable* empêchent déjà qu'elle soit classée `Won't Have` par biais RICE.
2. Si le PO décide malgré tout de promouvoir une demande en `Must`, le moteur calcule immédiatement le **coût d'opportunité explicite** sur la règle DSDM **`Must ≤ 60 %`** : *« Faire entrer X (8 pts) porte vos Must à 67 % — pour protéger le sprint, "Exports PDF" (5 pts) doit basculer en Should. »*
3. Le PO valide explicitement cet arbitrage (journalisé, réversible, **zéro écriture silencieuse**) et repart en comité avec un échange transparent et chiffré face au VP Sales.

### Piège Jury #3 — « Pourquoi utiliser un LLM si RICE est déterministe ? Et pourquoi ajouter des Decision Models au lieu d'un seul gros LLM partout ? »
**Réponse directe** :
1. **Pourquoi un LLM si RICE est déterministe ?** Parce que le code Python est parfait pour calculer `(R×I×C)/E` et vérifier `Must ≤ 60 %` (`0 $`, `0` hallucination), mais incapable de lire 50 emails nuancés en français/anglais, de repérer une contradiction Enterprise vs SMB, ou de rédiger une User Story INVEST + 3 Gherkin + questions DoR. Chacun reste sur sa zone de force.
2. **Pourquoi les Decision Models System-1 sont *plus simples* qu'un gros LLM partout ?** *« La simplicité n'est pas de mettre un LLM partout, c'est d'utiliser le bon outil au bon niveau d'incertitude. »* Avec un gros LLM généraliste pour le triage, on passe des semaines en *prompt engineering* fragile pour tenter d'obtenir des probabilités fiables — et sur notre benchmark `N=24`, un LLM génératif nu (`qwen3.5:9b`) reste à **`62,5 %` joint et `ECE = 0,3417`**. Un modèle décisionnel System-1 (`Jev 1.16` à **`180 ms` / `$0.0094/1k`** ou `Nemotron 8B` open-weight à **`ECE 0,0230`**) remplace des centaines de lignes de prompts par un appel calibré natif, puis n'escalade vers `Gemini Decision 2` (`95,8 %`) que sur les ~15–20 % de cas critiques (coût mixte `~ $0.012–$0.014/1k`).

---

### Q4. « Comment évitez-vous la fatigue d'alertes avec votre Boîte de décisions proactive ? »
**Réponse** : Par un **Interrupt Budget** en 3 niveaux (Niveau 1 **Silencieux** absorbant > 80 % du bruit, Niveau 2 **Digest matinal** de 3–5 cartes, Niveau 3 **Alerte critique plafonnée à 1 / jour**) + un **cooldown de 72 h** sur tout report + l'enregistrement structuré des motifs de rejet pour calibrer les seuils.

### Q5. « Les `✨ Filtres IA` peuvent-ils halluciner ou cacher des feedbacks importants ? »
**Réponse** : Non, par construction. L'IA ne produit jamais une liste filtrée : elle émet un objet structuré **Zod `FilterPredicate`** (champs et opérateurs fermés, zéro SQL/JS brut) affiché clairement sous forme de puces modifiables et annulables en 1 clic (`Quick-Undo < 5 s`). L'exécution du filtrage et les comptages sont **100 % déterministes** dans TanStack Table / SQLite FTS5.

### Q6. « Comment gérez-vous la sécurité des fichiers importés et les prompt injections ? »
**Réponse** : Défense en profondeur sur **3 couches** : (1) **Scanner antivirus pré-import 5 couches** (magic bytes, signature EICAR, détection de scripts, neutralisation OWASP CSV/DDE `=CMD|...`, ClamAV `INSTREAM` + WAF Cloudflare) ; (2) **Layer 0 anti-injection & masquage PII** avant tout appel IA ; (3) **séparation des privilèges** : aucun texte client ne peut modifier le scoring Tier 0 ni muter le backlog sans clic explicite du PO.

### Q7. « Comment garantissez-vous la souveraineté RGPD pour un client Enterprise européen ? »
**Réponse** : Mode **local-first souverain** par défaut (SQLite + Ollama local = `0` octet sorti) et, à l'échelle Enterprise, **Cascade Souveraine** avec **`nvidia/nemotron-3.5-decision-8b`** (Open-Weight auto-hébergeable en VPC UE, ECE `0.0230`) + **`google/gemma-4-26b-a4b-it`** / **`qwen3`** en génération, avec pseudonymisation PII avant toute éventuelle escalade externe.

### Q8. « Pourquoi FastAPI MCP natif (`app.mcp()`) + Cloudflare Durable Objects, et comment passez-vous en production Entreprise sans exploser les coûts ? »
**Réponse** : Proportionnalité assumée sur **3 paliers** sans réécrire une ligne métier ([architecture-comparison-and-production-setup.md](./architecture-comparison-and-production-setup.md)) :
1. **Local (`SQLite + sqlite-vec`)** puis **Edge (`Cloudflare Durable Objects + Vectorize`, `$0` egress, `384` dims)** pour la démo mondiale `edc-thiga.pages.dev`, avec **Developer Playground MCP** discret pour connecter Claude, ChatGPT, Gemini, Antigravity ou Cursor en 2 minutes.
2. **Entreprise (`Databricks Lakebase · PostgreSQL + pgvector`)** : **Zero-ETL**, **Unity Catalog**, ***Scale-to-Zero***, **MLflow Managed** et portabilité Postgres standard sans lock-in (le self-hosted n'est gardé que pour l'*air-gapped*).
3. **Garde-fous FinOps natifs (`make finops`, règles `F1..F5`)** + **alertes coûts journaliers Databricks** (`system.billing.usage` : `$10/j Warning`, `$25/j Cascade Tier 1`, `$50/j Circuit-Breaker`) + plafond quotidien sur la clé OpenRouter.

### Q9. « Comment prouvez-vous que l'outil s'améliore vraiment dans le temps sans dériver ? »
**Réponse** : Par la séparation hermétique **Surface Mutable** (prompts, seuils de calibration/proactivité, futurs LoRA) vs **Oracles Immuables** (`PO-I01..PO-I10`, holdout scellé Jaccard `≤ 0,45`, scanner EICAR/CSV, `42` pytest + `20` Vitest). Les **PO-Edit Diffs** et rejets d'alertes sont journalisés localement au format **MLflow** pour recalibrer hors-ligne — zéro auto-modification silencieuse en production.

### Q10. « Avec 2 semaines de plus sur ce projet, quelle serait votre priorité n°1 ? »
**Réponse** : Brancher les connecteurs OAuth en mode **Draft-Only** (Zendesk/Intercom/Slack en entrée, Jira/Linear en sortie) sur un pilote de 2 sprints avec de vrais POs, afin de mesurer en conditions réelles nos **Cercles 2 et 3** (`Quick-Undo < 5 s`, conversion `Filtre → Action`, `PO-Edit Distance` et baisse du `DoR Rejection Rate`).

### Q11. « Comment votre approche proactive évolue-t-elle après la livraison, s'adapte-t-elle à un produit interne (hors SaaS B2B) et reste-t-elle activable par module ? »
**Réponse** ([proactive-roadmap-and-feature-modules.md](./proactive-roadmap-and-feature-modules.md)) :
1. **5 capacités proactives V2.1** (toujours sous *Interrupt Budget* et sans écriture silencieuse) : **Boucle Post-Livraison (*Product Intelligence Loop* `J+0 → J+21/30`)** mesurant la baisse réelle des irritants vs l'hypothèse RICE initiale, **Radar Pré-Renouvellement CRM (`J-90/60/30`)**, **Hygiène *Backlog Rot* (`> 90 j`)**, **Détection de Dérive Stratégique (*Memory Drift `±15 %`*)** et **Briefs Pré-Cérémonies automatiques** (*Refinement / Review*).
2. **Modèle de valeur adaptable** : l'ARR est dédupliqué par **compte client distinct** (`compute_distinct_at_risk_arr`), mais l'unité de valeur est configurable (`arr_eur` en SaaS B2B, `hours_saved_qtr` / `cost_avoided_eur` sur un produit interne) avec option de suivi justificatif **R&D CIR (30 %) / CII (20 %)**.
3. **Package réutilisable `packages/feature-modules`** : activation/désactivation par *feature flags* sur un schéma partagé (`module-flags.schema.json`), composants `<ModuleGate>` / `useFeatureModule` (React/Worker) + `require_module` (FastAPI) compatibles **OpenFeature / Cloudflare Flagship** et réutilisables dans d'autres projets.
