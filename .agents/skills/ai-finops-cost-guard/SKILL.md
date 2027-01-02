---
name: ai-finops-cost-guard
description: Auditer en continu les coûts IA/Cloud de PulsePO (System-1, System-2, Vectorize, Databricks Lakebase), appliquer les 5 règles FinOps F1..F5 et recommander des baisses de coûts sans régression qualité.
---

# AI FinOps & Cost Guard — PulsePO

Utilise ce skill pour auditer les coûts d'inférence IA, de stockage vectoriel et de compute de PulsePO, détecter les dérives budgétaires et proposer des optimisations chiffrées **sans jamais affaiblir les oracles immuables** (`PO-I01..PO-I10`, `ECE <= 0.05`, `100 %` anti-injection).

## Procédure d'audit continu

1. **Exécuter l'audit déterministe local** :
   ```bash
   make finops
   # ou : python3 scripts/finops_audit.py
   ```
2. **Analyser les 4 surfaces de coûts** :
   - **Inférence IA** : part de trafic Tier 0 (`0 $`) vs Tier 1 System-1 (`Jev 1.16` `$0.0094/1k` / `Nemotron 8B` `$0.0184/1k` / escalade `Gemini Decision 2` `$0.0254/1k`) vs Tier 2 LLM (`Gemma 4 26B` `$0.231/1k` / `Qwen3 30B` `$0.331/1k`).
   - **Vecteurs & Recherche** : dimensions stockées & requêtées (`sqlite-vec` local `0 $` vs `Cloudflare Vectorize` Free `5M / 30M` dims vs `Databricks Lakebase pgvector`).
   - **Compute & DB** : appels Worker/Durable Object, réveils proactifs, *Scale-to-Zero* Databricks Lakebase.
   - **Coût par Valeur PO** : coût par User Story validée sans réécriture lourde et coût par Décision approuvée.
3. **Vérifier les 5 règles FinOps (`F1..F5`)** :
   - **F1 · Sur-usage Tier 2 (`> 20 %`)** → rebasculer triage/filtrage sur Cascade System-1 (`-70 % à -90 %`).
   - **F2 · Modèle hors front de Pareto** → préférer `Gemma 4 26B` (`$0.231/1k`, `100 %` entailment) sur des modèles plus chers moins fiables (`-59 %`).
   - **F3 · Appels redondants (`> 15 %`)** → activer le cache exact SQLite `SHA-256` (TTL 7j) + *Prefix Prompt Caching* (`-50 %` input tokens).
   - **F4 · Bruit proactif (`Alert Fatigue > 30 %`)** → relever le seuil déterministe et allonger le cooldown (`72 h -> 120 h`).
   - **F5 · Dimensionnement Vecteurs / Lakebase** → standardiser sur `384` dims (`-75 %` vs `1536` dims) + activer *Scale-to-Zero* hors heures ouvrées (`-60 %` CU).
4. **Configurer / contrôler les alertes journalières Databricks** :
   - **Palier 1 — Warning (`$10 / jour`)** : notification Slack FinOps (`system.billing.usage`).
   - **Palier 2 — Action (`$25 / jour`)** : alerte Lead + bascule automatique vers Cascade System-1 + réduction idle timeout *Scale-to-Zero*.
   - **Palier 3 — Critique (`$50 / jour`)** : circuit-breaker / fallback local calibré (`0 $`) + revue humaine avant reprise.

## Garde-fous obligatoires

- **Zéro optimisation silencieuse** : toute modification de modèle, seuil ou budget passe par une proposition explicite / Pull Request validée par un humain.
- **Zéro régression qualité** : après toute optimisation proposée, exécuter `make check && make test-backend && make test-frontend` pour confirmer que tous les invariants et tests restent 100 % verts.
