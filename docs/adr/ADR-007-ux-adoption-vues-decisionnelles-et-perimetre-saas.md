# ADR-007 — Stratégie UX d'adoption Product Owner, Périmètre Interne → Externe (SaaS) et Choix de Vues (Monday vs Kanban)

- **Statut :** Accepté
- **Date :** 2026-12-26
- **Décideur :** Product Builder / FDE Lead
- **Liens :** [Journal de réflexion](../journal-reflexion-produit.md) · [Démarche FDE](../demarche-fde-playbook.md) · [ADR-006](./ADR-006-dual-surface-mcp-extensibility.md) · [Soutenance 30 min](../presentation-thiga-30min.md)

---

## 1. Périmètre produit : Outil interne ou SaaS client externe ?

### Lecture stricte du brief Thiga
Le cahier des charges (`edc-product-builder.pdf`, §01 Contexte) définit **explicitement un outil interne** au démarrage :
> *« Une startup SaaS développe une plateforme de gestion de projet. Son Product Owner est submergé par les feedbacks clients […] Votre mission : concevoir et construire un agent IA qui assiste ce Product Owner au quotidien. »*

Le brief précise également : *« le sujet est volontairement ouvert […] nous aimons être surpris. »*

### Trajectoire retenue en 2 horizons (*Dogfooding* → Produit, FDE Phase 5)
- **Horizon 1 (MVP — périmètre démontré)** : **outil interne** dédié au PO et à l'équipe produit de **Kairo PM**, ingérant les canaux externes (emails, tickets support, commentaires) pour arbitrer le backlog interne et alimenter Jira/Linear.
- **Horizon 2 (Extension stratégique SaaS)** : parce que Kairo PM vend *elle-même* une plateforme de gestion de projet SaaS, le même cœur **PulsePO** (isolé par tenant, gouverné par `PO-I01..PO-I10` et la Mémoire 4-Tiers) peut être commercialisé comme module **"Kairo AI Backlog Copilot"** pour les POs clients, une fois validé en *dogfooding* interne.

---

## 2. Principes UX pour maximiser l'adoption par un Product Owner

Un agent IA pour PO échoue rarement par manque d'intelligence brute ; il échoue face à **3 frictions d'adoption réelles** :

| Friction terrain observée | Principe UX PulsePO | Traduction concrète dans le produit |
| :--- | :--- | :--- |
| **1. Fatigue d'outil & double saisie** *(le PO vit déjà dans Jira/Linear/Slack/Zendesk)* | **In-Flow First (Dual-Surface)** | Ingestion automatisable (API/webhooks), **Serveur MCP** pour requêtes rapides dans Claude/Cursor/Slack, export 1-clic Markdown/Jira — la WebApp sert aux temps de décision collectifs. |
| **2. Méfiance face à la « boîte noire IA »** *(impossible de défendre un score magique en comité)* | **Confiance calibrée (*Explainable by Design / CAIR*)** | Traçabilité 1-clic *User Story → Feature → `[FB-XXX]` + ARR exposé*, jauge de confiance calibrée + abstention honnête `< 60 %` (`PO-I10`), cartes de confirmation explicites (`PO-I09`). |
| **3. Surcharge cognitive** *(trop de bruit brut et trop de réglages)* | **Parcours cognitif guidé & Time-to-Value < 30 s** | Flux naturel **Comprendre → Arbitrer → Formaliser**, 4 presets *What-If* prêts à l'emploi, passage sans couture d'une feature arbitrée vers sa User Story + cas de tests QA. |

---

## 3. Choix d'interface : Pourquoi une matrice style Monday.com + Inbox plutôt qu'un Kanban classique ?

### Principe directeur : *Form follows cognitive task*

| Représentation visuelle | Tâche cognitive servie | Limite majeure sur ce cas | Décision PulsePO |
| :--- | :--- | :--- | :--- |
| **Kanban d'exécution** *(To Do / Doing / Done)* | Suivre l'avancement du *delivery* sprint | Inadapté à la comparaison multicritères de 10 features (RICE, WSJF, ARR, effort, sécurité) et redondant avec Jira/Linear | **Rejeté** en vue principale |
| **Inbox analytique + Radar** *(style Linear / Intercom)* | Absorber le flux brut multicanal, filtrer, isoler les injections, repérer tendances & conflits | Ne permet pas d'arbitrer un classement pondéré | **Retenu** pour le bloc **COMPRENDRE** |
| **Matrice comparative typée** *(style Monday.com / Productboard)* | Arbitrer objectivement plusieurs critères simultanément (MoSCoW coloré, RICE, WSJF, ARR, effort, bouclier `PO-I08`) avec réordonnancement instantané *What-If* | Moins adaptée à une animation visuelle rapide en atelier *Sprint Planning* | **Retenu** comme vue principale du bloc **ARBITRER** |
| **Kanban de maturation PO / MoSCoW** *(Must / Should / Could / Won't ou Triage → Arbitré → US Ready → Sprint)* | Présenter visuellement l'équilibre d'un sprint ou d'une release en comité produit | Moins dense pour inspecter les sous-critères numériques | **Recommandé en vue secondaire (toggle `Matrice ↔ Board MoSCoW`)** sur les mêmes données |

### Justification synthétique pour le jury Thiga
1. **Complémentaire, jamais redondant avec Jira/Monday** : PulsePO est le **poste de décision amont (Discovery & Prioritization OS)** qui prépare des décisions défendables et des tickets complets avant de les pousser vers l'outil d'exécution.
2. **Une représentation par charge cognitive** : Inbox pour réduire le bruit, Matrice comparative pour arbitrer des trade-offs chiffrés, Studio structuré pour contractualiser Dev + QA (INVEST + Gherkin + Cas de tests + Pare-feu).
3. **Extensibilité des vues sans couplage** : les données du backlog étant exposées via un contrat API canonique (`FeatureCandidate`), ajouter un toggle `Table ↔ Kanban MoSCoW` ou une vue *Roadmap trimestrielle* ne touche aucune ligne du backend ni de l'agent.

---

## 4. Risques & Conditions de révision

- **Risque :** des POs très habitués au drag-and-drop visuel peuvent demander une vue colonnes en comité de priorisation. **Mitigation :** prévoir un toggle `Table (Monday) ↔ Board (Kanban MoSCoW / Capacité Sprint)` en V1.1 directement sur `BacklogView.tsx`.
- **Condition de passage Horizon 2 (SaaS client externe) :** ajout de l'isolation multi-tenant stricte (`organization_id` sur chaque table + index FTS5), SSO/RBAC et connecteurs OAuth bidirectionnels (Jira, Linear, Zendesk, Intercom).
