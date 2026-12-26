# ADR-008 — Concevoir PulsePO comme un *Self-Improving Agent Harness* (Harnais à 2 Niveaux)

- **Statut :** Accepté (Niveau 1 implémenté · Niveau 2 conçu et préparé par `evals/`)
- **Date :** 2026-12-26
- **Décideur :** Product Builder / FDE Lead
- **Principes :** Séparation surface modifiable / oracles immuables, évaluation anti-contaminée, archive multi-objectifs Pareto, boucle HITL et gouvernance Git PR.
- **Liens :** [Journal de réflexion](../journal-reflexion-produit.md) · [Architecture](../architecture.md) · [ADR-003](./ADR-003-invariants-firewall-monotonic-loop.md) · [ADR-005](./ADR-005-synthetic-evals-calibration-metrics.md)

---

## 1. Différence fondamentale : Agent IA vs *Agent Harness*

On confond souvent « construire un agent » et « construire un harnais » :

| Dimension | Simple Agent IA (Prompt + Outils) | ***Agent Harness* (Harnais d'exécution & d'évolution)** |
| :--- | :--- | :--- |
| **Rôle** | Exécute une tâche métier à l'instant $t$ | **Encadre, contraint, observe, évalue et fait évoluer** l'agent dans le temps |
| **Garde-fous** | Consignes dans le prompt (fragiles, contournables) | **Pare-feu immuable hors-LLM** (`PO-I01..PO-I10`, quarantaine Layer 0, tests métier) |
| **Changement de modèle** | Réécriture empirique des prompts (« au feeling ») | **Swap d'adapter + replay sur *holdout* scellé** en 2 min avec verdict Pareto chiffré |
| **Gestion des erreurs** | Hallucination silencieuse ou boucle infinie | **Réparation bornée + garde-fou de régression monotone + abstention calibrée** |
| **Amélioration continue** | Manuelle et ponctuelle | **Boucle d'auto-amélioration à 2 niveaux** (Inner Loop en ligne + Outer Loop hors-ligne par PR) |
| **Risque *Reward Hacking*** | Élevé si l'agent s'auto-évalue | **Éliminé** : séparation stricte entre *surface modifiable* et *oracles immuables* |

---

## 2. Architecture du *Self-Improving Harness* à 2 Niveaux

```mermaid
flowchart TD
    subgraph L1["Niveau 1 · Inner Loop (En ligne, par requête, déjà implémenté)"]
        IN["Input PO / Feedbacks"] --> RT["Routeur 3-Tiers<br/>(Tier 0 / System-1 / Open LLM)"]
        RT --> DR["Draft (Priorité / US + Cas QA)"]
        DR --> FW["Pare-feu IMMUABLE PO-I01..PO-I10<br/>(0 $, < 5 ms)"]
        FW -->|"Violation & iter < 2"| REF["Réflexion structurée (Error/Explain/Suggest)<br/>+ Garde-fou régression monotone"]
        REF --> DR
        FW -->|"PASS (ou best-so-far)"| OUT["Sortie vérifiée + Confirmation PO 1-clic"]
    end

    OUT --> LOG["Journal de traces & corrections PO<br/>(edits US, overrides MoSCoW, rejets mémoire)"]

    subgraph L2["Niveau 2 · Outer Loop (Hors-ligne, cross-sprints, gouverné par Git PR)"]
        MINE["1. Failure & PO-Edit Mining<br/>(captures des désaccords réels)"]
        SYN["2. Stress Curriculum Synthétique<br/>(cas limites et multi-signaux)"]
        PROP["3. Proposer + Critic séparés<br/>(propose diffs UNIQUEMENT sur la surface modifiable)"]
        EVAL["4. Sandbox Eval Firewall IMMUABLE<br/>(Holdout scellé Jaccard <= 0.45 + pytest + Meta-Verifier)"]
        PARETO["5. Archive Pareto Multi-Objectifs<br/>(Joint × ECE × 1-ASR × Latence p95 × Coût)"]
        PR["6. Shadow Replay -> Git PR<br/>(Validation humaine obligatoire, 0 auto-deploy)"]

        MINE --> PROP
        SYN --> EVAL
        PROP --> EVAL --> PARETO --> PR
    end

    LOG --> MINE
    PR -->|"PR approuvée & mergée"| RT
```

---

## 3. Séparation stricte : Surface Modifiable vs Pare-feu Immuable

Pour qu'un système puisse **s'auto-améliorer sans jamais tricher (*reward hacking*) ni dégrader la sécurité**, le harnais partitionne le dépôt en deux zones étanches :

