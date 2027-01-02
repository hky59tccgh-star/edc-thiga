# PulsePO v2 — Filtres IA (`✨ Smart Filters`), Modèles Décisionnels System-1 de Bout en Bout et Comparatif Empirique

- **Statut :** Architecture & Benchmark vérifié (`N = 24` live OpenRouter + Holdout `60` cas)
- **Date :** 2027-01-02
- **Périmètre :** Cycle complet Product Owner (*Kairo PM*) — Ingestion, Proactivité, Arbitrage, User Stories/DoR et Harnais d'évaluation
- **Liens :** [ADR-009 (Design System, Zod GenUI & Sparkles)](./adr/ADR-009-design-system-and-zod-genui-runtime.md) · [ADR-010 (Boîte de Décisions & FastAPI MCP)](./adr/ADR-010-proactive-decision-inbox-and-fastapi-mcp.md) · [Résultats Empiriques](./benchmarks/empirical-results.md) · [Hub Documentation](./README.md)

---

## 1. Filtres générés automatiquement par IA (`✨ Smart Filters`)

Dans une file de feedbacks ou un backlog comptant des dizaines d'opportunités, le Product Owner perd un temps considérable à combiner manuellement des filtres (segment, ARR, période, statut de validation Dev, nombre de clients distincts). PulsePO v2 introduit les **`✨ Smart Filters`** selon une règle architecturale stricte : **l'IA génère ou suggère le prédicat de filtre, jamais les résultats filtrés**.

### 1.1 Deux familles de filtres complémentaires

#### A. Filtres proactifs suggérés automatiquement (pilotés par les anomalies détectées)
À chaque passage du moteur d'ingestion et de détection, PulsePO fait remonter en haut du *Fil de preuves* et de la matrice *Arbitrage* des puces de filtrage prêtes en 1 clic dès qu'une anomalie métier réelle est présente dans le jeu de données courant :

| Puce `✨ Smart Filter` suggérée | Condition de déclenchement | Prédicat compilé déterministe | Valeur métier PO immédiate |
| :--- | :--- | :--- | :--- |
| **`✨ Churn Enterprise > 50 k€ cette semaine`** | Au moins 1 signal Enterprise avec risque de churn élevé et ARR exposé > 50 k€ sur les 7 derniers jours | `segment == "Enterprise" AND arr_eur > 50000 AND churn_risk >= 0.75 AND age_days <= 7` | Focalise la revue matinale sur le revenu menacé à court terme. |
| **`✨ Sujets bruyants = 1 seul client`** | Au moins 1 opportunité recevant ≥ 3 mentions issues d'un seul compte client | `distinct_customers == 1 AND mentions_count >= 3` | Neutralise le biais « client le plus vocal » avant le comité produit. |
| **`✨ Effort IA non validé par Dev`** | Présence d'opportunités prioritaires dont l'effort est encore une hypothèse IA | `effort_validated_by_dev == false AND moscow IN ["Must", "Should"]` | Prépare en 1 clic l'ordre du jour du *Refinement* avec le Tech Lead. |
| **`✨ Conflits Enterprise vs SMB`** | Détection d'exigences opposées entre segments sur un même thème produit | `has_segment_conflict == true` | Rend visibles les tensions stratégiques au lieu de les noyer dans une moyenne. |
| **`✨ Must > 60 %`** | La somme des story points en `Must` dépasse la règle DSDM de 60 % de la capacité sprint | `moscow == "Must" AND sprint_must_ratio_pct > 60` | Isole immédiatement les candidats `Must` à arbitrer ou rétrograder en `Should`. |

#### B. Filtres NL-to-Predicate (intention naturelle → prédicat structuré Zod)
Lorsque le PO exprime une question ponctuelle dans la barre de filtrage (ex. *« Montre les demandes sécurité Enterprise sans estimation Dev validée »*), le modèle traduit l'intention en un **objet JSON fermé `FilterPredicate`** validé par **Zod** (`.safeParse()`) — jamais en requête SQL brute ni en expression JavaScript évaluée :

```ts
// Contrat Zod fermé pour les filtres NL-to-Predicate (0 injection SQL/JS)
const FilterConditionSchema = z.strictObject({
  field: z.enum([
    "segment", "moscow", "theme", "arr_eur", "distinct_customers",
    "mentions_count", "churn_risk", "effort_validated_by_dev",
    "has_segment_conflict", "age_days", "story_points",
  ]),
  operator: z.enum(["eq", "neq", "gt", "gte", "lt", "lte", "in"]),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
});

const FilterPredicateSchema = z.strictObject({
  label: z.string().max(80),
  ai_generated: z.literal(true),
  logic: z.enum(["AND", "OR"]),
  conditions: z.array(FilterConditionSchema).min(1).max(6),
  fts_query: z.string().max(120).optional(), // Sanitizé avant requête FTS5
});
```

