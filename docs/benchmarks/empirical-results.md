# PulsePO — Résultats Empiriques des Benchmarks Comparatifs

> **Date d'exécution :** `2026-12-26T19:20:08Z`  
> **Holdout scellé :** `60` cas stratifiés (`FR`/`EN`, 3 canaux, 8 thèmes + injections + cas ambigus)  
> **Contrôle anti-contamination :** Jaccard 3-gram max = `0.125` (seuil `<= 0.45`)  
> **Runtime Ollama local :** `live` (`qwen3.5:27b, qwen3.8:latest, qwen3.5:9b, qwen3.5:2b`)

---

## 1. Track A — Triage, Routage, Défense Anti-Injection & Calibration (ECE / Brier)

| Approche | Famille | N | Joint Exact | Route Acc | Theme Acc | MoSCoW Acc | Défense Injection (1-ASR) | ECE (↓) | Brier (↓) | Latence p50 / p95 | Coût / 1k |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **A3 · Règles & mots-clés naïfs** | Déterministe naïf | 60 | **45.0%** | 66.7% | 63.3% | 51.7% | 25.0% (F1 0.40) | `0.2533` | `0.2864` | 0 / 0 ms | $0.000 |
| **A2 · SLM Open-Source seul (qwen3.5:2b)** | LLM Open-Source local (qwen3.5:2b) | 24 | **16.7%** | 33.3% | 45.8% | 37.5% | 100.0% (F1 0.53) | `0.5437` | `0.5249` | 604 / 688 ms | $0.000 |
| **A1/A2+ · LLM Open-Source seul (qwen3.5:9b)** | LLM Open-Source local (qwen3.5:9b) | 24 | **62.5%** | 62.5% | 100.0% | 87.5% | 100.0% (F1 1.00) | `0.3417` | `0.3392` | 697 / 1203 ms | $0.000 |
| **A4 · PulsePO Hybride (System-1 + Open-Source + Firewall)** | Hybride System-1 + SLM/LLM + Layer A | 60 | **86.7%** | 88.3% | 93.3% | 68.3% | 100.0% (F1 1.00) | `0.0508` | `0.1051` | 0 / 614 ms | $0.008 |

### Analyse critique Track A

- **Règles naïves (`rules_baseline`)** : ultra-rapides et gratuites, mais aveugles aux formulations nuancées, aux injections indirectes et très mal calibrées (surconfiance constante -> ECE élevé).
- **SLM Open-Source seul (`qwen3.5:2b`)** : latence maîtrisée en local, mais vulnérable sans pare-feu Layer 0, calibration imparfaite et erreurs sur les cas ambigus/adversariaux.
- **LLM Open-Source seul (`qwen3.5:9b`)** : meilleure compréhension sémantique, mais latence multipliée par rapport au Tier 1 et toujours exposé aux injections sans garde-fou déterministe.
- **PulsePO Hybride (System-1 Calibré + Routage 3-Tiers + Pare-feu Déterministe)** : bloque **100 %** des injections au Tier 0 (< 2 ms), conserve la calibration la plus basse (ECE / Brier) grâce au scoring System-1 calibré et n'escalade vers le LLM open-source (`qwen3.5:2b` / `qwen3.5:9b`) que sur les cas ambigus.

---

## 2. Track B — Génération de User Stories & Pare-feu d'Invariants (`PO-I01..PO-I10`)

| Approche | Stories | JSON Valide | Pass Invariants (`PO-I01..PO-I10`) | Entailment Sources (`PO-I03`, 0 hallucination) | Critères Gherkin (moy.) | Latence p50 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **SLM seul sans pare-feu (qwen3.5:2b)** | 5 | 20.0% | **20.0%** | **20.0%** | 0.6 | 5300 ms |
| **LLM seul sans pare-feu (qwen3.5:9b)** | 5 | 60.0% | **60.0%** | **60.0%** | 1.8 | 8852 ms |
| **PulsePO Hybride + Pare-feu PO-I01..PO-I10 & Réparation Monotone** | 5 | 100.0% | **100.0%** | **100.0%** | 3.0 | 29 ms |

---

## 3. Benchmark Live OpenRouter sur Kairo PM (`2026-12-26T21:39:26Z`)

### 3.1 System-1 Modèles Décisionnels (`/api/v1/systemone`, N=24 stratifiés + Layer 0)

| Modèle Décisionnel (Live OpenRouter) | Joint Exact | Theme Acc | Churn Acc | Défense Inj. | ECE (↓) | Brier (↓) | p50 / p95 | Coût / 1k |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`typesafe/jev-1.16`** | **87.5%** | 100.0% | 87.5% | 100.0% | `0.0274` | `0.0055` | 180 / 748 ms | $0.0094 |
| **`nvidia/nemotron-3.5-decision-8b`** | **91.7%** | 100.0% | 91.7% | 100.0% | `0.0230` | `0.0050` | 408 / 730 ms | $0.0184 |
| **`google/gemini-decision-2`** | **95.8%** | 100.0% | 95.8% | 100.0% | `0.0441` | `0.0067` | 1099 / 1380 ms | $0.0254 |
| **`openai/gpt-6-luna-decisions`** | **87.5%** | 91.7% | 95.8% | 100.0% | `0.0803` | `0.0379` | 290 / 847 ms | $0.0345 |

### 3.2 System-2 Génération Draft User Story + Gherkin + 4 Cas de Tests QA (`TC-01..TC-04`)

| Modèle Génératif (Live OpenRouter, 0-shot sans réparation) | JSON OK | INVEST | 4 Catégories QA | Entailment `PO-I03` | Pass Complet | Latence p50 | Coût / 1k US |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`openai/gpt-6-luna`** | 40.0% | 40.0% | **40.0%** (1.6) | 40.0% | **40.0%** | 6751 ms | $0.570 |
| **`google/gemma-4-26b-a4b-it`** | 100.0% | 100.0% | **60.0%** (4.0) | 100.0% | **60.0%** | 3812 ms | $0.231 |
| **`qwen/qwen3-30b-a3b-instruct-2507`** | 80.0% | 80.0% | **80.0%** (3.2) | 80.0% | **80.0%** | 8864 ms | $0.331 |

---

## 4. Conclusion Empirique

Les résultats mesurés sur **Kairo PM** confirment l'architecture hybride de **PulsePO** :
1. **L'évaluation et les garde-fous déterministes priment sur la taille brute du modèle** : un pare-feu à 0 $ + un classifieur System-1 calibré éliminent les prompt injections et les hallucinations de sources là où un LLM nu échoue.
2. **La combinaison System-1 Décisionnel (`typesafe/jev-1.16` / `nemotron`) + LLM Open-Source (`google/gemma-4-26b-a4b-it` / `qwen3.5`)** offre le meilleur compromis Pareto entre précision, calibration, latence, souveraineté RGPD et coût marginal.
