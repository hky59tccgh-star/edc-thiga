# ADR-006 — Architecture Hexagonale Dual-Surface (WebApp/API + Serveur MCP fin) & Cas de Tests intégrés aux User Stories

- **Statut :** Accepté et implémenté
- **Date :** 2026-12-26
- **Décideur :** Product Builder / FDE Lead
- **Liens :** [ADR-001](./ADR-001-local-first-hexagonal-architecture.md) · [ADR-002](./ADR-002-hybrid-decision-models-open-llm.md) · [ADR-003](./ADR-003-invariants-firewall-monotonic-loop.md) · [Architecture](../architecture.md)

---

## 1. Contexte & Questions challengées

Deux questions structurantes ont émergé lors du challenge produit & technique :
1. **Surface d'usage :** Pourquoi construire une **WebApp + REST API** plutôt qu'un **Serveur MCP** seul (branché sur Claude Desktop / Cursor / ChatGPT) ? Quelle approche offre la meilleure extensibilité et adaptabilité ?
2. **Complétude métier des tickets (Shift-Left QA) :** Pourquoi ne pas intégrer directement des **cas de tests exécutables structurés** dans le ticket User Story généré, en complément des critères Gherkin ?

---

## 2. Options challengées (WebApp/API vs MCP seul vs Dual-Surface)

| Critère (Poids) | Option 1 : Serveur MCP seul | Option 2 : WebApp + API seule | Option 3 : **Core Hexagonal → Dual-Surface (WebApp/API + MCP fin)** |
| :--- | :---: | :---: | :---: |
| **Contrôle routage System-1 + LLM Open-Source (25 %)** | 2/5 *(orchestré par le LLM hôte)* | 5/5 | **5/5** *(MCP délègue au routeur PulsePO)* |
| **UX Product Owner sans friction — What-If, matrices, pare-feu (25 %)** | 2/5 *(chat linéaire)* | 5/5 | **5/5** |
| **Intégration dans le workflow quotidien (Claude/Cursor/IDE/Jira) (20 %)** | 5/5 | 2/5 | **5/5** |
| **Extensibilité & Adaptabilité multi-clients / multi-modèles (20 %)** | 4/5 | 3/5 | **5/5** |
| **Gouvernance & Sécurité (`PO-I07`, `PO-I09`, anti-injection MCP) (10 %)** | 3/5 | 5/5 | **5/5** *(même pare-feu serveur)* |
| **Score pondéré (/5)** | **3,05 / 5** | **4,10 / 5** | **5,00 / 5 (Retenue)** |

### Pourquoi l'approche "MCP-only" échoue sur ce cas pratique
1. **Perte de maîtrise du routage et des coûts FinOps** : si PulsePO n'est qu'une collection d'outils appelés par un hôte MCP (Claude/GPT), c'est le modèle propriétaire de l'hôte qui réfléchit à chaque tour — annulant le gain mesuré de notre routage **System-1 calibré + SLM/LLM Open-Source**.
2. **Affordance de décision dégradée** : reprioriser un backlog avec des sliders *What-If* RICE/WSJF, visualiser les conflits Enterprise vs SMB et contrôler 10 invariants visuellement demande une interface dédiée.
3. **Risque d'injection indirecte MCP** : renvoyer du texte brut issu de feedbacks clients vers un hôte MCP sans quarantaine Layer 0 expose directement l'hôte à des détournements d'instructions.

