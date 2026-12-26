# ADR-002 : Architecture Hybride — Modèles Décisionnels Calibrés (System-1) + LLM Open-Source (System-2)

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Décideurs** : Équipe Product Builder (PulsePO / Cas pratique Thiga)
- **Références** : [demarche-fde-playbook.md](../demarche-fde-playbook.md), [ADR-003](./ADR-003-invariants-firewall-monotonic-loop.md), [empirical-results.md](../benchmarks/empirical-results.md)

---

## 1. Contexte

Les tâches d'un Product Owner assisté par IA ne sont pas de même nature cognitive :
- **Tâches discriminatives / décisionnelles** : déterminer si un feedback est un bug, une demande de fonctionnalité, du bruit ou une injection ; identifier son segment/urgence ; décider s'il contredit une contrainte existante ; juger si la confiance est suffisante pour agir ou s'il faut s'abstenir.
- **Tâches génératives / synthétiques** : rédiger une synthèse managériale nuancée, formuler une User Story INVEST idiomatique et écrire des scénarios Gherkin couvrant les cas nominaux et les cas limites.

Confier ces deux familles de tâches à un unique grand LLM généraliste en zero-shot est à la fois **coûteux**, **lent** et **mal calibré** sur les décisions structurées.

## 2. Preuves empiriques mesurées sur Kairo PM

Notre choix est validé par nos propres benchmarks reproductibles exécutés sur le jeu *holdout* **Kairo PM** (local Ollama + live OpenRouter `/api/v1/systemone`, détaillés dans [docs/benchmarks/empirical-results.md](../benchmarks/empirical-results.md)) :

| Modèle / Famille (Mesures Live Kairo PM) | Rôle | Précision mesurée | Calibration (ECE) | Latence p50 / Coût | Enseignement clé |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `typesafe/jev-1.16` | Decision Model (System-1) | **87,5 %** joint / **100 %** thème | **0,0274** | **180 ms** · **\$0,0094/1k** | Meilleur compromis vitesse / coût / calibration |
| `nvidia/nemotron-3.5-decision-8b` | Decision Model (Open-Weight 8B) | **91,7 %** joint / **100 %** thème | **0,0230** | **408 ms** · **\$0,0184/1k** | Meilleure calibration ECE observée |
| `google/gemini-decision-2` | Decision Model (Cloud) | **95,8 %** joint / **100 %** thème | **0,0441** | **1 099 ms** · **\$0,0254/1k** | Précision maximale, latence plus élevée |
| `openai/gpt-6-luna-decisions` | Decision Model | **87,5 %** joint | **0,0803** | **290 ms** · **\$0,0345/1k** | Rapide mais 3,7× plus cher que `jev-1.16` |
| `google/gemma-4-26b-a4b-it` | LLM Open-Weight (System-2) | **100 %** entailment / **60 %** 0-shot | — | **3,8 s** · **\$0,231/1k US** | Bat `gpt-6-luna` (`40 %` pass, `6,75 s`, `\$0,570/1k`) |
| `qwen3.5:9b` nu (Ollama local) | LLM généraliste sans pare-feu | **62,5 %** joint / **60 %** US | **0,3417** | **8,85 s** · **\$0** | Surconfiance forte sans System-1 ni pare-feu |

> **Reproductibilité** : Tous les scores ci-dessus proviennent de nos propres scripts (`make benchmark` et `evals/run_openrouter_benchmark.py`) exécutés sur les données Kairo PM.

## 3. Décision : Routage cognitif en 3 niveaux (Tier 0 / Tier 1 / Tier 2)

PulsePO implémente une cascade stricte où chaque requête est traitée au **niveau le moins cher et le plus déterministe capable de garantir la fiabilité** :