### A. Surface Modifiable (cible de l'Outer Loop)
- **Politiques & seuils versionnés** (`constants/policy.py` : seuils d'abstention ECE, poids System-1, presets *What-If*).
- **Prompts & templates System-2** (formulation INVEST/Gherkin, consignes de concision).
- **Jeux de fine-tuning LoRA** (paires *before/after* issues des édits réels des POs et exportées via MLflow dans `data/mlflow_traces/thiga_finetune_dpo.jsonl` pour affiner un SLM open-source interne de type `Qwen3.5` / `Gemma 4`).
- **Sélection de modèles** (routage entre `qwen3.5:2b`, `qwen3.5:9b`, `nemotron-3.5-decision-8b`, `gpt-6-luna-decisions`, `jev-1.16`).

### B. Pare-feu & Oracles Immuables (interdits d'écriture à la boucle d'évolution)
- **`services/invariants.py` (`PO-I01..PO-I10`)** : contrat métier déterministe.
- **`evals/holdout_dataset.json` + filtre Jaccard `<= 0.45`** : benchmark scellé hors-distribution.
- **`backend/tests/` & `scripts/check_repo.py`** : tests métier, anti-injection, zéro écriture silencieuse et garde-fous de code.
- **Validation humaine finale (Git PR)** : aucun changement issu de l'Outer Loop n'entre en production sans revue humaine et diff chiffré (*before/after*).

---

## 4. Pourquoi concevoir PulsePO comme un *Harness* ? (5 justifications décisives)

1. **L'évaluation bat la taille du modèle (prouvé empiriquement ici)** : sur notre benchmark local Ollama, **`PulsePO Hybride` dans son harnais** atteint **86,7 % joint / ECE `0.0508` / 100 % invariants US**, surclassant **`qwen3.5:9b` nu** (**62,5 % joint / ECE `0.3417` / 60 % invariants US**). Le gain vient du harnais, pas d'un modèle géant.
2. **Immunité à l'obsolescence des modèles** : les modèles changent tous les 3 mois ; un harnais testable permet d'évaluer et d'adopter un nouveau modèle open-source ou décisionnel en quelques minutes sur des métriques objectives.
3. **Effet *Flywheel* sur le métier réel du PO** : chaque correction d'un PO (déplacement d'une priorité, ajustement d'un critère Gherkin, validation d'une contrainte mémoire) devient un exemple d'évaluation ou de fine-tuning LoRA privé — l'agent apprend le **dialecte produit propre à l'entreprise**.
4. **Sécurité & Zéro régression silencieuse** : l'archive Pareto multi-objectifs et le garde-fou monotone garantissent qu'on n'échange jamais un gain de style contre une hausse des hallucinations (`PO-I03`) ou une brèche d'injection (`PO-I07`).
5. **Gouvernance entreprise (FDE Phase 4 & 5)** : les organisations refusent une IA qui « s'auto-modifie en boîte noire », mais adoptent volontiers un harnais dont chaque proposition d'amélioration passe par un *shadow replay* et une PR auditée.

---

## 5. Feuille de route incrémentale (du présent au *Full Harness*)

- **Déjà en place dans ce dépôt (V1)** : Niveau 1 complet (Inner Loop + `PO-I01..PO-I10` + garde-fou monotone), fabrique synthétique anti-contaminée (`evals/generate_synthetic_data.py`), harnais de benchmark comparatif multi-modèles (`evals/run_benchmark.py`), et garde-fous repo (`scripts/check_repo.py`).
- **V1.1 (Pilote terrain 2 semaines)** : capture structurée des *PO Edits* (diff avant/après sur les User Stories et priorisations) dans une table SQLite `po_feedback_events` + recalcul hebdomadaire automatique des seuils ECE.
- **V2 (Scale multi-squads)** : job asynchrone *Outer Loop* (curriculum synthétique + Proposer/Critic + Archive Pareto) ouvrant des PRs Git hebdomadaires sur la surface modifiable + fine-tuning LoRA mensuel sur SLM open-source interne via MLflow.

---

## 6. Intégration du Feedback Humain (HITL Flywheel) dans le Harness

Un *Self-Improving Harness* sans signal humain finit par s'optimiser sur des proxies synthétiques (perte de diversité). À l'inverse, injecter du feedback humain brut en direct expose au *drift* et au bruit individuel. PulsePO structure donc l'intégration du feedback humain en **3 étages gouvernés** :

```mermaid
flowchart LR
    subgraph Capture["1. Capture In-Flow (Zéro friction)"]
        S1["1-Clic 👍/👎 + Tag cause<br/>(Thème, Priorité, Gherkin, QA)"]
        S2["PO-Edit Diffs (Or pur)<br/>(draft_ai vs accepted_po avant Draft Jira)"]
        S3["Overrides Backlog & Mémoire<br/>(MoSCoW déplacé, PO-I09 validé/rejeté)"]
        S4["Outcome Fin de Sprint (+14j)<br/>(Points estimés vs réels · Rework QA)"]
    end

    Capture --> LEDGER["2. Journal Append-Only Anonymisé<br/>(po_feedback_events · PII filtrées PO-I06)<br/>Provenance: SPRINT_OUTCOME > PO_EDIT > THUMBS"]

    LEDGER -->|"Quorum n >= 5 + Jaccard <= 0.45"| B2["Calibration System-1 (Hebdo)<br/>Platt Scaling · Seuil abstention ECE"]
    LEDGER -->|"Nouveaux cas de régression"| B3["Outer Loop + Meta-Verifier<br/>Diffs Prompts/Poids -> Sandbox -> Git PR"]
    LEDGER -->|"Paires DPO (draft_ai, accepted_po)"| B4["Fine-Tuning LoRA SLM (Mensuel)<br/>Qwen3.5 / Gemma 4 (MLflow DPO)"]
```

### Règles de gouvernance du signal humain
1. **Priorité aux signaux implicites structurés (*PO-Edit Diffs*)** : la différence entre la User Story proposée par PulsePO et la version éditée par le PO juste avant l'export Jira/Linear fournit automatiquement une paire **DPO / SFT** de haute qualité sans aucun effort de labellisation supplémentaire.
2. **Séparation des niveaux de preuve** : on ne mélange jamais un simple pouce (`THUMBS_SIGNAL`), une édition validée avant export (`PO_EDIT_VERIFIED`) et un retour réel de fin de sprint (`SPRINT_OUTCOME_VERIFIED`).
3. **Zéro apprentissage en direct (*Zero Online Drift*)** : aucun clic individuel ne modifie un prompt, un poids ou un invariant en temps réel ; il écrit dans le journal *append-only* et exige un **quorum (`n >= 5`)** ou une revue humaine via **Shadow Replay + Git PR**.
4. **Détection des contradictions entre POs** : si deux squads corrigent différemment le même thème, le *Meta-Verifier* propose une règle **scopée par squad/segment** dans la Mémoire 4-Tiers au lieu d'écraser la politique globale.
