# ADR-003 : Pare-feu d'Invariants Déterministes (`PO-I01..PO-I10`) & Boucle de Réparation Monotone

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Décideurs** : Équipe Product Builder (PulsePO / Cas pratique Thiga)
- **Références** : [demarche-fde-playbook.md](../demarche-fde-playbook.md), [ADR-002](./ADR-002-hybrid-decision-models-open-llm.md), [ADR-004](./ADR-004-product-memory-views-conflict-detection.md)

---

## 1. Contexte

Les modèles génératifs open-source légers (`Qwen3.5-2B/9B`, `Gemma-4-E4B`), tout comme les modèles propriétaires, restent probabilistes : ils peuvent inventer un identifiant de feedback inexistant, omettre un scénario Gherkin d'erreur, oublier de signaler qu'une story estimée à `13` points doit être découpée, ou dégrader une réponse déjà valide lors d'une « auto-réflexion » non contrôlée.

Quatre principes d'ingénierie fiabilisent ces sorties sans dépendre de la taille brute du modèle :
- **Vérification exécutable déterministe** : un contrôle programmatique sur le schéma, les IDs en base et les formules fournit un signal d'erreur exact, sans ambiguïté ni hallucination.
- **Vérificateurs spécialisés plutôt qu'un juge monolithique** : combiner des règles déterministes ciblées et un scoring calibré bat un unique prompt de relecture générique.
- **Séparation générateur / vérificateur** : dissocier la génération de la vérification évite la complaisance d'un modèle envers ses propres réponses.
- **Autonomie bornée par budget d'étapes** : borner les itérations de réparation (`max_iterations = 2`) et imposer des invariants à `0 $` (`< 5 ms`) en frontière de sortie empêche toute boucle divergente.

## 2. Décision

Toute sortie générative de PulsePO (extraction de demandes, synthèse, rédaction de User Story) traverse un **Pare-feu d'Invariants Déterministe** (`PO-I01..PO-I10`) couplé à une **boucle de réparation bornée et monotone**.

### 2.1 Catalogue des 10 invariants vérifiés en `< 5 ms` (`0 $`)

| ID | Nom de l'invariant | Vérification déterministe exécutée | Sévérité |
| :---: | :--- | :--- | :---: |
| **PO-I01** | Traçabilité stricte des `feedback_id` | Vérifie en SQLite que 100 % des IDs cités existent réellement dans le corpus ingéré | Bloquante |
| **PO-I02** | Isolation anti-injection | Vérifie qu'aucun payload adversarial détecté en Layer 0 n'a altéré le rôle système, le score ou les instructions | Bloquante |
| **PO-I03** | Exactitude arithmétique RICE/WSJF/MoSCoW | Recalcule et compare la formule exacte à tolérance `1e-6` ; rejette tout calcul approximatif de LLM | Bloquante |
| **PO-I04** | Conformité INVEST | Vérifie la structure `En tant que <persona> / Je veux <action> / Afin de <valeur>`, la non-vacuité et la testabilité | Réparable |
| **PO-I05** | Couverture Gherkin minimale | Exige $\ge 3$ scénarios structurés `Étant donné / Quand / Alors`, incluant au moins 1 cas nominal et 1 cas limite/erreur | Réparable |
| **PO-I06** | Estimation relative justifiée | Vérifie une valeur Fibonacci autorisée (`1, 2, 3, 5, 8, 13`), une taille T-shirt cohérente, une justification et un drapeau *Split Required* si `> 8` | Réparable |
| **PO-I07** | Zéro écriture silencieuse | Interdit toute mutation persistante de mémoire durable ou de statut backlog sans jeton de confirmation PO | Bloquante |
| **PO-I08** | Visibilité des conflits & Garde-fou Sécurité | Exige la conservation des conflits inter-segments (ex. Enterprise vs SMB) et interdit de classer en `Won't` un sujet sécurité/conformité ou churn critique | Bloquante |
| **PO-I09** | Abstention sous seuil calibré | Force le statut *Revue PO requise* ou l'escalade Tier 2 si la confiance calibrée `< 0,70` | Bloquante |
| **PO-I10** | Non-régression monotone | Vérifie que le score de satisfaction des invariants de la révision $t+1$ est strictement supérieur à celui de la révision $t$ | Bloquante |

