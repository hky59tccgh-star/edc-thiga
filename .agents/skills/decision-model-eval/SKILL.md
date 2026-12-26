---
name: decision-model-eval
description: Évaluer, calibrer (ECE, Brier Score, seuil d'abstention) et comparer les modèles décisionnels System-1 (Luna/Nemotron/Jev, SLM 2B) face aux LLMs génératifs.
---

# Skill : Decision Model Evaluation & Calibration

Utiliser ce skill lors de toute modification du routeur 3-Tier, des classifieurs Tier 1, des seuils de confiance (`backend/src/pulsepo/constants/`) ou du harnais `evals/run_benchmark.py`.

## 1. Principe directeur (System-1 vs System-2)

- Les tâches discrètes à fort volume (triage d'intention, urgence, détection de risque churn, pertinence cluster) doivent passer par **Tier 1 (Modèle Décisionnel System-1 / SLM calibré)** en un seul *forward pass* (`choice` / `noul` / `score`), et non par un grand LLM en mode *LLM-as-a-Judge*.
- Une prédiction n'est fiable que si sa probabilité est **calibrée** : une confiance annoncée de `0.80` doit correspondre à ~80 % de précision réelle.

## 2. Métriques obligatoires à mesurer

| Métrique | Définition opérationnelle | Objectif PulsePO |
| :--- | :--- | :--- |
| **F1 / Exactitude** | Qualité de classification sur le dataset stratifié non contaminé | ≥ 0,85 sur tâches routinières |
| **ECE (Expected Calibration Error)** | Écart pondéré entre confiance moyenne et précision empirique par tranche | ≤ 0,08 (System-1 mieux calibré qu'un LLM non calibré) |
| **Brier Score** | Erreur quadratique moyenne sur les probabilités prédites (`0` = parfait) | Minimiser vs baseline LLM |
| **Latence P50 / P95** | Temps par item classifié (ms) | Tier 0 < 5 ms ; Tier 1 < 100 ms ; Tier 2 < 2 s |
| **Taux d'abstention honnête** | Part des cas ambigus où `confidence < 0.60` déclenche `abstain = true` (`PO-I10`) | Abstention concentrée sur les erreurs potentielles |

## 3. Protocole d'exécution

1. Vérifier que les constantes de seuils (`CALIBRATION_ABSTENTION_THRESHOLD = 0.60`, pondérations stratégie) sont centralisées dans `backend/src/pulsepo/constants/`.
2. Générer le jeu stratifié et lancer le benchmark comparatif :
   ```bash
   make benchmark
   ```
3. Analyser les résultats générés dans `docs/benchmarks/empirical-results.md` :
   - Comparer **Tier 0**, **Tier 1 System-1 / SLM** et **Tier 2 LLM** sur exactitude, ECE, Brier, latence et coût estimé.
   - Vérifier que l'escalade vers Tier 2 ou l'abstention améliore strictement la fiabilité globale.
4. Ne jamais sur-ajuster un seuil sur le jeu de démonstration : tout réglage doit être validé sur un split séparé (filtre Jaccard actif).
