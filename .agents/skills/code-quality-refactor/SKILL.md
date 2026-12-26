---
name: code-quality-refactor
description: Standard partagé de qualité de code et de refactoring pour tous les agents (Python FastAPI + React 19/TypeScript) : modularité <= 500 lignes, lint Ruff/ESLint, tests métier, couverture par couche et suppression du code mort.
---

# Skill : Code Quality & Refactoring Guide (Partagé Tous Agents)

Utiliser ce skill avant d'éditer un module existant, lorsqu'un fichier dépasse **450 lignes**, ou lors d'un chantier de refactoring / revue de code.

## 1. Garde-fous transverses (Backend & Frontend)

- **Limite stricte `<= 500` lignes** par fichier source (`.py`, `.ts`, `.tsx`, `.css`). **Seuil d'alerte refactoring : `450` lignes** — dès qu'un fichier atteint ~450 lignes (ex. `repository.py`, `story_generator.py`), extraire un sous-module cohésif par responsabilité avant d'ajouter une nouvelle fonctionnalité.
- **Zéro valeur magique** : toute constante métier, borne ou seuil vit dans `backend/src/pulsepo/constants/` ou `client/src/i18n/` / `client/src/utils/`.
- **Single API Boundary côté client** : tous les appels HTTP passent par `client/src/api/pulsepo.ts` — jamais de `fetch('/api/...')` brut dispersé dans les composants.
- **Zéro code mort / `any` / `console.log`** : typer strictement en TypeScript et Python (`from __future__ import annotations`).

## 2. Hygiène React 19 spécifique

1. **Pas de `useEffect` pour dériver un état** : calculer les filtres, compteurs et tris directement au rendu ou via `useMemo`.
2. **Reset d'état par `key`** : préférer `<Component key={entity.id} />` plutôt qu'un `useEffect` ou un `setState` de synchronisation interne.
3. **Effets réservés aux systèmes externes** : tout `useEffect` (réseau, event listener, DOM) doit fournir un nettoyage (`AbortController`, `removeEventListener`).
4. **i18n `FR / EN`** : toute chaîne UI visible passe par `useI18n()` (`t(fr, en)` ou `client/src/i18n/messages.ts`).

## 3. Discipline de tests & couverture par couche

- Écrire uniquement des **tests métier et comportementaux** (invariants `PO-I01..PO-I10`, parcours API, guardrails UI `PO-I07`/`PO-I09`, i18n, accessibilité ARIA). Aucun test trivial de constantes ou de mocks circulaires.
- Vérifier la couverture backend par couche (`constants`, `domain`, `storage`, `providers`, `services`, `api`, `mcp`) et frontend (`Vitest --coverage`).

## 4. Checklist de sortie obligatoire après refactoring

```bash
make check          # <= 500 lignes, secrets, skills-doctor
make lint           # ruff (backend) + eslint (frontend)
make coverage       # pytest-cov par couche (backend) + vitest coverage (frontend)
make test-frontend  # tsc --noEmit + vite build
```
