# PulsePO v2 — Feuille de Route Proactive, Modèle de Valeur & Package Feature Modules

> **Objectif** : Documenter (1) la veille proactive 3 niveaux déjà active dans PulsePO v2 et notre choix UX sans jargon, (2) les **5 fonctionnalités proactives V2.1** (*Product Intelligence Loop*, *Renewal Countdown*, *Backlog Rot*, *Memory Drift*, *Briefs Pré-Cérémonies*), (3) la déduplication ARR par compte distinct + adaptabilité **SaaS B2B vs Produit Interne** + suivi optionnel **CIR / CII**, et (4) le blueprint du **package réutilisable `feature-modules`** (activation/désactivation de modules par feature flags).

---

## 1. Veille Proactive 3 niveaux (en production v2) & Parti pris UX

PulsePO v2 exécute en continu un **Proactive Worker** gouverné par un *Interrupt Budget* strict (`ADR-010`), réparti en 3 niveaux :

| Niveau | Comportement | Exemple concret | Plafond anti-bruit |
| :--- | :--- | :--- | :--- |
| **Niveau 1 · Silencieux** | Absorbe et rattache automatiquement les doublons à leur thème existant sans interrompre le PO. | 4 tickets reformulant « SSO Okta » fusionnés dans le cluster `FEAT-01`. | Illimité (0 notification) |
| **Niveau 2 · Briefing matin** | Prépare 3 à 5 arbitrages sourcés (clients distincts, ARR exposé, impact capacité Must ≤ 60 %) prêts à valider en 1 clic. | Proposition de promotion en `Must` avec sortie suggérée en `Should`. | 1 digest quotidien |
| **Niveau 3 · Alerte critique** | Déclenche une remontée prioritaire sur menace churn Enterprise ou blocage sécurité/conformité. | Email `FB-049 · EuroFinances SA (215 k€ ARR)` bloquant la signature Q2. | **Max 1 alerte / jour** + **cooldown 72 h** |

### Parti pris UX : zéro jargon « proactif » dans le cockpit quotidien

Dans l'interface quotidienne du Product Owner (`client/src/`), le mot *« proactif »* est volontairement **effacé des labels visibles** au profit d'un vocabulaire métier naturel (*Veille active*, *Veille · 3 niveaux*, *Détecté auto*, *Repéré pour vous*, *Alerte capacité*).  
Deux signifiants visuels distincts suffisent :
- **Pastille émeraude / radar (`Détecté auto`, `Veille active`)** : détection automatique déterministe en arrière-plan ;
- **Icône `✨` (`Proposition IA`, `Filtres IA`, `Avocat du diable`, `Générer la Story`)** : assistance probabiliste IA.

Le fonctionnement proactif est expliqué explicitement **dans le tutoriel interactif guidé (4 étapes FR/EN)**, dans les **slides de soutenance** et dans la présente documentation.

---

## 2. Les 5 fonctionnalités proactives V2.1 (Feuille de route)

Au-delà de la détection temps réel de signaux entrants déjà livrée en v2, la feuille de route **V2.1** complète le cycle de vie produit sur 5 leviers proactifs gouvernés par le même *Interrupt Budget* (zéro écriture silencieuse, validation PO obligatoire).

### 2.1 Boucle Post-Livraison (*Product Intelligence Loop*)

**Problème métier** : la majorité des équipes produit s'arrêtent au passage du ticket en *Done* — personne ne vérifie si la fonctionnalité livrée a réellement résorbé les irritants clients ou tenu l'hypothèse d'impact du scoring RICE.

**Fonctionnement étape par étape** :

```mermaid
flowchart LR
    D0["J+0 · Livraison\nUS marquée Done\n(Hypothèse RICE initiale figée)"] --> W["J+7 → J+30 · Veille automatique\nSuivi tickets support, feedbacks,\nusage & comptes cités à l'origine"]
    W --> V{"J+21 / J+30 · Verdict\ncomparatif déterministe"}
    V -->|"Irritants -60 % &\nadoption atteinte"| OK["Hypothèse validée\nMémoire calibrée + partage Review"]
    V -->|"Tickets persistants\nou friction UX"| PART["Impact partiel\nNouvelle carte Boîte de décisions\n(Correctif ciblé proposé)"]
    V -->|"Aucune baisse /\nchurn toujours actif"| FAIL["Hypothèse invalidée\nAlerte PO + réouverture découverte"]
```

