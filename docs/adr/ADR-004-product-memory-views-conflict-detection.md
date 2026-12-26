# ADR-004 : Vues Mémoire Produit à 4 Niveaux, Détection de Conflits Inter-Segments & Zéro Écriture Silencieuse

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Décideurs** : Équipe Product Builder (PulsePO / Cas pratique Thiga)
- **Références** : [demarche-fde-playbook.md](../demarche-fde-playbook.md), [ADR-003](./ADR-003-invariants-firewall-monotonic-loop.md)

---

## 1. Contexte

Un Product Owner ne travaille pas dans le vide à chaque session : ses décisions d'arbitrage dépendent de **contraintes stratégiques durables** (ex. « Conformité SOC2 / SSO SAML requise pour Q2 Enterprise »), de **décisions de sprint en cours** (ex. « Capacité backend gelée sur la refonte perf cette itération »), de **directives ponctuelles dans le tour de conversation** (ex. « Simule un scénario orienté croissance SMB »), et d'**inférences extraites automatiquement** des feedbacks clients.

Deux pathologies classiques ruinent les assistants IA munis d'une mémoire plate (vector store unique) :
1. **Écrasement silencieux et pollution mémoire** : une remarque temporaire ou un feedback client isolé est mémorisé à tort comme vérité permanente et biaise tous les arbitrages futurs.
2. **Aveuglement aux contradictions en recherche vectorielle pure** : en similarité cosinus seule, deux propositions exactement opposées — *« Rendre le SSO SAML obligatoire dès la connexion pour sécuriser les comptes Enterprise »* et *« Supprimer toute étape d'authentification complexe pour que les SMB démarrent en 2 minutes »* — partagent les mêmes mots-clés et obtiennent un score de proximité élevé. L'agent fusionne ou lisse le conflit au lieu d'alerter le PO.

## 2. Décision

### 2.1 Hiérarchie stricte de 4 Vues Mémoire Produit

PulsePO remplace la mémoire plate par **quatre vues ordonnées par précédence stricte** :

$$\text{Turn (Priorité 1)} \;>\; \text{Sprint Confirmed (Priorité 2)} \;>\; \text{Product Evergreen (Priorité 3)} \;>\; \text{Inferred (Priorité 4)}$$

| Niveau | Vue Mémoire | Portée temporelle | Qui peut écrire ? | Exemple chez Kairo PM |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Turn** | Requête / simulation courante | PO (instruction immédiate) | « Recalcule le backlog avec pondération Rétention Enterprise » |
| **2** | **Sprint Confirmed** | Sprint / cycle actif | PO uniquement (confirmation explicite) | « Capacité dev limitée à 21 points ; bug mobile P0 verrouillé » |
| **3** | **Product Evergreen** | Stratégie produit durable | PO uniquement (confirmation 1 clic) | « Aucune dégradation de l'onboarding SMB > 3 min » |
| **4** | **Inferred** | Candidat non validé (provisoire) | Agent PulsePO (proposition seule) | « 7 comptes Enterprise réclament un export audit CSV » |

```mermaid
flowchart LR
    INF["4. Inferred\n(Propositions agent, jamais contraignantes seules)"]
    EVE["3. Product Evergreen\n(Contraintes durables validées PO)"]
    SPR["2. Sprint Confirmed\n(Décisions sprint validées PO)"]
    TRN["1. Turn\n(Contexte de simulation courant)"]
    RES["Résolveur Déterministe\n+ Détecteur de Conflits"]
    HITL["Confirmation PO en 1 clic\n(Promote / Reject / Tombstone)"]

    INF --> RES
    EVE --> RES
    SPR --> RES
    TRN --> RES
    INF -. "Demande promotion" .-> HITL
    HITL -- "Confirmé (PO-I07)" --> EVE
    HITL -- "Rejeté" --> TOMB["Tombstone\n(Empêche la résurrection)"]
```

### 2.2 Détection explicite des conflits inter-segments

Pour dépasser les limites de la similarité cosinus pure, PulsePO implémente un détecteur de conflits à deux étages (`PO-I08`) :
1. **Détection structurelle de polarité et de segments (Tier 0)** : repérage des oppositions sémantiques explicites (négations, contraintes mutuellement exclusives, opposition de segments `Enterprise` vs `SMB` sur un même domaine fonctionnel comme *Authentification*, *Permissions*, *Complexité UI* ou *Tarification*).
2. **Scoring calibré de contradiction (Tier 1)** : évaluation probabiliste de la tension entre un nouveau cluster de feedbacks et les règles `Product Evergreen` / `Sprint Confirmed` existantes.

Lorsqu'un conflit est détecté :
- PulsePO **ne tranche jamais en silence** ;
- il affiche un **panneau de conflit explicite** présentant la règle/segment A, la demande/segment B, les `feedback_id` associés et l'impact ARR/volume ;
- il propose trois résolutions explicites au PO : *Prioriser A*, *Prioriser B*, ou *Scinder via feature flag / plan tarifaire* (ex. SSO optionnel réservé au plan Enterprise).

### 2.3 Tombstones et règle de Zéro Écriture Silencieuse (`PO-I07`)

- **Zéro écriture silencieuse** : l'agent ne peut écrire automatiquement que dans la couche `Inferred`. Toute promotion vers `Sprint Confirmed` ou `Product Evergreen`, et tout changement de statut sur un item backlog validé, exige une action explicite de confirmation côté utilisateur.
- **Tombstones (pierres tombales)** : si le PO rejette une mémoire inférée ou une recommandation (ex. « Nous ne construirons pas de facturation native cette année »), PulsePO enregistre un **tombstone horodaté**. Lors des prochaines ingestions de feedbacks similaires, l'agent sait que le sujet a déjà été arbitré et évite de « harceler » le PO avec la même proposition ressuscitée, tout en continuant à compter le volume de signaux si le seuil de réévaluation est franchi.

## 3. Alternatives envisagées

1. **Mémoire vectorielle plate (RAG classique sur tous les souvenirs)** : rejetée car impossible de distinguer une hypothèse non validée d'une décision COMEX confirmée, et vulnérable à l'écrasement des négations.
2. **Auto-mise à jour de la mémoire par le LLM après chaque tour** : rejetée car violerait l'Autonomy Ladder FDE et exposerait le système à une persistance d'injection de prompt (*memory poisoning*).

## 4. Conséquences

### Positives
- **Auditabilité complète** : à tout moment, le PO sait *pourquoi* une contrainte s'applique (qui l'a validée, quand, et à quel niveau de priorité).
- **Protection contre l'empoisonnement mémoire** : même si un feedback malveillant tentait d'insérer une directive permanente, il resterait bloqué en Layer 0 ou cantonné en `Inferred` sans pouvoir atteindre `Product Evergreen`.
- **Valeur produit différenciante pour la démo Thiga** : la détection visuelle du conflit *Enterprise vs SMB* illustre concrètement la compréhension fine du métier de Product Owner SaaS.

### Compromis et mitigations
- **Coût d'interaction supplémentaire (1 clic de confirmation)** : rendu quasi nul par une UX soignée (carte de proposition avec diff lisible et boutons *Confirmer* / *Rejeter*), conformément au critère *Expérience utilisateur sans friction*.
