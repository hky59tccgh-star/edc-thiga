# ADR-001 : Architecture Hexagonale Locale-First (Lean & Proportionnée)

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Décideurs** : Équipe Product Builder (PulsePO / Cas pratique Thiga)
- **Références** : [demarche-fde-playbook.md](../demarche-fde-playbook.md), [ADR-002](./ADR-002-hybrid-decision-models-open-llm.md), [ADR-003](./ADR-003-invariants-firewall-monotonic-loop.md)

---

## 1. Contexte

Une architecture agentique rigoureuse en production repose sur des couches clairement séparées (séparation System-1 / System-2, pare-feu d'invariants déterministes, mémoire hiérarchique, évaluation continue calibrée). En contexte grande entreprise distribué, ces systèmes s'appuient souvent sur une infrastructure lourde (entrepôt cloud, passerelle GraphQL fédérée, services d'orchestration distribués).

Pour **PulsePO** — un agent IA destiné au Product Owner de **Kairo PM**, devant être installé, testé, audité et démontré de bout en bout en **30 minutes** (dont 10 minutes de démo live) — déployer une infrastructure distribuée lourde créerait une complexité accidentelle sans valeur pour le problème métier posé.

## 2. Décision

Nous **conservons 100 % de la rigueur cognitive et des garde-fous** d'une architecture agentique de production, tout en **réduisant la surface d'infrastructure** à un socle monorepo sobre, déterministe et *local-first* :

| Couche | Stack distribuée lourde | **PulsePO (version lean démontrable)** | Ce qui est préservé |
| :--- | :--- | :--- | :--- |
| **Stockage & recherche** | Data warehouse + base managée + moteur d'index externe | **SQLite (mode WAL) + FTS5** intégré | Persistance transactionnelle, recherche plein texte `< 5 ms`, tombstones mémoire, 0 conteneur requis |
| **API & contrats** | GraphQL fédéré + passerelle multi-services | **FastAPI + Pydantic v2** (REST typé) | Contrats de données stricts, validation de schéma à la frontière, OpenAPI auto-documenté |
| **Interface utilisateur** | Frontend multi-modules enterprise | **React 19 + TypeScript + Vite + Tailwind CSS 4** | UX Product Owner sans friction, zéro secret côté client, états dérivés propres |
| **Exécution IA** | Cluster GPU + routage multi-fournisseurs | **Local-first Ollama (`qwen3.5:2b/9b`) + Mode Hybride OpenRouter optionnel** | Architecture Tier 0 / Tier 1 / Tier 2 identique, télémétrie FinOps par requête |
| **Gouvernance repo** | CI/CD multi-pipelines + linters custom | `scripts/check_repo.py` (`<= 500` lignes/fichier, 0 secret client, skills valides) + `pytest` | Même discipline de modularité et tests orientés invariants métier |

```mermaid
flowchart TB
    UI["Client React 19 + TS + Tailwind 4\n(Zéro secret, UX PO 3 blocs + Benchmark)"]
    API["Backend FastAPI + Pydantic v2\n(Couche REST typée & Audit)"]
    L0["Layer 0 : Sécurité & Anti-Injection"]
    T0["Tier 0 : SQLite + FTS5 + RICE/WSJF/MoSCoW + Firewall PO-I01..I10"]
    T1["Tier 1 : System-1 Calibré\n(Scorer local / Decision Models OpenRouter)"]
    T2["Tier 2 : System-2 Open-Source\n(Ollama Qwen3.5 / Gemma-4 + Boucle monotone)"]

    UI <--> API
    API --> L0 --> T0
    T0 --> T1
    T1 -- "Confiance < seuil ou génération requise" --> T2
    T2 --> T0
```

## 3. Alternatives envisagées

1. **Déployer une stack distribuée complète (Docker Compose + Postgres/Warehouse + GraphQL)** :
   - *Rejetée* : temps de setup élevé, risque de panne réseau/conteneur en démo live, ratio infrastructure/valeur métier défavorable au critère Thiga *« les choix techniques restent proportionnés au besoin »*.
2. **Application Python monolithique Streamlit / Gradio** :
   - *Rejetée* : limite trop l'ergonomie interactive (simulateur *What-If* temps réel, panneau de conflits Enterprise vs SMB, confirmation 1 clic sur la mémoire, vue d'audit du routage) et pénalise le critère *Expérience utilisateur (15 %)*.
3. **Full-stack Next.js avec appels LLM côté Node.js** :
   - *Rejetée* : moins adapté à l'écosystème Python data/ML (métriques de calibration ECE/Brier, génération synthétique Jaccard, tests `pytest` des invariants et connecteur MLflow).

## 4. Conséquences

### Positives
- **Démarrage sans friction** : `make setup`, `make dev-backend`, `make dev-frontend`, `make check`, `make test-backend`, `make benchmark`.
- **Déterminisme et vitesse** : SQLite + FTS5 en local exécute les recherches, le clustering de base et les simulations *What-If* en quelques millisecondes, même hors ligne.
- **Portabilité vers la production** : le dépôt isole la couche persistance et les adaptateurs modèles ; migrer SQLite vers PostgreSQL (`tsvector`) ou basculer Ollama vers OpenRouter/vLLM ne modifie aucun invariant métier ni contrat API.

### Compromis et mitigations
- **Concurrence d'écriture limitée de SQLite** : suffisant pour un PO ou une petite squad en mode WAL ; pour 50+ PO simultanés, remplacer l'adaptateur SQLite par PostgreSQL sans toucher au domaine.
- **Discipline de modularité stricte** : la limite de `500` lignes par fichier source imposée par `scripts/check_repo.py` empêche toute dérive vers un fichier `app.py` ou `Dashboard.tsx` monolithique.
