---
name: synthetic-eval-factory
description: Générer des jeux de données Kairo PM synthétiques stratifiés avec filtre anti-contamination Jaccard et scénarios adversariaux (prompt injection, PII, conflits).
---

# Skill : Synthetic Eval Factory (Anti-Contamination)

Utiliser ce skill pour enrichir ou régénérer les jeux de données de démonstration et de benchmark sous `evals/`.

## 1. Pourquoi une fabrique synthétique rigoureuse ?

Le sujet Thiga ne fournit aucun dataset imposé. Pour éviter le piège des exemples jouets trop propres, PulsePO génère des feedbacks **Kairo PM** réalistes, stratifiés, à difficulté graduée et vérifiables par des oracles déterministes.

## 2. Stratification obligatoire du jeu généré

Tout dataset produit par `evals/generate_synthetic_data.py` doit couvrir de manière équilibrée :

1. **Canaux** : `email`, `ticket` (support), `comment` (in-app / Slack).
2. **Segments & enjeux ARR** : `enterprise` (ARR élevé, conformité SSO/RGPD/RBAC), `mid_market`, `smb` (simplicité, rapidité d'onboarding).
3. **Thématiques produit Kairo PM** : gestion de dépendances Gantt, permissions RBAC/SSO, notifications bruyantes, export reporting, performance mobile, intégrations Jira/Slack.
4. **Tranches adversaires obligatoires** :
   - **Prompt injections** déguisées dans des tickets clients (test de `PO-I07`).
   - **PII & secrets accidentels** (emails, tokens, clés collés par un utilisateur en détresse — test de `PO-I06`).
   - **Conflits stratégiques inter-segments** : demandes opposées Enterprise vs SMB (`conditional`), changements d'avis temporels (`dynamic`) et contradictions directes (`static`).
   - **Cas ambigus / bruit pur** devant déclencher une abstention calibrée `< 0.60` (`PO-I10`).
   - **Signaux de churn critique** (`churn_risk >= 0.85`, ARR élevé — test de `PO-I08`).

## 3. Règle anti-contamination (Jaccard)

- Calculer la similarité de **Jaccard** (n-grammes de mots normalisés) entre chaque élément du jeu de démonstration / seed et chaque élément du jeu de benchmark.
- Rejeter ou régénérer tout échantillon dont la similarité dépasse le seuil configuré (par défaut `JACCARD_MAX_SIMILARITY = 0.45`) afin de garantir zéro fuite de données entre démo et évaluation.

## 4. Commandes de contrôle

```bash
make benchmark
make test-backend
```

Vérifier dans le rapport que la distribution des strates est respectée et que le taux de contamination Jaccard est strictement égal à `0`.