1. **Photographie `J+0`** : dès qu'une User Story livrée est clôturée, PulsePO fige le *baseline* (nombre de comptes ayant demandé la feature, volume mensuel de tickets sur le thème, hypothèse `Reach / Impact` initiale).
2. **Observation `J+7 → J+30`** : le worker compare automatiquement les nouveaux retours entrants et l'évolution du sentiment sur le thème livré — sans solliciter le PO pendant la fenêtre d'observation.
3. **Bilan `J+21 / J+30` (Niveau 2 · Briefing matin)** : PulsePO publie une carte de bilan sourcée :
   - *Validé* : ex. « *SSO SAML livré il y a 30 jours : -78 % de tickets auth Enterprise, 4/4 comptes cités débloqués.* »
   - *Impact partiel / Réouverture* : ex. « *Exports PDF livrés mais 6 nouveaux retours signalent un timeout au-delà de 200 lignes → proposition d'itération ciblée.* »
4. **Apprentissage calibré** : l'écart entre l'impact estimé et l'impact observé sert à recalibrer les futures estimations `Confidence` (sans jamais modifier les poids métier en silence).

### 2.2 Radar Pré-Renouvellement CRM (*Renewal Countdown*)

- **Déclencheur** : jalons contractuels **`J-90`, `J-60`, `J-30`** lus depuis le CRM (HubSpot / Salesforce en lecture seule).
- **Mécanisme** : croise automatiquement les comptes en fenêtre de renouvellement avec leurs tickets bloquants et les items du backlog encore en `Should` / `Could`.
- **Sortie PO** : carte dédiée dans le briefing matinal listant les comptes à renouveler, l'enjeu financier dédupliqué et le **coût d'opportunité** sur la jauge `Must ≤ 60 %` si un arbitrage anticipé est nécessaire.

### 2.3 Hygiène & Obsolescence du Backlog (*Backlog Rot*)

- **Déclencheur** : contrôle périodique déterministe (`0 $`, hebdomadaire) identifiant les items sans nouveau feedback depuis **`> 90 jours`**, les doublons sémantiques dormants et les stories dont le contexte produit a évolué.
- **Sortie PO** : proposition groupée d'archivage ou de fusion (*« 5 items inactifs depuis > 90 j · Archiver en 1 clic ? »*), entièrement réversible et journalisée.

### 2.4 Détection de Dérive Stratégique (*Memory Drift*)

- **Déclencheur** : comparaison continue entre la répartition réelle des points engagés dans les 2 derniers sprints (`Must` + `Should`) et les objectifs validés dans `StrategicMemory` (ex. *60 % Rétention Enterprise / 40 % Simplification SMB*).
- **Sortie PO** : alerte de dérive dès qu'un écart supérieur à **`±15 %`** s'installe sur 2 itérations consécutives, permettant au PO de corriger le cap avant la revue trimestrielle.

### 2.5 Briefs Pré-Cérémonies automatiques

- **Déclencheur** : calendrier d'équipe (`T-60 min` avant *Sprint Refinement*, *Sprint Review* ou *Comité Produit*).
- **Sortie PO** : synthèse prête à partager contenant :
  - pour le **Refinement** : items prioritaires dont l'effort est encore une hypothèse IA (`effort_validated_by_dev: false`), questions ouvertes Tech Lead / Designer (DoR) et propositions de découpage `> 8 pts` ;
  - pour le **Comité / Review** : décisions arbitrées de la semaine, coût d'opportunité assumé et bilans `J+30` de la *Product Intelligence Loop*.

---

## 3. Modèle de Valeur : ARR Dédupliqué, Produit Interne & Suivi CIR / CII

### 3.1 Déduplication déterministe de l'ARR à risque par compte client

