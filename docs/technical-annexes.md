# PulsePO v2 — Annexes Techniques (Architecture Vulgarisée, Modèle Relationnel & Caching)

> **Public cible** : Jury technique & Produit en session Q&A (10 min) — toutes les informations techniques détaillées (composants, interactions, schéma relationnel exact, stratégie de caching 4 niveaux, sécurité et FinOps) sont regroupées ici et dans les **3 slides d'annexes techniques (`A1..A3`)** du deck complet [pulsepo-thiga-soutenance-slides.pdf](./slides/pulsepo-thiga-soutenance-slides.pdf), laissant le pitch principal centré sur la valeur Product Owner.

---

## Annexe A1 — Diagramme d'Architecture Vulgarisé (Composants & Interactions)

L'objectif architectural de PulsePO est la **simplicité par spécialisation** : chaque composant a une responsabilité unique, un coût borné et un repli déterministe en cas d'indisponibilité d'un modèle externe.

```mermaid
flowchart LR
    subgraph S1["1. Surfaces & Entrées"]
        UI["Cockpit PO React 19\n(4 écrans · Zod GenUI · FR/EN)"]
        MCP["Clients IA externes\n(Claude · ChatGPT · Gemini · Cursor)"]
        IN["Signaux entrants\n(CSV/JSON · Emails · Tickets · Slack)"]
    end

    subgraph S2["2. Sécurité & Hygiène ($0 · < 2 ms)"]
        SCAN["Scanner Antivirus 5 couches\n(Magic bytes · EICAR · XSS · CSV/DDE · ClamAV)"]
        L0["Layer 0 Anti-Injection & PII\n(Feedback = donnée non fiable · PO-I06/07)"]
    end

    subgraph S3["3. Cerveau 3-Tier (Routeur Adaptatif)"]
        T0["Tier 0 · Code Déterministe ($0, < 5 ms)\nRICE · MoSCoW <= 60 % · ARR dédupliqué\nPrédicats Zod · FTS5"]
        T1["Tier 1 · Decision Model System-1 (~180 ms)\nJev 1.16 / Nemotron 8B → Escalade Gemini D2\nScore calibré (ECE) · Abstention < 60 %"]
        T2["Tier 2 · LLM Open-Source (~1 s)\nQwen3.5 / Gemma 4\nRédaction US INVEST, Gherkin, DoR, Avocat"]
    end

    subgraph S4["4. Contrôle & Veille"]
        FW["Pare-feu Invariants PO-I01..PO-I10\nBoucle réparation monotone (max 2 iter)"]
        PW["Proactive Worker · Interrupt Budget\nN1 Silencieux · N2 Briefing · N3 <= 1/j"]
    end

    subgraph S5["5. Données, Mémoire & Observabilité"]
        DB["Persistance & Vecteurs 384d\nLocal SQLite/FTS5 · Edge DO+Vectorize\nProd Databricks Lakebase pgvector"]
        ML["MLflow Tracking & FinOps\nPO-Edit Diffs · Alertes $10/$25/$50/j"]
    end

    IN -->|"① Import / Webhook"| SCAN --> L0
    UI <-->|"② REST JSON typé"| T0
    MCP <-->|"② MCP /mcp (7 natifs) · /api/mcp (10 JSON-RPC)"| T0
    L0 -->|"③ Donnée assainie"| T0
    T0 -->|"④ Cas ambigus / triage"| T1
    T1 -->|"⑤ Synthèse / rédaction"| T2
    T2 -->|"⑥ Contrôle bloquant"| FW
    T0 --> FW
    FW <--> DB
    PW <--> DB
    PW -.->|"Briefing / Alerte (0 écriture silencieuse)"| UI
    FW -.->|"Traces PII-free"| ML
```

### Parcours d'interaction de bout en bout (exemple live `FB-049 · EuroFinances SA`)

