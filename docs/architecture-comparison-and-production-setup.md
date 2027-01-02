# PulsePO v2 — Comparatif d'Architectures Data & Vecteurs, Setup Plug-and-Play Production & Alertes Coûts FinOps

- **Statut :** Guide d'architecture & d'exploitation Production (PulsePO v2)
- **Date :** 2027-01-02
- **Périmètre :** Trajectoire de montée en charge en **3 paliers** (*Local* → *Cloudflare Edge* → *Production Entreprise Databricks Lakebase*), arbitrage **Lakebase vs Self-Hosted**, **Setup Plug-and-Play** et gouvernance **FinOps (`ai-finops-cost-guard`, `make finops`)**.
- **Liens :** [ADR-010](./adr/ADR-010-proactive-decision-inbox-and-fastapi-mcp.md) · [Filtres IA & Modèles Décisionnels](./decision-models-end-to-end.md) · [Guide MLflow](./mlflow-tracking-guide.md) · [Déploiement Cloudflare](./cloudflare-deployment.md)

---

## 1. Principe directeur : 3 paliers proportionnés sans réécriture métier

PulsePO adopte une architecture hexagonale découplant les **services métier PO** (ingestion Layer 0, scoring RICE/MoSCoW ≤ 60 %, Proactive Worker, Avocat du diable, DoR) de la **couche de persistance et de recherche vectorielle**. Le même produit évolue en **3 paliers progressifs** selon la taille de l'organisation :

```mermaid
flowchart LR
    P1["Palier 1 · Local-First\nSQLite WAL + FTS5 + sqlite-vec\n0 $/mois · 1–5 POs · Démo & Pilote"] --> P2["Palier 2 · Cloudflare Edge\nDurable Objects SQLite + Vectorize\n0 $–15 $/mois · Global · edc-thiga.pages.dev"]
    P2 --> P3["Palier 3 · Production Entreprise\nDatabricks Lakebase (PostgreSQL + pgvector)\nScale-to-Zero · Unity Catalog · MLflow Managed"]
    P3 -.->|"Cas particulier : Air-Gapped / OIV"| P4["Option Self-Hosted\nPostgreSQL + pgvector / Qdrant / FAISS / Milvus\nSouveraineté réseau fermée (Ops à charge)"]
```

---

## 2. Comparatif complet des 4 architectures Data & Vecteurs

### 2.1 Matrice comparative (Coût, Ops, Gouvernance, Souveraineté & Usages Interne / SaaS Externe)