```mermaid
flowchart LR
    REQ["Requête PO\n(Feedback / Priorisation / Story)"]
    T0["Tier 0 : Déterministe\n0 $ · < 5 ms\nLayer 0, FTS5, RICE/WSJF/MoSCoW"]
    T1["Tier 1 : System-1 Calibré\nScorer calibré local ou\nNemotron-3.5 / JEV-1.16 / GPT-6-Luna"]
    GATE{"Confiance >= 0,70\net tâche non générative ?"}
    ABST["Abstention honnête (PO-I09)\nou Escalade Tier 2"]
    T2["Tier 2 : System-2 Open-Source\nOllama Qwen3.5-2B/9B ou\nOpenRouter Gemma-4-E4B / Inkling-2-Mini"]
    FW["Pare-feu PO-I01..I10\n(Réparation <= 2 itérations)"]

    REQ --> T0
    T0 -- "Scoring / Recherche" --> OUT0["Réponse immédiate"]
    T0 -- "Classification / Conflit" --> T1 --> GATE
    GATE -- "Oui" --> OUT1["Décision calibrée + score"]
    GATE -- "Non" --> ABST --> T2 --> FW --> OUT2["Sortie vérifiée"]
    T0 -- "Synthèse / User Story" --> T2
```

### Détail des primitives de décision (System-1)

Les modèles décisionnels du Tier 1 exposent trois primitives bornées (inspirées de `typesafe/jev` et des modèles décisionnels calibrés) :
1. **`choice`** : sélection dans un ensemble fermé d'étiquettes (`feature_request`, `bug`, `ux_friction`, `praise`, `prompt_injection`) avec distribution de probabilité calibrée.
2. **`noul`** (*no-or-unknown-label* / détection d'abstention) : capacité explicite à renvoyer « incertain / hors distribution » plutôt que de forcer une classe fausse lorsque la confiance calibrée tombe sous `0,70` (`PO-I09`).
3. **`score`** : estimation bornée dans `[0, 1]` pour l'urgence perçue, l'alignement segment ou la probabilité de contradiction inter-segments, évaluée en ECE et Brier Score.

### Sélection des LLM Open-Source (System-2)

- **Mode local-first (défaut)** : `Qwen3.5-2B` (rapide sur laptop) ou `Qwen3.5-9B` via **Ollama** (`0 $/req`, souveraineté RGPD intégrale).
- **Mode hybride cloud (optionnel via OpenRouter, clé strictement côté backend)** : `google/gemma-4-E4B-it` ou `Inkling-2-Mini` pour la génération rapide à coût contenu, couplés aux modèles décisionnels `nvidia/nemotron-3.5-decision-8b`, `typesafe/jev-1.16` et `openai/gpt-6-luna-decisions`.

## 4. Alternatives envisagées

1. **Tout passer sur un LLM Frontier unique (GPT / Claude / Gemini)** : rejeté pour surcoût FinOps (facteur >100× sur le routage), latence élevée, dépendance réseau en démo et calibration médiocre sur les tâches de classification structurée.
2. **Modèle local `2B` seul sans Tier 0 ni Tier 1 calibré** : rejeté car les scores de confiance auto-déclarés par un petit LLM génératif sont mal calibrés (surconfiance) et son arithmétique est instable.

## 5. Conséquences

### Positives
- **FinOps maîtrisé** : le coût marginal tend vers `0 $` en mode local et reste de l'ordre du centime pour mille requêtes décisionnelles en mode hybride.
- **Traçabilité cognitive** : chaque écran de PulsePO peut afficher exactement quel Tier a répondu, avec quelle confiance calibrée et en combien de millisecondes.
- **Sobriété énergétique et souveraineté** : les tâches simples ne mobilisent jamais un modèle de plusieurs dizaines de milliards de paramètres.

### Compromis et mitigations
- **Complexité de routage légèrement supérieure** : maîtrisée en centralisant tous les seuils et constantes dans `backend/src/pulsepo/constants/` et en fournissant un fallback déterministe gracieux si Ollama ou OpenRouter est indisponible.
