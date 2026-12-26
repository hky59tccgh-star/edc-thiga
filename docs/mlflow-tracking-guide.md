# PulsePO — Guide MLflow Tracking (Self-Hosted & Managed Databricks)

> **Implémentation :** [mlflow_telemetry.py](../backend/src/pulsepo/services/mlflow_telemetry.py) · [extra_routes.py](../backend/src/pulsepo/api/extra_routes.py) · [MlflowCollectorCard.tsx](../client/src/components/evals/MlflowCollectorCard.tsx)  
> **Principe clé :** PulsePO communique avec n'importe quel serveur MLflow compatible **MLflow Tracking REST API v2.0** via `httpx` (sans alourdir le runtime avec le SDK complet), tout en maintenant systématiquement un **buffer JSONL local** anonymisé (`PO-I06`) afin de ne jamais perdre une trace ni bloquer l'UX en cas de coupure réseau (timeout court `2,5 s`).

---

## 1. Ce qui est collecté (et anonymisé `PO-I06`)

À chaque événement clé dans PulsePO, le collecteur anonymise les PII/secrets (emails, téléphones, IBAN, clés API) avant d'écrire localement **et** d'envoyer vers MLflow si configuré :

| Flux collecté | Fichier local JSONL | Runs MLflow créés | Usage ultérieur (Thiga) |
| :--- | :--- | :--- | :--- |
| **Interactions live** (triage, User Stories, Copilote, HITL) | `data/mlflow_traces/interactions.jsonl` | `live-<interaction_type>` (`latency_ms`, `estimated_cost_usd`, `confidence`, `invariants_passed`) | Monitoring FinOps, dérive de latence & calibration |
| **Benchmarks & Évals** (`POST /api/mlflow/sync-benchmarks`) | `data/mlflow_traces/evaluations.jsonl` | `eval-<benchmark>-<model>` (`joint_accuracy`, `ece`, `injection_defense_rate`, `cost_per_1k_usd`) | Comparaison de modèles & non-régression avant PR |
| **Paires DPO / SFT** (*PO-Edit Diffs* validés) | `data/mlflow_traces/thiga_finetune_dpo.jsonl` | `hitl-dpo-<target_type>` (`chosen` vs `rejected`, `provenance`) | Fine-tuning LoRA/DPO de modèles open-weights (`Qwen3.5`, `Gemma 4`) |

---

## 2. Mode 0 (Défaut) — Buffer Local JSONL (zéro configuration)

Sans aucune variable `MLFLOW_TRACKING_URI`, PulsePO fonctionne 100 % hors ligne :
- `GET /api/mlflow/status` retourne `backend_mode: "local_jsonl_buffer"`.
- Les traces restent dans `data/mlflow_traces/` (dossier ignoré par Git) et les paires DPO sont téléchargeables en 1 clic depuis l'onglet **5. Lab Eval** (`GET /api/mlflow/export-finetune`).

---

## 3. Option A — MLflow Self-Hosted (Souverain / On-Premise / Docker)

Idéal pour un environnement **100 % souverain RGPD**, un laptop de démo ou une VM/cluster Kubernetes interne.

### 3.1 Démarrage rapide en local (développement / démo)

```bash
# Terminal 1 — Lancer un serveur MLflow local avec stockage SQLite dédié
uvx mlflow server \
  --backend-store-uri sqlite:///mlflow_tracking.db \
  --default-artifact-root ./mlartifacts \
  --host 127.0.0.1 \
  --port 5000
```

Dans `.env` à la racine du dépôt :
```dotenv
MLFLOW_TRACKING_URI=http://127.0.0.1:5000
MLFLOW_EXPERIMENT_NAME=pulsepo-thiga-agents
# Optionnel si le serveur MLflow utilise Basic Auth (--app-name basic-auth) :
MLFLOW_TRACKING_USERNAME=
MLFLOW_TRACKING_PASSWORD=
# Ou si protégé par un reverse-proxy avec Bearer token :
MLFLOW_TRACKING_TOKEN=
```

### 3.2 Déploiement Self-Hosted en production (Docker / VM)

Pour une équipe de 5 à 50 Product Owners :
1. **Base de métadonnées** : PostgreSQL (`--backend-store-uri postgresql://user:pass@postgres:5432/mlflow`).
2. **Stockage d'artefacts** : bucket S3 / MinIO / Cloudflare R2 (`--default-artifact-root s3://pulsepo-mlflow-artifacts`).
3. **Sécurité réseau** : placer MLflow derrière un reverse-proxy TLS (Nginx / Caddy / Cloudflare Access) et activer `--app-name basic-auth` (ou Bearer OIDC).
4. **Configuration PulsePO** :
   ```dotenv
   MLFLOW_TRACKING_URI=https://mlflow.interne.entreprise.fr
   MLFLOW_EXPERIMENT_NAME=pulsepo-prod
   MLFLOW_TRACKING_USERNAME=pulsepo-service
   MLFLOW_TRACKING_PASSWORD=<mot-de-passe-fort>
   ```
5. Vérifier dans `GET /api/mlflow/status` : `configured: true`, `backend_mode: "self_hosted_mlflow"`.

