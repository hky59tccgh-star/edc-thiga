---
name: pulsepo-gitflow
description: Appliquer le Gitflow trunk-based main-only sur PulsePO (branches temporaires feat/<topic> ou fix/<topic> créées depuis origin/main, rebase systématique sans merge commit, hook pre-push et retour exclusif par Pull Request).
---

# PulsePO Gitflow — `main` uniquement (`feat/` & `fix/`)

Ce dépôt suit un **Gitflow simplifié trunk-based** : une seule branche durable (`main`) et des branches temporaires courtes nommées `feat/<topic>` (nouvelle fonctionnalité, amélioration ou documentation) ou `fix/<topic>` (correction de bug), qui reviennent exclusivement par **Pull Request** vérifiée en CI.

## Règles non négociables

1. **`main` est l'unique branche durable.** Aucun `git push` direct sur `main`, aucun `force-push`, aucune suppression de `main`, aucune branche longue (`develop`, `staging`, `master`, `release/*`, `hotfix/*`, `feature/*`).
2. **Création depuis `origin/main` uniquement** (jamais depuis une autre branche de travail) :
   ```bash
   git fetch origin main
   git switch -c feat/<topic> origin/main   # nouvelle fonctionnalité / évolution / docs
   git switch -c fix/<topic> origin/main    # correction de bug
   ```
3. **Nommage strict** : uniquement `feat/<topic>` ou `fix/<topic>` (minuscules, tirets, sans sous-slash). Une branche = un changement cohérent.
4. **Rebase systématique, zéro merge commit** : rebaser sur `origin/main` au moins **2 fois par jour** (retard max `12 h`) et avant chaque `push` ou ouverture de PR :
   ```bash
   git fetch origin main
   git rebase origin/main
   git push --force-with-lease origin <branch>
   ```
5. **Vérification locale et hook `pre-push`** :
   - Installer le hook une fois par clone : `make git-install` (refuse tout push/suppression sur `main` et exécute `make git-check` avant chaque push).
   - Auditer la santé de `main` et des branches : `make git-doctor`.
6. **Retour sur `main` uniquement par Pull Request** :
   - Ouvrir la PR avec `gh pr create --base main` en incluant le résumé, les preuves de vérification (`make check`, `make test-backend`, `make test-frontend`, `make finops`) et les captures si l'UI change.
   - Supprimer la branche distante et locale dès le merge validé.