Une erreur classique des tableaux de bord feedback consiste à sommer l'ARR de chaque ticket : si *NovaBank* (`125 k€ ARR`) envoie 3 tickets sur le SSO, une somme naïve affiche `375 k€` au lieu de `125 k€`.

Dans PulsePO v2, **`compute_distinct_at_risk_arr`** (parité exacte `backend/src/pulsepo/services/ingestion.py` ↔ `worker/src/engine.ts`, couverte par `backend/tests/test_arr_dedup.py`) garantit :
1. Normalisation du nom de compte client (`company.strip().lower()`).
2. Pour chaque compte distinct ayant au moins un signal actif non mis en quarantaine, rétention du montant unique `max(arr_eur)` (avec fallback par identifiant feedback si le nom de compte est absent).
3. Somme uniquement sur les **comptes clients distincts** — explicitée par une info-bulle accessible au clavier dans la Boîte de décisions (*« Somme des comptes clients distincts exposés au churn… »*).

### 3.2 SaaS B2B externe vs Produit Interne : unité de valeur configurable

L'estimation en **ARR (`€ / an`)** est décisive pour un éditeur **SaaS B2B** (comme le cas *Kairo PM* ou une commercialisation externe de PulsePO). Pour un **produit interne** (outil DSI, back-office métier, plateforme data interne), l'ARR n'est pas pertinent : la même colonne de valeur s'adapte par configuration d'espace sans modifier le moteur de scoring :

| Contexte produit | Unité de valeur configurée (`value_unit`) | Interprétation dans RICE & Arbitrage |
| :--- | :--- | :--- |
| **SaaS B2B / Produit commercial** | `arr_eur` (€ ARR exposé par compte distinct) | Risque de churn et revenus protégés |
| **Produit interne (Ops / DSI)** | `hours_saved_qtr` (heures équipe gagnées / trimestre) ou `cost_avoided_eur` | Gains de productivité, réduction d'incidents ou coût d'exploitation évité |
| **Produit B2C / Grand public** | `active_users_impacted` (utilisateurs actifs / mois) | Rétention, conversion et volume d'utilisateurs débloqués |

### 3.3 Suivi optionnel R&D — Crédit Impôt Recherche (CIR 30 %) & Innovation (CII 20 %)