### 2.2 Architecture de la boucle de réparation bornée (`max_iterations = 2`)

```mermaid
flowchart TD
    GEN["Générateur Tier 2\n(Produit brouillon v0)"]
    FW0["Pare-feu déterministe PO-I01..I10\n(0 $ · < 5 ms)"]
    OK{"0 violation ?"}
    DONE["Sortie validée + badge invariants"]
    BUDGET{"Itération < 2 ?"}
    CRIT["Critique non ancrée\n(Spécification + liste exacte des violations,\nsans argumentaire auto-justificatif)"]
    REP["Réparation ciblée -> v(t+1)"]
    FW1["Pare-feu déterministe PO-I01..I10"]
    MONO{"PO-I10 : Score(t+1) > Score(t)\net 0 nouvelle violation bloquante ?"}
    ACCEPT["Conserver v(t+1)"]
    ROLLBACK["Rollback vers meilleure version v*\n+ flag Revue PO"]

    GEN --> FW0 --> OK
    OK -- "Oui" --> DONE
    OK -- "Non" --> BUDGET
    BUDGET -- "Non (budget épuisé)" --> ROLLBACK
    BUDGET -- "Oui" --> CRIT --> REP --> FW1 --> MONO
    MONO -- "Oui" --> ACCEPT --> OK
    MONO -- "Non (régression détectée)" --> ROLLBACK
```

### Trois garanties clés

1. **Critique non ancrée (*Non-Anchored Critic*)** : plutôt que de demander au même modèle « est-ce que ta story est bien ? » (ce qui échoue par biais d'ancrage et sycophantie), le pare-feu produit un diagnostic déterministe précis (ex. : `PO-I01: feedback_id 'FB-999' inconnu ; PO-I05: aucun scénario d'erreur détecté`) et soumet uniquement le contrat attendu + les violations exactes à l'étape de réparation.
2. **Budget borné (`max_iterations = 2`)** : borne strictement la latence pire cas et le coût FinOps ; pas de boucle agentique infinie.
3. **Garde-fou de régression monotone (`PO-I10`)** : si la tentative de réparation corrige Gherkin mais casse un `feedback_id` ou baisse le score global d'invariants, PulsePO **rejette la régression** et restaure la meilleure version antérieure (*best-so-far*) avec un avertissement transparent pour le PO.

## 3. Alternatives envisagées

1. **LLM-as-a-Judge seul en sortie** : rejeté car lent, coûteux, non déterministe et incapable de vérifier de manière fiable qu'un `feedback_id` existe en base SQLite ou qu'un score RICE est arithmétiquement exact.
2. **Boucle réflexive ouverte jusqu'à validation (`while not valid`)** : rejetée car incompatible avec une latence interactive acceptable et sujette à des dérives coûteuses sur les petits modèles.
3. **Troncature ou correction silencieuse sans avertir le PO** : rejetée car contraire à la transparence métier ; toute limite atteinte après 2 itérations remonte explicitement dans l'interface.

## 4. Conséquences

### Positives
- **Fiabilisation spectaculaire des petits modèles locaux** : un SLM `2B/4B/9B` encadré par `PO-I01..PO-I10` atteint une conformité structurelle comparable à un LLM frontier, à coût nul.
- **Testabilité unitaire et fonctionnelle à 100 %** : chaque invariant `PO-I01..PO-I10` et la propriété de non-régression monotone sont vérifiés par des tests `pytest` déterministes dans la CI locale (`make test-backend`).

### Compromis et mitigations
- **Risque de rigidité excessive sur le format Gherkin** : les parseurs déterministes de `PO-I04/PO-I05` acceptent les formulations françaises et anglaises standards (`Étant donné / Quand / Alors` et `Given / When / Then`) pour éviter les faux rejets stylistiques.
