---
name: fde-product-discovery
description: Appliquer les 5 phases du FDE Playbook et l'Autonomy Ladder pour cadrer, itérer et documenter les décisions produit de PulsePO (Kairo PM).
---

# Skill : FDE Product Discovery (PulsePO / Kairo PM)

Utiliser ce skill avant toute nouvelle fonctionnalité produit, modification de parcours PO ou mise à jour de `docs/demarche-fde-playbook.md`.

## 1. Les 5 phases du FDE Playbook

1. **Phase 1 — Immersion terrain & formulation du problème**
   - Partir de la friction réelle du Product Owner de **Kairo PM** : volume multicanal (emails, tickets, commentaires), biais de récence, tensions Enterprise vs SMB, temps perdu en rédaction de specs.
   - Distinguer les tâches déterministes (calculs RICE/WSJF) des tâches à jugement nuancé (regroupement sémantique, synthèse, rédaction INVEST).
2. **Phase 2 — Hypothèses explicites & critères de succès**
   - Formaliser chaque hypothèse sous forme testable : *« Si PulsePO fournit X, alors le PO réduit Y tout en garantissant l'invariant Z »*.
   - Définir les métriques de preuve avant de coder (taux de passage `PO-I01..PO-I10`, latence, ECE, zéro régression).
3. **Phase 3 — Prototype vertical proportionné**
   - Construire un flux de bout en bout (**Comprendre → Arbitrer → Formaliser**) sur SQLite/FTS5 + FastAPI + React 19 sans sur-ingénierie cloud.
   - Documenter honnêtement ce qui a été essayé puis écarté (ex. RAG vectoriel externe, LLM-as-a-judge monolithique, écriture autonome en mémoire).
4. **Phase 4 — Durcissement empirique & sécurité**
   - Soumettre l'agent à des cas adversariaux (prompt injection, fuite PII, doublons, conflits Enterprise vs SMB, items à faible confiance).
   - Mesurer la performance réelle via `make benchmark` et `make test-backend`.
5. **Phase 5 — Déploiement contrôlé & Autonomy Ladder**
   - Appliquer strictement la règle **Zéro écriture silencieuse** (`PO-I09`) : l'agent analyse et propose ; le PO valide en 1 clic toute mutation de mémoire stratégique ou tout override de priorité critique.

## 2. Grille de contrôle avant clôture d'une évolution

- [ ] Le besoin métier PO (Comprendre, Arbitrer ou Formaliser) est-il explicitement servi sans friction ajoutée ?
- [ ] L'architecture reste-t-elle proportionnée (aucune dépendance lourde injustifiée, fichiers ≤ 500 lignes) ?
- [ ] Les décisions structurantes et impasses rencontrées sont-elles tracées dans `docs/demarche-fde-playbook.md` ou `docs/adr/` ?
- [ ] Le niveau d'autonomie respecte-t-il l'Autonomy Ladder (proposition + confirmation PO) ?