Lorsque PulsePO est utilisé dans une démarche de R&D logicielle en France (ex. travaux sur la calibration de modèles décisionnels, anti-injection, ou développement de prototypes innovants), un module **optionnel** permet d'outiller la traçabilité financière sans alourdir l'usage quotidien :
- **Qualification explicite par epic/US** : balise `rd_eligibility` (`none` | `cir_30` verrou scientifique/technique | `cii_20` prototype d'innovation PME) validée par le Tech Lead / CTO.
- **Journal de preuves temporel** : horodatage des hypothèses, impasses techniques testées, benchmarks empiriques (`evals/results/`) et décisions d'architecture (`docs/adr/`) directement exploitables pour constituer l'état de l'art et le dossier justificatif technique.
- **Indicateur Coût Net R&D** : affichage en mode FinOps du coût brut estimé vs coût net indicatif après prise en compte du taux CIR (`30 %`) ou CII (`20 %`).
- **Garde-fou réglementaire** : PulsePO produit des **pièces justificatives préparatoires** ; l'éligibilité fiscale définitive reste obligatoirement validée par un expert-comptable ou un conseil spécialisé CIR/CII.

---

## 4. Blueprint du Package Réutilisable `feature-modules` (Feature Flags)

Pour activer ou désactiver proprement chaque capacité métier selon le client ou le contexte (ex. désactiver `arr_value_metrics` pour un produit interne, activer `cir_rd_tracking` pour une équipe R&D, couper un module IA via *kill-switch*) **et réutiliser ce socle dans d'autres projets**, l'architecture cible extrait la gestion des modules dans un **package interne dédié** au sein du dépôt :

```text
packages/
├── feature-modules-schema/
│   └── module-flags.schema.json        # Contrat unique partagé (clés, défauts, scopes, kill-switches)
├── feature-modules/                    # Package TypeScript + React 19 (@thiga/feature-modules)
│   ├── package.json
│   └── src/
│       ├── catalog.ts                  # Schéma Zod des clés de modules + valeurs par défaut sûres
│       ├── provider.ts                 # Interface FeatureModuleProvider (Local · Env · OpenFeature · CF Flagship)
│       ├── adapters/
│       │   ├── local.ts                # Évaluation déterministe locale / mode démo
│       │   └── flagship.ts             # Adaptateur Cloudflare Flagship / OpenFeature SDK
│       └── react/
│           ├── FeatureModulesProvider.tsx
│           ├── useFeatureModule.ts     # Hook React 19 : const enabled = useFeatureModule('devils_advocate')
│           └── ModuleGate.tsx          # <ModuleGate flag="proactive_watch" fallback={null}>...</ModuleGate>
└── feature-modules-py/                 # Package Python 3.11+ (thiga-feature-modules)
    ├── pyproject.toml
    └── src/thiga_feature_modules/
        ├── catalog.py                  # Modèle Pydantic v2 synchronisé sur module-flags.schema.json
        ├── evaluator.py                # Résolution par tenant / env / override (OpenFeature compatible)
        └── fastapi_dep.py              # Dépendance FastAPI : Depends(require_module("story_studio_dor"))
```

### Catalogue des modules gouvernables

| Clé de module (`ModuleFlagKey`) | Défaut | Usage / Scénario d'activation |
| :--- | :---: | :--- |
| `proactive_watch` | `true` | Veille 3 niveaux & simulation d'événements entrants |
| `ai_smart_filters` | `true` | Barre `✨ Filtres IA` (NL-to-Predicate Zod) |
| `devils_advocate` | `true` | Tiroir *What-If* & détecteur de biais RICE/MoSCoW |
| `story_studio_dor` | `true` | Génération User Story INVEST/Gherkin + checklist DoR |
| `value_metric_mode` | `"b2b_arr"` | Variantes : `"b2b_arr"` · `"internal_hours"` · `"off"` |
| `proactive_v21_post_delivery` | `false` | *Product Intelligence Loop* (`J+0 → J+30`) — déploiement progressif |
| `proactive_v21_renewal_radar` | `false` | *Renewal Countdown* CRM (`J-90 / J-60 / J-30`) |
| `proactive_v21_backlog_rot` | `false` | Hygiène & obsolescence backlog (`> 90 j`) |
| `proactive_v21_memory_drift` | `false` | Alerte de dérive stratégique (`±15 %`) |
| `cir_rd_tracking` | `false` | Tagging et export justificatif R&D (CIR 30 % / CII 20 %) |
| `mcp_developer_playground` | `true` | Accès discret au Playground MCP & tutoriels clients IA |

### Intégration & réutilisation dans d'autres projets

1. **Dans ce dépôt (monorepo workspace)** :
   - Frontend (`client/package.json`) : `"@thiga/feature-modules": "workspace:*"`
   - Backend (`backend/pyproject.toml`) : `thiga-feature-modules = { path = "../packages/feature-modules-py", editable = true }`
   - Cloudflare Worker (`worker/package.json`) : même package `@thiga/feature-modules` branché sur le binding **Cloudflare Flagship** (`env.FLAGSHIP`) via l'adaptateur OpenFeature pour des *kill-switches* globaux sans redéploiement.
2. **Dans un autre projet externe** :
   - Publication interne (GitHub Packages / npm privé + PyPI interne ou sous-module Git) :
     - Frontend/Node/Worker : `pnpm add @thiga/feature-modules`
     - Backend Python : `uv add thiga-feature-modules`
   - Aucune dépendance vers le domaine PulsePO : le cœur du package fournit le moteur typé (`Zod`/`Pydantic`), les composants `<ModuleGate>` / `require_module`, les adaptateurs (`Local`, `OpenFeature`, `Cloudflare Flagship`) et un **catalogue extensible par générique TypeScript / Pydantic**.