```mermaid
sequenceDiagram
    actor PO as Product Owner
    participant IN as Source Email / CSV
    participant SEC as Scanner 5 couches + Layer 0
    participant CORE as Routeur 3-Tier + Pare-feu PO-I01..10
    participant DB as SQLite / Durable Object
    participant PW as Proactive Worker (Interrupt Budget)

    IN->>SEC: ① Réception email EuroFinances SA (215 k€ ARR)
    SEC->>SEC: ② Scan EICAR/DDE + anti-injection + masquage PII (< 2 ms)
    SEC->>CORE: ③ Signal assaini (quarantaine=false)
    CORE->>CORE: ④ Tier 1 classe thème=sso_rbac + churn=true (confiance 0.94)
    CORE->>DB: ⑤ Persiste feedback + index FTS5 + recalcule ARR dédupliqué
    PW->>DB: ⑥ Évalue seuils N1/N2/N3 (cooldown 72 h, max 1 critique/j)
    PW-->>PO: ⑦ Carte sourcée dans Boîte de décisions (aucune mutation backlog)
    PO->>CORE: ⑧ Clic explicite "Approuver" + "Générer la Story"
    CORE->>CORE: ⑨ Tier 2 rédige INVEST/Gherkin/DoR → vérifié PO-I01..10 (max 2 iter)
    CORE->>DB: ⑩ Enregistre décision + US validée + trace MLflow PII-free
```

### Cartographie des composants & responsabilités

| Composant | Implémentation réelle | Protocole / Contrat | Latence cible | Repli en cas de panne |
| :--- | :--- | :--- | :---: | :--- |
| **Interface PO** | `client/` (React 19, `shadcn/Base UI`, Tailwind 4, TanStack Table, Zod GenUI) | HTTPS REST `/api/*` | `< 50 ms` UI | Mode *Bac à sable* & cache client |
| **Backend & MCP Natif** | `backend/` (FastAPI `0.170.9`, `app.mcp()` sur `/mcp`) & `worker/` (CF Worker) | REST JSON + MCP (`7` natifs `/mcp` · `10` JSON-RPC `/api/mcp`) | `< 30 ms` Tier 0 | Fallback déterministe offline |
| **Sécurité pré-import** | `backend/.../file_scanner.py` & `worker/src/file_scanner.ts` | 5 couches (magic bytes, EICAR, XSS, CSV/DDE, ClamAV) | `< 2 ms` | Blocage *fail-closed* immédiat |
| **Moteur de priorisation** | `backend/.../prioritization.py` & `worker/src/engine.ts` | Python / TypeScript pur (`0 $`) | `< 5 ms` | 100 % déterministe local |
| **Modèles Décisionnels (S1)** | `typesafe/jev-1.16` · `nvidia/nemotron-3.5-decision-8b` · `gemini-decision-2` | OpenRouter / Ollama API (backend only) | `180–260 ms` | Classifieur local calibré + abstention `PO-I10` |
| **Générateur US + DoR (S2)** | `story_generator.py` (`Gemma 4` / `Qwen3.5`) + `invariants.py` | Boucle monotone bornée (`max = 2`) | `~1 s` | Gabarit structuré vérifié `10/10` invariants |
| **Modularité Feature Flags** | Blueprint `packages/feature-modules` ([guide](./proactive-roadmap-and-feature-modules.md)) | `module-flags.schema.json` · OpenFeature / CF Flagship | `< 1 ms` | Valeurs par défaut sûres locales |

---

## Annexe A2 — Modèle Relationnel & Trajectoire de Persistance

### Schéma relationnel exact (`backend/src/pulsepo/storage/repository.py`)

La base locale **SQLite en mode WAL** (et sa projection JSON structurée dans le **Cloudflare Durable Object `PulsePOWorkspaceDO`**) s'appuie sur **8 tables** sobres et normalisées par responsabilité :

