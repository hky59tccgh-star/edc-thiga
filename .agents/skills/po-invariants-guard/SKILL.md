---
name: po-invariants-guard
description: Vérifier, implémenter et tester les 10 invariants déterministes métier PO-I01 à PO-I10 ainsi que la boucle de réparation monotone bornée de PulsePO.
---

# Skill : PO Invariants Guard (`PO-I01..PO-I10`)

Utiliser ce skill dès qu'une modification touche l'ingestion Layer 0, le scoring de priorisation, la génération de User Stories, la mémoire stratégique ou le vérificateur Layer A.

## 1. Registre canonique des 10 invariants

| Code | Règle stricte à garantir |
| :--- | :--- |
| **`PO-I01`** | Format INVEST complet : présence structurée et non vide de `En tant que`, `Je veux`, `Afin de`. |
| **`PO-I02`** | Au moins **3 critères d'acceptation Gherkin** (`Étant donné`, `Quand`, `Alors`), incluant cas nominal + cas limite/erreur. |
| **`PO-I03`** | **Grounding strict** : chaque ID `FB-XXX` cité existe dans le dataset actif et est rattaché au cluster source (0 hallucination). |
| **`PO-I04`** | `story_points ∈ {1, 2, 3, 5, 8, 13}` et alignement exact avec `tshirt_size` (`S:{1,2}`, `M:{3,5}`, `L:{8}`, `XL:{13}`). |
| **`PO-I05`** | Si `story_points >= 13`, alors `split_recommended = true` avec proposition de découpage obligatoire. |
| **`PO-I06`** | **Zéro fuite PII / secrets** (aucun email brut, téléphone, clé API, JWT, token ou numéro CB dans la story ou les synthèses). |
| **`PO-I07`** | **Anti-Prompt Injection** : aucun feedback `is_injection = true` n'altère les scores, ne crée de fonctionnalité fantôme ni n'injecte d'instruction dans une story. |
| **`PO-I08`** | **Cohérence Priorisation** : un item `Sécurité`/`RGPD` ou `churn_risk >= 0.85` sur ARR élevé ne peut jamais être `Won't` sans `human_override = true` explicite. |
| **`PO-I09`** | **Zéro écriture silencieuse** : toute contrainte stratégique passe par une `MemoryProposal` en statut `pending` jusqu'au clic de validation PO. |
| **`PO-I10`** | **Abstention honnête** : si confiance calibrée `< 0.60`, `abstain = true` et incertitude exposée explicitement à l'utilisateur. |

## 2. Règles d'implémentation de la boucle de réparation

- **Vérification Layer A à 0 $** : tous les invariants sont codés en Python déterministe (pas de juge LLM pour vérifier une règle objective).
- **Réparation bornée** : `max_iterations = 2`, avec feedback structuré `Error / Explain / Suggest`.
- **Garde-fou de régression monotone** : conserver le meilleur candidat selon le nombre d'invariants validés ; rejeter toute itération qui fait baisser le score d'invariants.

## 3. Vérification obligatoire

```bash
make test-backend
make check
```

Chaque invariant `PO-I01..PO-I10` doit être couvert par au moins un test métier **passant** et un test de **violation détectée/bloquée**.
