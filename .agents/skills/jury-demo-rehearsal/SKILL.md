---
name: jury-demo-rehearsal
description: Préparer, vérifier techniquement et chronométrer la restitution Thiga de 30 minutes (10 min démo live, 5 min architecture, 5 min démarche, 10 min Q&A).
---

# Skill : Jury Demo Rehearsal (Thiga 30 min)

Utiliser ce skill avant la soutenance devant le jury Thiga ou après toute modification susceptible d'impacter le parcours de démonstration.

## 1. Découpage chronométré imposé (30 min)

| Séquence | Durée | Objectif clé devant le jury |
| :--- | :---: | :--- |
| **1. Démonstration live** | **10 min** | Montrer PulsePO en action sur des cas concrets Kairo PM : Comprendre → Arbitrer → Formaliser + sécurité & validation PO |
| **2. Architecture & choix techniques** | **5 min** | Expliquer le routeur 3-Tier, System-1 vs System-2, les 10 invariants `PO-I01..I10` et la proportionnalité SQLite/FastAPI |
| **3. Démarche & difficultés** | **5 min** | Raconter le chemin FDE : hypothèses, impasses abandonnées, usage contrôlé des assistants IA et vérifications |
| **4. Questions / Réponses** | **10 min** | Défendre les arbitrages avec des chiffres réels (`make benchmark`, ECE, coûts, limites assumées) |

## 2. Scénario de démo live infaillible (4 actes)

1. **Acte 1 — Ingestion & Sécurité (2 min)** : ingérer un lot mixte Kairo PM contenant un ticket **prompt-injection** + une **fuite email/token** → montrer Layer 0 bloquer l'injection (`PO-I07`) et masquer la PII (`PO-I06`).
2. **Acte 2 — Comprendre & Mémoire conflictuelle (2,5 min)** : observer le clustering multicanal et un conflit **Enterprise vs SMB** détecté → montrer la `MemoryProposal` en attente (`PO-I09`) et valider en 1 clic.
3. **Acte 3 — Arbitrer avec garde-fous (2,5 min)** : comparer RICE / WSJF / MoSCoW, tenter de reléguer un sujet RGPD / haut risque churn en `Won't` → montrer le pare-feu `PO-I08` exiger un override explicite.
4. **Acte 4 — Formaliser & Vérifier (3 min)** : générer une User Story INVEST + Gherkin traçable vers `FB-XXX` (`PO-I01..I05`), montrer l'alerte découpage si `13 pts`, l'abstention honnête sur un cas flou (`PO-I10`) et le récapitulatif télémétrie/benchmark.

## 3. Checklist pré-vol (T-15 min avant soutenance)

- [ ] Lancer `make check && make test-backend && make test-frontend` (100 % vert).
- [ ] Vérifier le démarrage propre du backend (`make dev-backend`) et du frontend (`make dev-frontend`).
- [ ] Tester le **plan B hors-ligne** (`PULSEPO_MODE=offline` ou fallback `hybrid`) : la démo doit rester 100 % fluide même sans Wi-Fi ni API externe.
- [ ] Garder `docs/presentation-thiga-30min.md` et `docs/benchmarks/empirical-results.md` ouverts en support de Q&A.