```mermaid
erDiagram
    feedbacks ||--|| feedbacks_fts : "index_plein_texte_BM25"
    features ||--o{ stories : "formalisee_en"
    features ||--o{ po_feedback_events : "evaluee_par"
    stories ||--o{ po_feedback_events : "corrigee_par_PO"
    memory_constraints ||--o{ memory_proposals : "evolue_via_PO_I09"

    feedbacks {
        TEXT id PK "FB-001.."
        TEXT channel "email | support_ticket | in_app | community"
        TEXT language "fr | en"
        TEXT segment "enterprise | mid_market | smb"
        INTEGER arr_eur "Revenu annuel compte client"
        TEXT company "Cle de deduplication ARR"
        TEXT author_role
        TEXT created_at
        TEXT text "Texte assaini Layer 0"
        TEXT theme "sso_rbac | gantt | perf..."
        TEXT urgency "low | medium | high | critical"
        REAL sentiment_score "-1.0 a +1.0"
        INTEGER churn_risk "0 | 1"
        INTEGER is_injection "0 | 1 (PO-I07)"
        REAL injection_score
        TEXT injection_reason
        INTEGER quarantined "0 | 1"
        REAL decision_confidence "0.0 a 1.0 (PO-I10)"
        TEXT route_tier "tier0_det | tier1_decision_slm | tier2_llm_recursive"
    }

    feedbacks_fts {
        TEXT feedback_id "UNINDEXED -> feedbacks.id"
        TEXT company "FTS5 tokenize"
        TEXT theme "FTS5 tokenize"
        TEXT text "FTS5 BM25 search"
    }

    features {
        TEXT id PK "FEAT-01.."
        TEXT payload "JSON: RICE, WSJF, MoSCoW, ARR dedup, feedback_ids"
    }

    stories {
        TEXT id PK "US-01.."
        TEXT feature_id FK "-> features.id"
        TEXT created_at
        TEXT payload "JSON: INVEST, 3 Gherkin, 4 QA, DoR, invariants"
    }

    memory_constraints {
        TEXT id PK "MEM-01.."
        TEXT tier "turn | sprint | evergreen | inferred"
        TEXT scope "global | enterprise | mid_market | smb"
        TEXT title
        TEXT rule
        TEXT source
        INTEGER confirmed "1 = valide PO (PO-I09)"
        INTEGER active "0 | 1"
        TEXT created_at
    }

    memory_proposals {
        TEXT id PK "PROP-01.."
        TEXT tier
        TEXT scope
        TEXT title
        TEXT rule
        TEXT rationale
        TEXT source_prompt
        TEXT status "pending | approved | rejected"
        TEXT created_at
    }

    po_feedback_events {
        TEXT id PK "EVT-01.."
        TEXT created_at
        TEXT target_type "decision | filter | story | memory"
        TEXT target_id
        TEXT signal_type "approve | edit_diff | quick_undo | reject"
        TEXT rating
        TEXT reason_tag
        TEXT draft_ai
        TEXT accepted_po
        INTEGER pii_redacted "1 = conforme PO-I06"
    }

    app_state {
        TEXT key PK "preset | capacity | interrupt_budget | mode"
        TEXT value "JSON serialise"
    }
```

### Invariants relationnels clés

1. **Déduplication déterministe de l'ARR à risque (`compute_distinct_at_risk_arr`)** : l'agrégation ne fait jamais `SUM(arr_eur)` par ticket ; elle regroupe par `LOWER(TRIM(company))` en excluant `quarantined = 1`, conserve `MAX(arr_eur)` par compte client distinct, puis somme les comptes distincts.
2. **Séparation stricte `memory_proposals` vs `memory_constraints` (`PO-I09`)** : aucune route agentique ne peut faire `INSERT/UPDATE` directement dans `memory_constraints` avec `confirmed = 1` sans transition explicite approuvée par le PO.
3. **Traçabilité DPO sans fuite PII (`po_feedback_events`)** : chaque édition PO (`draft_ai` vs `accepted_po`) ou rejet rapide (`quick_undo`) est anonymisée (`pii_redacted = 1`, `PO-I06`) avant export MLflow / JSONL.
4. **Portabilité vers Production Entreprise (3 paliers)** :
   - **Palier 1 (Local)** : SQLite WAL + `FTS5` + `sqlite-vec` (`384` dims, `0 $`).
   - **Palier 2 (Cloudflare Edge)** : `PulsePOWorkspaceDO` (SQLite isolé par tenant) + **Cloudflare Vectorize** (`384` dims, `$0.01/M` dims, `0 $` egress).
   - **Palier 3 (Databricks Lakebase)** : PostgreSQL managé serverless (*Scale-to-Zero*) avec colonnes `embedding VECTOR(384)` (`pgvector` HNSW), `tsvector` plein texte, `organization_id` + Row-Level Security (RLS) et gouvernance **Unity Catalog**.

---

## Annexe A3 — Stratégie de Caching 4 Niveaux, Sécurité & Gouvernance FinOps

Pour garantir une latence quasi instantanée en démonstration et un coût d'inférence maîtrisé en production, PulsePO combine **4 niveaux de cache complémentaires** :