### Pourquoi ajouter un **Serveur MCP fin** en seconde surface change tout
Selon une architecture hexagonale classique (Ports & Adapters), un **Serveur MCP fin** (`backend/src/pulsepo/mcp_server.py`) expose les mêmes services cœur via JSON-RPC 2.0 `stdio` et `POST /api/mcp` avec **zéro logique dupliquée** :
- `pulsepo_ingest_feedback` (passe par Layer 0 anti-injection + System-1 Decision),
- `pulsepo_analyze_trends` (motifs récurrents + conflits inter-segments),
- `pulsepo_prioritize_backlog` (What-If RICE/WSJF/MoSCoW + garde-fou `PO-I08`),
- `pulsepo_generate_user_story` (INVEST + Gherkin + Cas de tests QA + pare-feu `PO-I01..PO-I10`),
- `pulsepo_ask_copilot` (réponse sourcée FTS5 + proposition mémoire read-only, jamais d'écriture silencieuse `PO-I09`).

---

## 3. Architecture d'Extensibilité & Adaptabilité (Ports & Adapters)

```mermaid
flowchart LR
    subgraph Surfaces["Surfaces interchangeables"]
        WEB["WebApp React 19"]
        REST["FastAPI REST + Webhooks"]
        MCP["Serveur MCP stdio/JSON-RPC"]
        CLI["Harnais Evals / CI"]
    end

    subgraph Core["Cœur Métier Unique (pulsepo.services)"]
        ING["Ingestion & Clustering"]
        PRI["Priorisation RICE/WSJF/MoSCoW"]
        STO["Studio US + Cas de Tests QA"]
        MEM["Mémoire 4-Tiers + Conflits"]
        FW["Pare-feu Déterministe PO-I01..PO-I10"]
    end

    subgraph Ports["Adapters configurables (0 lock-in)"]
        P1["Port System-1 Decision<br/>Local · Luna · Nemotron · Jev"]
        P2["Port System-2 Open LLM<br/>Ollama Qwen3.5 · Gemma 4 · OpenRouter"]
        P3["Port Stockage<br/>SQLite FTS5 -> Postgres/pgvector"]
    end

    WEB --> REST --> Core
    MCP --> Core
    CLI --> Core
    Core --> P1 & P2 & P3
```

**4 leviers concrets d'adaptabilité sans réécriture :**
1. **Canaux d'entrée** : tout connecteur futur (Zendesk, Intercom, Slack, Gong, Linear) mappe vers `FeedbackCreateRequest` avant Layer 0.
2. **Modèles IA** : bascule 100 % local souverain ↔ hybride cloud en 1 variable d'environnement (`PULSEPO_MODE`).
3. **Politique produit** : poids RICE/WSJF, presets stratégiques et seuils ECE externalisés dans `constants/policy.py` et surchargés dynamiquement par la Mémoire 4-Tiers.
4. **Règles d'entreprise** : chaque invariant `PO-I01..PO-I10` est une fonction pure isolée — ajouter un contrôle sectoriel (santé, finance, SOC2) ne touche aucun prompt.

---

## 4. Cas de Tests QA intégrés au ticket User Story (Shift-Left QA)

En complément des critères d'acceptation Gherkin (`Étant donné / Quand / Alors`), chaque User Story générée inclut désormais une section **`test_cases`** structurée :

| ID | Catégorie | Couche cible | Objectif métier |
| :--- | :--- | :---: | :--- |
| `TC-01` | `functional` (Nominal) | `e2e` | Prouver la valeur métier principale alignée sur le *Afin de* |
| `TC-02` | `edge` (Cas limite) | `api` | Vérifier les bornes (volumes élevés, timeouts, champs limites) |
| `TC-03` | `negative` (Erreur) | `api` | Garantir une dégradation propre sans perte de données |
| `TC-04` | `security` (Sécurité / RBAC) | `unit` / `api` | Empêcher fuite PII, escalade de privilèges ou injection |

- Chaque cas de test contient : `id`, `category`, `title`, `preconditions`, `steps`, `expected_result`, `layer` (`unit` | `api` | `e2e`).
- L'invariant **`PO-I02`** valide désormais à 0 \$ la présence d'au moins **3 critères Gherkin** **et** **3 cas de tests structurés** (couvrant nominal + négatif/sécurité).
- Les cas de tests sont inclus directement dans l'export Markdown/Jira/Linear (`markdown_export` et `jira_payload`).

---

## 5. Risques & Conditions de révision

- **Risque :** dérive entre schéma MCP et schéma REST. **Mitigation :** les deux surfaces appellent exactement les mêmes modèles Pydantic (`pulsepo.domain.models`) et services (`_build_services()`), testés par `backend/tests/`.
- **Condition de révision :** si une équipe souhaite connecter PulsePO en mode distant multi-utilisateurs depuis Claude/ChatGPT cloud, ajouter un transport MCP HTTP Streamable + OAuth 2.1 devant `mcp_server.py`.

---

## 6. Stratégie d'adoption connecteurs en 2 temps (Import/Export CSV-JSON Jour 1 → Sync API Phase 2)

### Faits sourcés (études publiées)
- **ProductPlan (*State of Product Management Report*)** : si > 70 % des équipes utilisent un outil produit ou projet (type Jira), **38 %** gèrent encore les demandes clients via des **tableurs ou un suivi manuel** ; **46,6 %** séparent un référentiel de feedbacks du backlog d'exécution, tandis que **31,2 %** injectent les demandes directement dans le backlog dev (générant du bruit).
- **Product-Led Alliance (*AI for Product Leaders Report*)** : **47,1 %** des équipes produit utilisent déjà l'IA pour résumer les feedbacks clients, mais seulement **14,3 %** l'utilisent pour prioriser et **11,5 %** déclarent que l'IA renforce leur **confiance** dans leurs arbitrages (déficit direct de transparence et de calibration).
- **Thiga & Atlassian (*retours d'expérience Discovery vs Delivery*)** : la dispersion entre outils de *Discovery* / Support (Zendesk, Intercom, Slack, Airtable, tableurs) et outil de *Delivery* (Jira) crée une rupture de synchronisation et une fatigue d'outils.

### Traduction FDE en 2 temps
1. **Jour 1 — Import/Export fichier (CSV / JSON Jira, Monday, Zendesk, Intercom)** : couvre immédiatement les **38 % d'équipes encore sur tableurs/suivi manuel** sans attendre une intégration OAuth/IT, permet un *backfill* historique rapide et réconcilie les feedbacks clients avec le backlog existant.
2. **Semaine 3+ — Sync incrémentale (Webhooks + Draft API + MCP)** : une fois la valeur prouvée sur les données réelles du PO, l'ingestion Zendesk/Intercom/Slack devient passive, la séparation *Référentiel Discovery* vs *Backlog Delivery* reste propre, et l'export vers Jira/Linear reste en **Draft-Only (`PO-I09`)**.
