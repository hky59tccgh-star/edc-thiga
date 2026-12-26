---
name: react-ui-quality
description: Garantir une interface Product Owner React 19 / TypeScript / Tailwind CSS 4 sobre, rapide, sans friction et conforme aux garde-fous de code PulsePO.
---

# Skill : React 19 UI Quality (Cockpit Product Owner)

Utiliser ce skill pour toute création ou modification dans `client/`. Le critère *Expérience utilisateur* compte pour **15 %** de la note Thiga : un Product Owner doit comprendre et agir sans friction en quelques secondes.

## 1. Principes UX Product Owner

- **Architecture visuelle en 3 temps métier** : navigation limpide entre **1. Comprendre** (Feedbacks & Clusters), **2. Arbitrer** (Priorisation RICE/WSJF/MoSCoW & Conflits) et **3. Formaliser** (User Stories INVEST/Gherkin & Invariants).
- **Transparence de confiance sans surcharge** :
  - Afficher clairement le **Tier utilisé** (`Tier 0 / Tier 1 / Tier 2`), la **confiance calibrée**, les citations cliquables `FB-XXX` et le badge de statut `PO-I01..PO-I10`.
  - Mettre en évidence les alertes critiques : quarantaine injection (`PO-I07`), alerte découpage `>= 13 pts` (`PO-I05`), garde-fou churn/RGPD (`PO-I08`) et incertitude/abstention (`PO-I10`).
- **Validation en 1 clic (`PO-I09`)** : toute proposition de mémoire stratégique ou override de priorité se confirme/rejette par un bouton explicite avec retour visuel immédiat.
- **Hiérarchie visuelle soignée** : typographie lisible, contrastes WCAG AA, états de chargement et d'erreur gracieux, zéro mur de texte brut.

## 2. Hygiène technique React 19 & dépôt

1. **États dérivés d'abord** : calculer les filtres, tris et compteurs directement au rendu (`useMemo` uniquement si coûteux) plutôt que de dupliquer l'état dans des `useEffect`.
2. **Effets propres** : réserver `useEffect` à la synchronisation externe (requêtes API avec `AbortController` et nettoyage systématique).
3. **Zéro secret côté client** : n'introduire aucune clé API ni variable `VITE_*_API_KEY` dans `client/`. Tous les appels passent par `/api/v1/...`.
4. **Limite stricte de 500 lignes** : découper proprement en composants ciblés (`<= 500` lignes par fichier `.ts`, `.tsx`, `.css`).

## 3. Vérification obligatoire

```bash
make test-frontend
make check
```