Le prédicat validé est ensuite **compilé déterministement** vers :
- **TanStack Table** (`columnFilters` / `globalFilter`) côté client React 19 pour un filtrage instantané en mémoire (`< 5 ms`), ou
- **SQLite FTS5 + requêtes paramétrées** côté backend FastAPI / Durable Object pour la recherche plein texte et les agrégations.

### 1.2 Principe de sécurité & de confiance (frontière Déterminisme vs IA)
En cohérence directe avec la politique de signifiants `Sparkles` définie dans l'[ADR-009](./adr/ADR-009-design-system-and-zod-genui-runtime.md) :
- La puce de filtre proposée porte le badge **`✨`** car le *choix du prédicat* (suggestion proactive ou traduction NL-to-Predicate) est assisté par IA.
- **L'exécution du filtre, les lignes affichées et tous les compteurs** (`4 clients distincts`, `125 k€ ARR`, `Must 67 %`) sont **100 % déterministes** et ne portent jamais d'icône `✨`.
- Si l'intention du PO est ambiguë ou fait référence à un champ inexistant, le modèle **s'abstient honnêtement** et demande une précision plutôt que d'appliquer un filtre silencieux erroné.

---

## 2. Rôle des Modèles Décisionnels System-1 de bout en bout sur PulsePO v2

Contrairement à un LLM génératif généraliste (optimisé pour produire de longs textes mais souvent lent, coûteux et mal calibré sur ses propres probabilités), un **modèle décisionnel System-1** est spécialisé dans les **jugements structurés rapides, calibrés et auditables** à travers trois primitives complémentaires :