---

## 4. Option B — Managed MLflow sur Databricks

Idéal si l'organisation dispose déjà d'un workspace **Databricks** (AWS, Azure ou GCP) et souhaite centraliser le tracking, la gouvernance Unity Catalog et les jobs de fine-tuning GPU au même endroit.

### 4.1 Prérequis côté Databricks
1. Récupérer l'URL du workspace (ex. `https://dbc-xxxxxxxx-xxxx.cloud.databricks.com` ou `https://adb-xxxxxxxx.azuredatabricks.net`).
2. Générer un jeton d'accès :
   - **Développement / Pilote** : *Personal Access Token (PAT)* dans *User Settings → Developer → Access tokens*.
   - **Production recommandée** : *Service Principal* Databricks + jeton OAuth M2M à durée de vie courte.
3. Choisir le chemin d'expérience dans le workspace (obligatoirement un chemin absolu Databricks) :
   - Partagé équipe : `/Shared/pulsepo-thiga-agents` (le dossier `/Shared` existe par défaut), ou
   - Personnel : `/Users/<votre-email>/pulsepo-thiga-agents`.

### 4.2 Configuration `.env` (2 syntaxes supportées)

**Syntaxe standard Databricks (recommandée) :**
```dotenv
MLFLOW_TRACKING_URI=databricks
DATABRICKS_HOST=https://dbc-xxxxxxxx-xxxx.cloud.databricks.com
DATABRICKS_TOKEN=dapi...
MLFLOW_EXPERIMENT_NAME=/Shared/pulsepo-thiga-agents
# Optionnel : renseigner MLFLOW_EXPERIMENT_ID si l'expérience existe déjà
MLFLOW_EXPERIMENT_ID=
```

**Syntaxe directe par URL :**
```dotenv
MLFLOW_TRACKING_URI=https://dbc-xxxxxxxx-xxxx.cloud.databricks.com
MLFLOW_TRACKING_TOKEN=dapi...
MLFLOW_EXPERIMENT_NAME=/Shared/pulsepo-thiga-agents
```

> **Sécurité :** `DATABRICKS_TOKEN`, `MLFLOW_TRACKING_TOKEN` et `MLFLOW_TRACKING_PASSWORD` restent **strictement côté backend** (vérifié automatiquement par `scripts/check_repo.py`). Ils ne sont jamais exposés dans `/api/mlflow/status` ni dans le bundle `client/`.

### 4.3 Comment fonctionne l'envoi REST vers Databricks
PulsePO appelle directement l'API officielle Databricks Managed MLflow :
- `GET {DATABRICKS_HOST}/api/2.0/mlflow/experiments/get-by-name` (ou `create` si absente),
- `POST {DATABRICKS_HOST}/api/2.0/mlflow/runs/create`,
- `POST {DATABRICKS_HOST}/api/2.0/mlflow/runs/log-batch` (métriques + paramètres),
- `POST {DATABRICKS_HOST}/api/2.0/mlflow/runs/update` (`status: FINISHED`),
avec l'en-tête `Authorization: Bearer <DATABRICKS_TOKEN>`.

---

## 5. Vérifier la connexion & synchroniser les benchmarks

Une fois `.env` configuré et le backend redémarré (`make dev-backend`) :

```bash
# 1. Vérifier le mode détecté (self_hosted_mlflow ou databricks_managed_mlflow)
curl -s http://127.0.0.1:8000/api/mlflow/status

# 2. Pousser les benchmarks existants (Ollama + OpenRouter live) vers MLflow
curl -s -X POST http://127.0.0.1:8000/api/mlflow/sync-benchmarks

# 3. Exporter les paires DPO anonymisées pour un job de fine-tuning LoRA/DPO
curl -s http://127.0.0.1:8000/api/mlflow/export-finetune -o thiga_finetune_dpo.jsonl
```

Ou directement depuis l'interface WebApp : onglet **5. Lab Eval** → carte **Collecte MLflow & Fine-Tuning** → bouton **Sync Benchmarks → MLflow**.

---

## 6. Arbitrage : Self-Hosted vs Managed Databricks

| Critère | MLflow Self-Hosted | Managed MLflow sur Databricks |
| :--- | :--- | :--- |
| **Coût infrastructure** | Quasi nul (SQLite/Postgres + VM existante) | Inclus dans la plateforme Databricks existante |
| **Souveraineté / On-Premise** | **Totale** (réseau interne / air-gapped possible) | Cloud managé (AWS / Azure / GCP, VPC peering possible) |
| **Maintenance** | À opérer (sauvegardes DB, upgrades, auth) | **Zéro maintenance** (HA, RBAC, audit logs managés) |
| **Pipeline Fine-Tuning LoRA/DPO** | À relier à un serveur GPU / Hugging Face | **Natif** : import `thiga_finetune_dpo.jsonl` dans Unity Catalog Volume → Job GPU Fine-Tuning → Model Registry |
| **Recommandation PulsePO** | Pilote local / client à forte exigence souveraine on-prem | Scale multi-squads pour un client déjà équipé Databricks |