```mermaid
flowchart TD
    REQ["Requête PO / Signal entrant"] --> L1["L1 · Cache Mémoire / Runtime (< 1 ms · 0 $)\nPrédicats Zod compilés · Presets stratégie · Scores RICE courants"]
    L1 -->|Miss| L2["L2 · Cache Persistant Local / Edge (< 5 ms · 0 $)\nSQLite WAL + FTS5 · Cloudflare Durable Object SQLite"]
    L2 -->|Miss| L3["L3 · Cache Sémantique Vectoriel (384 dims · Cosinus >= 0.92)\nsqlite-vec (Local) · Cloudflare Vectorize (Edge) · Lakebase pgvector (Prod)"]
    L3 -->|Miss| L4["L4 · Prompt Prefix Caching & CDN Edge\nContexte StrategicMemory figé (Provider Cache) + Assets Cloudflare Pages"]
    L4 --> LLM["Inférence Tier 1 (System-1) / Tier 2 (LLM Open-Source)"]
```

| Niveau | Technologie & Emplacement | Données mises en cache | TTL & Invalidation | Impact Coût / Latence |
| :---: | :--- | :--- | :--- | :--- |
| **L1 · Runtime** | Mémoire applicative (`useMemo` client + cache LRU backend/Worker) | Prédicats `✨ Filtres IA` Zod validés, simulations *What-If* RICE/MoSCoW, compteurs d'anomalies | Session / invalidation immédiate sur mutation backlog | **`< 1 ms`** · **`0 $`** |
| **L2 · Persistant** | SQLite WAL + `FTS5` (local) · `PulsePOWorkspaceDO` (Cloudflare) | État workspace complet, clusters, `arr_at_risk_eur` dédupliqué, US générées, traces locales | Persistant jusqu'à nouvel événement (`ingest` / `approve` / `reset`) | **`< 5 ms`** · **`0 $`** |
| **L3 · Sémantique** | `sqlite-vec` (`384d`) · **Cloudflare Vectorize** · **Lakebase `pgvector`** | Empreintes vectorielles des feedbacks & requêtes fréquentes (seuil cosinus `>= 0.92`) | Invalidation par version de taxonomie / `StrategicMemory` | **-60 % à -75 %** d'appels IA sur doublons & reformulations |
| **L4 · Edge & Prompt** | Cloudflare Pages CDN + *Prompt Prefix Caching* (OpenRouter/Ollama) | Bundle statique React/Tailwind + préfixe système & `StrategicMemory` stable sur appels Tier 2 | Hash de build (CDN) · TTL provider (~5–15 min) | **-50 %** sur coût tokens d'entrée Tier 2 |

### Synthèse Sécurité, Conformité & FinOps (Auditable en Q&A)

- **Sécurité pré-import 5 couches** ([file-import-security.md](./file-import-security.md)) : validation magic bytes & taille (`<= 2 Mo`, `MAX_IMPORT_BYTES = 2_000_000`), détection signature **EICAR**, blocage scripts/XSS, neutralisation formules **OWASP CSV/DDE** (`=`, `+`, `-`, `@`), passerelle **ClamAV `INSTREAM`** + WAF Cloudflare.
- **Sécurité LLM & Données** : Layer 0 anti-injection (`PO-I07`, y compris formes vouvoyées FR comme `SYN2-005`), masquage PII (`PO-I06`), zéro secret dans `client/` (vérifié par `make check`), frontière d'authentification explicite sur `/mcp`.
- **Gouvernance FinOps continue (`make finops`, règles `F1..F5`)** ([architecture-comparison-and-production-setup.md](./architecture-comparison-and-production-setup.md)) :
  - `F1` Escalade Tier 2 `<= 25 %` · `F2` Frontière Pareto System-1 (`~$0.012/1k`) · `F3` Cache hit rate · `F4` *Scale-to-Zero* · `F5` Embeddings compacts `384d` (4× moins cher que `1536d`).
  - **Alertes coûts journaliers Databricks (`system.billing.usage`)** : **`$10/j` Warning** (Slack FinOps) → **`$25/j` Action** (forcer Cascade Tier 1 + étendre TTL cache) → **`$50/j` Circuit-Breaker** (couper escalades Tier 2/batch, maintenir Tier 0 déterministe à `0 $`).