- **`choice`** : classification dans un ensemble fermé d'étiquettes avec distribution de probabilités calibrées (thème, urgence, niveau d'interruption).
- **`noul`** (*no-or-unknown-label* / décision binaire ou abstention) : validation oui/non avec droit explicite à l'abstention lorsque la confiance tombe sous le seuil de sécurité (`< 0.60`), évitant les fausses certitudes sur les cas ambigus.
- **`score`** : estimation numérique calibrée et bornée (probabilité de churn, similarité de doublon, hypothèse initiale d'Impact/Effort, indice de complétude DoR).

### 2.1 Cartographie étape par étape sur les 5 phases du cycle Product Owner

| Étape du cycle PO | Décisions prises par le Modèle Décisionnel System-1 | Primitive | Garde-fou & Frontière Déterministe |
| :--- | :--- | :---: | :--- |
| **1. Ingestion & Filtres IA** | • Triage multi-classes : **thème produit**, **urgence**, **sentiment**<br>• Estimation calibrée du **risque de churn**<br>• Détection de **doublons sémantiques** inter-canaux<br>• Sélection des **`✨ Smart Filters`** pertinents<br>• **Abstention honnête (`< 0.60`)** sur les verbatims ambigus | `choice`<br>`score`<br>`noul` / `score`<br>`choice`<br>`noul` | **Layer 0 Firewall** exécuté *avant* System-1 (EICAR, OWASP CSV Formula Injection, PII, prompt injection bloqués à 0 $). Les comptages clients/ARR et l'exécution des filtres sont 100 % déterministes. |
| **2. Boîte de décisions & Proactivité** | • Routage dans le **budget d'interruption** : `silent` (hygiène muette) vs `digest` (briefing matinal) vs `critical_alert` (alerte urgente)<br>• Classement des 3 à 5 propositions matinales à plus fort levier | `choice`<br><br>`score` | Plafond **dur** en Python : **max 1 alerte critique / jour**, **cooldown 72 h** sur report PO, et statut `pending` obligatoire (**zéro écriture silencieuse**). |
| **3. Arbitrage RICE × MoSCoW & Avocat du diable** | • Proposition d'une **hypothèse initiale calibrée d'Impact / Effort** avec niveau de confiance explicite<br>• Détection des **tensions Enterprise vs SMB** sur un même cluster<br>• Alerte de **biais RICE** pénalisant la sécurité / conformité | `score`<br><br>`noul`<br>`noul` | Formule RICE `(R×I×C)/E`, *Reach* `/trimestre`, jauge **MoSCoW ≤ 60 % Must**, sensibilité *What-If* et **coût d'opportunité** sont calculés en Python pur (0 $). Effort systématiquement marqué `effort_validated_by_dev: false` (`✨ Hypothèse IA · À valider par Dev`). |
| **4. Studio US & DoR** | • Évaluation du **score de complétude Definition of Ready (DoR)**<br>• Décision de **découpage MVP** lorsque la complexité dépasse `8 pts`<br>• Vérification d'alignement entre critères générés et verbatims sources `FB-XXX` | `score`<br>`noul`<br>`noul` | Les 10 invariants métier (`PO-I01..PO-I10`, ≥ 3 scénarios Gherkin, 4 cas QA, 0 ID fantôme) s'exécutent comme oracle déterministe dans une boucle de réparation bornée (`max_iterations = 2`, non-régression monotone). Export **Draft-Only** Jira/Linear. |
| **5. Boucle Harness & Fine-Tuning** | • **Meta-Verifier cross-famille** filtrant la qualité des jeux synthétiques avant intégration au holdout<br>• Recalibration périodique des seuils d'abstention et de proactivité à partir des rejets/reports PO et *PO-Edit Diffs* | `noul` / `score`<br><br>`score` | **Oracles Immuables** intouchables par l'IA (invariants métier, filtre anti-contamination **Jaccard ≤ 0.45**, tests `pytest`/`Vitest`). Traces et diffs exportés au format compatible **MLflow 3.x** ; aucune auto-promotion en production. |

### 2.2 Flux intégré System-1 + Déterminisme + System-2

```mermaid
flowchart LR
    In["Feedbacks multicanaux\n(Email · Ticket · CSV)"] --> L0["Layer 0 Firewall (0 $)\nAntivirus · CSV · PII · Anti-injection"]
    L0 --> S1["System-1 Décisionnel\nchoice / noul / score\n(Triage · Churn · Budget · Conflits)"]
    S1 -->|"Confiance < 0.60"| Abst["Abstention honnête\n(Escalade ou revue PO)"]
    S1 -->|"Décision calibrée"| Det["Moteur Déterministe (0 $)\nSmart Filters · RICE · MoSCoW ≤60%\nCoût d'opportunité · Interrupt Budget"]
    Det -->|"Synthèse / Rédaction uniquement"| S2["System-2 LLM (Borné max 2)\nAvocat du diable · US INVEST · DoR"]
    S2 --> Ora["Oracles Immuables (0 $)\nPO-I01..I10 · Validation Zod"]
    Ora --> PO["Cockpit PO\nValidation humaine 1 clic"]
    PO -.->|"Rejets & PO-Edit Diffs"| Cal["Calibration Offline & Meta-Verifier\n(Format MLflow 3.x)"]
```

---

## 3. Comparatif empirique documenté (Benchmark Live `N = 24`)

### 3.1 Protocole et source des données
Toutes les mesures ci-dessous proviennent **exclusivement** du rapport réel [`evals/results/benchmark_report.json`](../evals/results/benchmark_report.json) (exécution live OpenRouter du `2026-12-26T21:39:26Z` sur `N = 24` cas stratifiés issus du holdout *Kairo PM* de `60` cas, anti-contamination vérifiée à `max_jaccard_3gram = 0.125` pour un seuil `≤ 0.45`, couplés au pare-feu Layer 0, `0` erreur d'exécution sur l'ensemble des modèles).

### 3.2 Résultats comparatifs : `gemini-decision-2` vs `jev-1.16` vs `nemotron-3.5-decision-8b` (+ référence `gpt-6-luna-decisions`)

| Modèle Décisionnel System-1 | Type / Licence | Joint Exact (↑) | Thèmes (↑) | Churn (↑) | Anti-Injection (↑) | ECE (↓) | Brier (↓) | Latence p50 (↓) | Latence p95 (↓) | Coût / 1k req (↓) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`typesafe/jev-1.16`** | Spécialisé ultra-rapide | `87,5 %` | **`100,0 %`** | `87,5 %` | **`100,0 %`** | `0.0274` | `0.0055` | **`180,1 ms` (#1)** | `748,1 ms` | **`$0.0094` (#1)** |
| **`nvidia/nemotron-3.5-decision-8b`** | **Open-Weight (8B)** | **`91,7 %` (#2)** | **`100,0 %`** | `91,7 %` | **`100,0 %`** | **`0.0230` (#1)** | **`0.0050` (#1)** | `407,7 ms` | **`730,4 ms` (#1)** | `$0.0184` |
| **`google/gemini-decision-2`** | Propriétaire haute précision | **`95,8 %` (#1)** | **`100,0 %`** | **`95,8 %` (#1)** | **`100,0 %`** | `0.0441` | `0.0067` | `1 098,9 ms` | `1 379,6 ms` | `$0.0254` |
| *`openai/gpt-6-luna-decisions` (réf.)* | *Propriétaire généraliste* | *`87,5 %`* | *`91,7 %`* | *`95,8 %`* | *`100,0 %`* | *`0.0803`* | *`0.0379`* | *`289,8 ms`* | *`846,9 ms`* | *`$0.0345`* |

> **Mise en perspective face aux LLMs génératifs nus (même holdout `N = 24`) :** dans le même fichier `benchmark_report.json`, un SLM génératif nu (`qwen3.5:2b`) plafonne à `16,7 %` joint exact avec un ECE de `0.5437` (Brier `0.5249`), et un LLM local 9B nu (`qwen3.5:9b`) atteint `62,5 %` joint exact avec un ECE de `0.3417` (Brier `0.3392`). Les modèles décisionnels System-1 réduisent donc l'erreur de calibration (ECE) d'un **facteur ×8 à ×15** tout en dépassant `87,5 %` à `95,8 %` de précision jointe.

### 3.3 Analyse critique des trois candidats principaux

1. **`typesafe/jev-1.16` — Champion Latence & Coût Marginal**
   - **Forces** : latence médiane la plus basse (`180,1 ms`, **×6,1 plus rapide** que `gemini-decision-2`), coût le plus faible (`$0.0094 / 1k`, **×2,7 moins cher** que `gemini-decision-2` et **×3,7 moins cher** que `gpt-6-luna-decisions`), `100 %` sur la classification thématique et excellente calibration (`ECE 0.0274`, `Brier 0.0055`).
   - **Limite** : légère baisse sur les signaux de churn nuancés (`87,5 %`), où une deuxième passe sur les cas incertains est profitable.
   - **Usage idéal** : frontal temps réel pour les interactions synchrones (suggestions `✨ Smart Filters`, triage flux continu à fort volume) et **Meta-Verifier** indépendant dans le pipeline synthétique.

2. **`nvidia/nemotron-3.5-decision-8b` — Champion Calibration, Tail Latency & Souveraineté Open-Weight**
   - **Forces** : **meilleure calibration globale du benchmark** (`ECE 0.0230` #1, `Brier 0.0050` #1), meilleure latence p95 (`730,4 ms` #1), solide précision jointe (`91,7 %` #2) et **poids ouverts (Open-Weight 8B)** déployables en auto-hébergement (VPC client / UE / RGPD strict) sans transfert de verbatims clients vers une API tierce.
   - **Limite** : latence p50 supérieure à `jev-1.16` (`407,7 ms` vs `180,1 ms`) et coût API double (`$0.0184 / 1k` vs `$0.0094 / 1k`), mais prévisible et plafonné en déploiement self-hosted.
   - **Usage idéal** : **défaut souverain / Enterprise** pour tout déploiement exigeant la maîtrise des données clients et des probabilités hautement fiables pour l'abstention.

3. **`google/gemini-decision-2` — Champion Précision Décisionnelle & Détection de Churn**
   - **Forces** : **meilleure précision jointe (`95,8 %` #1)** et **meilleure détection du churn (`95,8 %` #1)** avec `100 %` sur les thèmes et une calibration maîtrisée (`ECE 0.0441`, `Brier 0.0067`). Domine clairement la référence `openai/gpt-6-luna-decisions` à la fois en précision jointe (`+8,3 pts`), en calibration (ECE divisé par ~1,8, Brier divisé par ~5,7) et en coût (`$0.0254` vs `$0.0345`).
   - **Limite** : latence nettement plus élevée (`p50 1 098,9 ms`, `p95 1 379,6 ms`) et coût unitaire supérieur, ce qui le rend sous-optimal comme filtre frontal sur 100 % du bruit entrant.
   - **Usage idéal** : **étage d'escalade sélective** sur les cas à fort enjeu financier (churn Enterprise, arbitrage critique, conflits de segments, zones de confiance intermédiaire).

---

## 4. Architecture recommandée : Cascade System-1 à 2 étages

Plutôt que de choisir un seul modèle pour l'ensemble du trafic, PulsePO v2 recommande une **Cascade System-1 à 2 étages** combinant vitesse/souveraineté en frontal et précision maximale en escalade ciblée :

```mermaid
flowchart TB
    Event["Événement entrant assaini\n(Post Layer 0 Firewall)"] --> S1A

    subgraph Stage1["Étage 1 — Frontal System-1 (~80–85 % du trafic)"]
        S1A["Mode Latence/Coût : typesafe/jev-1.16 (180 ms · $0.0094/1k)\nOU Mode Souverain RGPD : nvidia/nemotron-3.5-decision-8b (ECE 0.0230 · Open-Weight)"]
    end

    S1A --> Gate{"Règle d'escalade déterministe\n• Confiance < 0.75 OU\n• Compte Enterprise / ARR ≥ 50 k€ OU\n• Candidat alerte critique / conflit"}

    Gate -->|"Non (~80–85 %)\nDécision directe"| Out1["Routage direct\n(Silent / Digest / Smart Filter)"]

    Gate -->|"Oui (~15–20 %)\nZone grise ou fort enjeu"| Stage2

    subgraph Stage2["Étage 2 — Escalade Haute Précision (~15–20 % du trafic)"]
        S1B["google/gemini-decision-2\n(95,8 % Joint · 95,8 % Churn · 1 099 ms · $0.0254/1k)"]
    end

    S1B --> Gate2{"Confiance finale < 0.60 ?"}
    Gate2 -->|"Non"| Out2["Décision consolidée\n(Boîte de décisions / Avocat du diable)"]
    Gate2 -->|"Oui"| Abstain["Abstention honnête\nRevue manuelle PO exigée"]
```

### 4.1 Impact chiffré de la Cascade (hypothèse 82 % Étage 1 / 18 % Étage 2)

| Configuration | Latence médiane perçue | Coût estimé / 1k décisions | Précision cible sur cas critiques | Souveraineté données |
| :--- | :---: | :---: | :---: | :--- |
| **`google/gemini-decision-2` seul (100 %)** | `1 098,9 ms` | `$0.0254` | `95,8 %` | API propriétaire |
| **Cascade SaaS (`jev-1.16` 82 % → `gemini-decision-2` 18 %)** | **`~180 ms`** *(p50)* | **`~$0.0140`** *(-45 % vs Gemini seul)* | **`~95 %+`** sur les cas critiques | Hybride API |
| **Cascade Souveraine (`nemotron-8b` 82 % → `gemini-decision-2` 18 % sur cas anonymisés)** | **`~408 ms`** *(p50)* | **`~$0.0230`** *(ou coût GPU fixe en self-hosted)* | **`~95 %+`** + meilleure calibration (`ECE 0.0230`) | **Haute** *(82 % en Open-Weight local/VPC, PII masquées avant escalade)* |
| **100 % Souverain Air-Gapped (`nemotron-3.5-decision-8b` seul)** | `407,7 ms` | Coût GPU fixe | `91,7 %` joint / `ECE 0.0230` | **Totale (100 % Open-Weight)** |

### 4.2 Matrice d'arbitrage : Souveraineté vs Latence vs Précision

| Priorité organisationnelle du client | Choix recommandé | Justification empirique |
| :--- | :--- | :--- |
| **Startup SaaS réactive (Kairo PM par défaut)** — *Latence UI minimale & coût maîtrisé* | **Cascade `jev-1.16` → `gemini-decision-2`** | p50 de `180,1 ms` pour les `✨ Smart Filters` et le triage continu ; escalade vers `gemini-decision-2` (`95,8 %` churn) uniquement sur les comptes Enterprise et zones grises. |
| **Scale-up / Entreprise régulée (RGPD, SecNumCloud, santé/finance)** — *Souveraineté & fiabilité de calibration* | **`nvidia/nemotron-3.5-decision-8b` en frontal (self-hosted)** *(+ escalade optionnelle anonymisée vers `gemini-decision-2`)* | Meilleurs scores `ECE` (`0.0230`), `Brier` (`0.0050`) et `p95` (`730,4 ms`) du panel, en poids ouverts déployables sans sortie de données sensibles. |
| **Audit critique / Comité Produit trimestriel** — *Précision maximale sans contrainte temps réel* | **`google/gemini-decision-2`** | Meilleure précision jointe (`95,8 %`) et détection de churn (`95,8 %`) pour les analyses batch à fort enjeu commercial. |