| Critère | **1. Local (`SQLite FTS5 + sqlite-vec`)** | **2. Edge (`Cloudflare DO + Vectorize`)** | **3. Entreprise (`Databricks Lakebase · pgvector`)** | **4. Self-Hosted (`Postgres/FAISS/Qdrant/Milvus`)** |
| :--- | :--- | :--- | :--- | :--- |
| **Recherche texte + vecteurs** | `FTS5` + `sqlite-vec` (`384` dims) | SQLite DO + **Cloudflare Vectorize** | **`lakebase_vector` (`pgvector`) + `lakebase_text` (`tsvector`)** | `pgvector` ou cluster dédié (`Qdrant`/`Milvus`/`FAISS`) |
| **Tarification officielle / Coût mensuel** | **`0 $`** *(100k docs 384d ≈ 146 Mo RAM)* | **Free** : `5M` dims requêtées / `30M` dims stockées (`0 $`)<br>**Paid** : **`$0.01/M`** dims requêtées · **`$0.05/100M`** dims stockées · **`0 $` egress** | **Serverless *Scale-to-Zero*** (~`$0–$15/mois` à 1k, `$15–$45` à 10k, `$45–$120` à 100k feedbacks, facturé à l'activité réelle) | Serveurs permanents 24/7 (`$80–$400+/mois` HA + temps SRE/DBA) |
| **Multi-tenant & Isolation** | Mono-instance locale | 1 Durable Object isolé par tenant | **Natif** : `organization_id` + RLS Postgres + **Unity Catalog** | À implémenter & maintenir manuellement |
| **Zero-ETL Analytics / IA** | Export manuel | Export API / R2 | **Zero-ETL natif** entre tables opérationnelles Lakebase et tables analytiques Delta / Lakehouse | Pipelines ETL/CDC (Debezium/Airbyte) à opérer |
| **MLflow & Fine-Tuning** | Buffer JSONL local | Buffer Edge / webhook | **MLflow Managed intégré** (traces, Prompt Registry, *PO-Edit Diffs* → jobs GPU LoRA/DPO) | Serveur MLflow + stockage S3/MinIO + GPU à opérer |
| **Portabilité / Lock-in** | Standard SQLite | APIs Workers/Vectorize | **Protocole PostgreSQL standard (`psycopg` / SQL + `pgvector`) — zéro lock-in applicatif** | Standard open-source mais coût d'exploitation élevé |
| **Cible idéale** | Pilote 1 PO, confidentialité laptop, démo 30 min | Startup SaaS agile, démo mondiale (`edc-thiga.pages.dev`) | **Production multi-squads interne ET SaaS client externe multi-tenants** | Réseau **air-gapped**, défense/OIV, on-premise strict sans cloud |

### 2.2 Impact concret du dimensionnement vectoriel : `384` dims vs `1536` dims (Règle FinOps `F5`)

Choisir un modèle d'embedding compact à **`384` dimensions** (ex. `bge-small` / `e5-small` / `all-MiniLM`) plutôt que `1536` dimensions divise par **4** le stockage, la RAM et la facturation par dimension sur Cloudflare Vectorize :

| Volume de feedbacks | Dimensions stockées (`384d` vs `1536d`) | Cloudflare Vectorize `384d` *(4 requêtes/doc/mois)* | Cloudflare Vectorize `1536d` *(4 requêtes/doc/mois)* | Stockage local `sqlite-vec` (`384d`, float32) |
| :---: | :---: | :---: | :---: | :---: |
| **1 000** | `0,38 M` vs `1,54 M` | **`$0,00` (Free tier)** | `$0,06 / mois` | `1,5 Mo` (`$0`) |
| **10 000** | `3,84 M` vs `15,36 M` | **`$0,16 / mois`** | `$0,62 / mois` | `14,6 Mo` (`$0`) |
| **100 000** | `38,4 M` vs `153,6 M` | **`$1,56 / mois`** *(0 $ egress)* | `$6,22 / mois` *(0 $ egress)* | `146,5 Mo` (`$0`) |

### 2.3 Pourquoi Databricks Lakebase surclasse le Self-Hosted pour usages internes & SaaS externes

Pour une entreprise SaaS déployant PulsePO soit **en outil interne multi-squads**, soit **en module SaaS externe multi-tenants** pour ses propres clients (*Horizon 2* de l'[ADR-007](./adr/ADR-007-ux-adoption-vues-decisionnelles-et-perimetre-saas.md)), **Databricks Lakebase** (PostgreSQL managé serverless + `pgvector` / `lakebase_vector` + `lakebase_text`) l'emporte sur un cluster self-hosted (`Postgres/FAISS/Qdrant/Milvus`) sur **six axes décisifs** :

1. **Zero-ETL opérationnel ↔ analytique** : les décisions PO, *PO-Edit Diffs*, scores RICE et signaux de churn écrits en temps réel dans Lakebase alimentent sans pipeline fragile les tableaux de bord COMEX et le harnais d'évaluation dans le Lakehouse.
2. **Gouvernance unifiée Unity Catalog** : lignage de bout en bout, politiques de masquage PII (`PO-I06`), RBAC granulaire par squad ou par tenant client et journaux d'audit prêts pour SOC2 / ISO 27001.
3. ***Scale-to-Zero* natif** : un cockpit Product Owner connaît des pics en matinée et lors des *Sprint Refinements*, mais tourne à vide la nuit et le week-end. *Scale-to-Zero* élimine la facturation inactive là où un cluster Qdrant/Milvus/Postgres HA tourne 24/7.
4. **Synergie directe avec MLflow Managed** : le même workspace héberge le tracking des traces, le Prompt Registry (`@staging → @production`), les benchmarks `N=24`/`N=60` et les jobs GPU LoRA/DPO consommant `thiga_finetune_dpo.jsonl`.
5. **TCO total inférieur** : zéro astreinte DBA/SRE pour les sauvegardes PITR, réplications multi-AZ, montées de version `pgvector` et patches sécurité.
6. **Portabilité PostgreSQL standard sans lock-in** : l'application dialogue via SQL standard + `pgvector` (`psycopg` / `asyncpg`). En cas de sortie vers un autre cloud ou on-premise, aucun code métier n'est à réécrire.

> **Quand le Self-Hosted (`PostgreSQL + pgvector`, `Qdrant`, `FAISS` ou `Milvus`) reste-t-il pertinent ?**  
> Uniquement lorsque le client impose une **contrainte réseau *air-gapped*** (secteur défense, OIV, cloud souverain on-premise sans accès Internet sortant) ou dispose déjà d'une équipe SRE dédiée exploitant un cluster Kubernetes interne avec SLA 24/7.

---

## 3. Setup Plug-and-Play Production (3 modes copiables en 3 étapes)

### Mode 1 — Local-First Souverain (`SQLite WAL/FTS5` + `FastAPI 0.170.9 MCP` + `Ollama`)

```bash
# Étape 1 — Installer les dépendances backend & frontend
make setup

# Étape 2 — Configurer .env (optionnel : 0 clé requise en mode local souverain)
cp .env.example .env

# Étape 3 — Démarrer API + MCP natif (/mcp) et Frontend React 19
make dev-backend   # http://127.0.0.1:8000 (+ MCP Streamable HTTP /mcp)
make dev-frontend  # http://localhost:5173
# Vérification MCP & FinOps :
uv run fastmcp list http://127.0.0.1:8000/mcp && make finops
```

### Mode 2 — Cloudflare Edge Production (`edc-thiga` : Pages + Worker Durable Objects + Vectorize)

```bash
# Étape 1 — Construire et déployer le Worker API + Durable Objects SQLite
cd worker && pnpm install && pnpm typecheck && cf deploy

# Étape 2 — Injecter les secrets chiffrés côté Worker uniquement (jamais dans client/)
npx wrangler secret put OPENROUTER_API_KEY
npx wrangler secret put PULSEPO_MCP_TOKEN

# Étape 3 — Construire et déployer le frontend React 19 sur Cloudflare Pages
cd ../client && pnpm install && pnpm build
npx wrangler pages deploy dist --project-name edc-thiga
```

### Mode 3 — Production Entreprise (`Databricks Lakebase pgvector` + `MLflow Managed`)

```bash
# Étape 1 — Provisionner l'instance Lakebase serverless (Scale-to-Zero + pgvector)
databricks database create-database-instance pulsepo-prod \
  --capacity CU_1 --retention-window-days 7

# Étape 2 — Renseigner la connexion Postgres standard & MLflow Managed dans .env (backend uniquement)
cat <<'EOF' >> .env
DATABASE_URL=postgresql://<service-principal>@<lakebase-host>:5432/pulsepo?sslmode=require
VECTOR_STORE_BACKEND=lakebase_vector
VECTOR_DIMENSIONS=384
MLFLOW_TRACKING_URI=databricks
DATABRICKS_HOST=https://<workspace>.cloud.databricks.com
DATABRICKS_TOKEN=<oauth-or-pat-backend-only>
MLFLOW_EXPERIMENT_NAME=/Shared/pulsepo-thiga-agents
EOF

# Étape 3 — Appliquer les extensions pgvector/tsvector, démarrer l'API et vérifier FinOps
psql "$DATABASE_URL" -c "CREATE EXTENSION IF NOT EXISTS vector;"
cd backend && uv run uvicorn pulsepo.api.app:app --host 0.0.0.0 --port 8000
make finops
```

---

## 4. Recommandation Setup Alertes Coûts Databricks par Seuils Journaliers

La gouvernance FinOps de PulsePO repose sur un double filet de sécurité : **les alertes natives Databricks** (compute Lakebase, jobs MLflow/GPU) et **le plafond quotidien OpenRouter** (inférence API), audités en continu par le skill `ai-finops-cost-guard` (`make finops`).

### 4.1 Attribution via `Databricks Account Budget Policies`
1. Créer une **Budget Policy** dédiée dans la console Databricks Account (`pulsepo-prod-budget`) appliquant automatiquement les tags `app = 'pulsepo'`, `env = 'prod'`, `cost_center = 'product-ops'` sur l'instance Lakebase, le SQL Warehouse et les jobs d'évaluation/fine-tuning.
2. Associer cette policy au *Service Principal* exécutant PulsePO afin qu'aucune dépense non taguée ne puisse passer inaperçue.

### 4.2 Requête SQL de surveillance journalière (`Databricks SQL Alert` sur `system.billing.usage`)

Programmer cette requête en **Databricks SQL Alert** (rafraîchissement toutes les **30 minutes**, envoi Slack + Email FinOps) :

```sql
-- Databricks SQL Alert : Coût journalier PulsePO (UTC) sur system.billing.usage
WITH daily_spend AS (
  SELECT
    DATE(u.usage_date) AS usage_day,
    COALESCE(u.custom_tags['app'], 'untagged') AS app_tag,
    u.billing_origin_product AS product,
    ROUND(SUM(u.usage_quantity * CAST(p.pricing.default AS DOUBLE)), 2) AS daily_usd
  FROM system.billing.usage u
  JOIN system.billing.list_prices p
    ON u.sku_name = p.sku_name
   AND u.cloud = p.cloud
   AND u.usage_end_time >= p.price_start_time
   AND (p.price_end_time IS NULL OR u.usage_end_time < p.price_end_time)
  WHERE u.usage_date = CURRENT_DATE()
    AND u.custom_tags['app'] = 'pulsepo'
  GROUP BY 1, 2, 3
)
SELECT
  usage_day,
  ROUND(SUM(daily_usd), 2) AS total_daily_usd,
  CASE
    WHEN SUM(daily_usd) >= 50 THEN 'CRITIQUE_CIRCUIT_BREAKER'
    WHEN SUM(daily_usd) >= 25 THEN 'ACTION_CASCADE_TIER1'
    WHEN SUM(daily_usd) >= 10 THEN 'WARNING_FINOPS'
    ELSE 'OK'
  END AS alert_level
FROM daily_spend
GROUP BY usage_day;
```

### 4.3 Les 3 paliers d'alertes journaliers & Plafond OpenRouter

| Palier journalier | Condition SQL Alert | Action technique & métier immédiate |
| :---: | :--- | :--- |
| **`$10 / jour` — Warning** | `total_daily_usd >= 10` | Notification Slack `#pulsepo-finops` + email ; exécuter **`make finops`** (`scripts/finops_audit.py`) pour identifier si la dérive vient de Lakebase, d'un pic d'ingestion ou du Tier 2. |
| **`$25 / jour` — Action / Cascade Tier 1** | `total_daily_usd >= 25` | Durcir le routage vers **Cascade Tier 1** (`typesafe/jev-1.16` `$0.0094/1k` ou `nvidia/nemotron-3.5-decision-8b`), relever le seuil d'escalade Tier 2 et prolonger le TTL du **Caching 4 niveaux**. |
| **`$50 / jour` — Critique / Circuit-Breaker** | `total_daily_usd >= 50` | **Circuit-Breaker automatique** : suspension des escalades Tier 2 et des batchs non critiques, maintien **100 % opérationnel du socle déterministe Tier 0** (RICE/MoSCoW 60 %, filtres, scan sécurité) + escalade astreinte. |
| **Plafond quotidien OpenRouter** | Limite configurée sur la clé API dédiée | Fixer un *credit limit* journalier strict côté fournisseur (`$5/j` en pilote, `$15/j` en production) afin de rendre impossible toute facture incontrôlée en cas de boucle client. |
