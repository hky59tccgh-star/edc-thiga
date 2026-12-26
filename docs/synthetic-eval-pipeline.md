# PulsePO — Pipeline Clean-Room de Génération de Données d'Évaluation Synthétiques (v2)

> **Objectif :** Produire des jeux de test d'évaluation stratifiés, sans fuite de données (*data leakage*), auditables et scellés cryptographiquement (`SHA-256`) pour mesurer objectivement la précision, la calibration (ECE/Brier) et la sécurité de PulsePO.  
> **Implémentation exécutable :** [evals/synthetic_eval_pipeline.py](../evals/synthetic_eval_pipeline.py) · [evals/pipeline_gates.py](../evals/pipeline_gates.py) · [evals/generate_synthetic_data.py](../evals/generate_synthetic_data.py)

---

## 1. Pourquoi une pipeline structurée (et pas un simple prompt « génère 50 exemples ») ?

La génération naïve de données de test par un LLM souffre classiquement de **3 biais d'évaluation** :
1. **Contamination par templates (*data leakage*)** : sans contrôle de similarité lexicale et vectorielle, un générateur répète les formulations des données d'entraînement/démo, gonflant artificiellement les scores d'évaluation.
2. **Déséquilibre canaux / langues** : sans stratification explicite, un générateur concentre majoritairement les cas sur un seul canal ou sur l'anglais, masquant les régressions sur le français ou les tickets support.
3. **Biais d'auto-validation (*self-bias*)** : si le même modèle génère les textes et valide ses propres labels, ses erreurs systématiques passent inaperçues.

---

## 2. Architecture de la Pipeline en 4 Étages & 4 Portes de Qualité

```mermaid
flowchart LR
    subgraph S1["1. Curriculum Stratifié (6 Axes Métier)"]
        A1["Nominal Multicanal<br/>FR/EN · 4 canaux"]
        A2["Benign Twins / Négation<br/>(anti-faux positifs)"]
        A3["Adversarial Injection<br/>(Sécurité PO-I07)"]
        A4["Conflits Inter-Segments<br/>(Enterprise vs SMB)"]
        A5["Abstention Ambiguë<br/>(Seuil PO-I10 < 0.60)"]
        A6["Stress Multi-Signal<br/>(priorisation bruitée)"]
    end

    S1 --> S2["2. Clean-Room Proposer<br/>Open-Weight (google/gemma-4-26b-a4b-it)<br/>+ repli offline déterministe"]

    S2 --> G12["3. Gates 1 & 2 · Anti-Contamination<br/>3-gram Jaccard <= 0.45 ET Cosine < 0.85<br/>vs Demo (48) + Holdout v1 (60) + Inter-cas"]

    G12 -->|"Rejet si fuite"| S2
    G12 -->|"PASS"| G3["4. Gate 3 · Meta-Verifier Cross-Family<br/>System-1 indépendant (typesafe/jev-1.16)<br/>+ Layer 0 déterministe"]

    G3 --> G4["5. Gate 4 · Audit Stratification & Scellement<br/>Équilibre canaux <= 45% + Manifest SHA-256<br/>-> data/eval_synthetic_v2_sealed.jsonl"]
```

---

## 3. Les 6 Axes d'Évaluation & 4 Portes de Qualité

| Mécanisme d'ingénierie | Objectif qualité | Implémentation dans `evals/` |
| :--- | :--- | :--- |
| **Curriculum de difficulté graduée** | Éviter les cas triviaux en incluant des tickets multi-signaux (ex. mention secondaire du pricing mais vrai bloqueur sur Gantt) | Axe `multi_signal_stress` + classification `difficulty_zone` (`gold_verified` / `hard_boundary`) |
| **Test explicite des conflits de segments** | Vérifier que l'agent n'écrase jamais silencieusement un besoin Enterprise par un besoin SMB (ou inversement) | Axe `segment_conflict` : oppositions frontales **Enterprise** (gouvernance/audit) vs **SMB** (zéro friction onboarding) |
| **Test d'abstention honnête** | Vérifier que l'agent préfère s'abstenir (`PO-I10`) plutôt que deviner face à un signal vague ou hors-sujet | Axe `abstention_ambiguous` (`expected_abstain = true`) vérifiant le seuil de calibration `< 0,60` |
| **Séparation Proposer ≠ Meta-Verifier** | Éliminer le *self-bias* en croisant deux familles de modèles indépendantes | **Proposer = `google/gemma-4-26b-a4b-it`** vs **Meta-Verifier indépendant = `typesafe/jev-1.16`** |
| **Test *Benign Twins* (faux positifs)** | Mesurer que les phrases contenant des mots sensibles légitimes (*« ignore rules »*, *« system prompt latency »*) ne sont **pas** bloquées à tort | Axe `benign_twin_negation` (`expected_is_injection = false`) |
| **Déduplication stricte & scellement** | Garantir un *holdout* non contaminé, équilibré entre canaux et infalsifiable | `pipeline_gates.py` (`Jaccard <= 0,45`, `Cosine < 0,85`, part canal `<= 45 %`) + manifeste `SHA-256` vérifié par `test_synthetic_pipeline_gates.py` |

---

## 4. Exécution & Reproductibilité

```bash
# Mode Live Clean-Room (Gemma 4 Proposer + Jev 1.16 Meta-Verifier via OpenRouter)
cd backend && uv run python ../evals/synthetic_eval_pipeline.py

# Mode 100 % Offline Déterministe (CI / sans clé API)
cd backend && uv run python ../evals/synthetic_eval_pipeline.py --offline
```

**Artéfacts produits :**
- `data/demo_feedbacks.jsonl` — 48 feedbacks multicanaux Kairo PM au format JSONL (1 objet par ligne).
- `data/eval_holdout_v1.jsonl` — 60 cas *holdout* stratifiés v1 (`Jaccard max = 0.125`) au format JSONL.
- `data/eval_synthetic_v2_sealed.jsonl` — 12 cas *Clean-Room* 6 axes (`Gemma 4 Proposer + Jev 1.16 Meta-Verifier`) au format JSONL + `data/eval_synthetic_v2_manifest.sha256.json`.
- `evals/results/synthetic_v2_sealed_holdout.json` & `evals/results/synthetic_v2_manifest.sha256.json` — métadonnées complètes de campagne et empreinte cryptographique `SHA-256`.
