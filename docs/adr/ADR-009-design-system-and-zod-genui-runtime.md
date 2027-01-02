# ADR-009 — Design System (`shadcn/ui` + Base UI v1.0 + Tailwind CSS 4 + TanStack Table), Runtime Zod Generative UI et Politique de Signifiants IA

- **Statut :** Accepté (PulsePO v2 — Clean-Slate PO Decision Cockpit)
- **Date :** 2027-01-02
- **Décideur :** Staff Frontend & Design Systems Architect / Product Builder
- **Liens :** [ADR-007](./ADR-007-ux-adoption-vues-decisionnelles-et-perimetre-saas.md) · [ADR-010](./ADR-010-proactive-decision-inbox-and-fastapi-mcp.md) · [Design System (`DESIGN.md`)](../../DESIGN.md) · [Hub Documentation](../README.md)

---

## 1. Contexte et problématique

Le passage de PulsePO à une architecture **Clean-Slate v2** (*Boîte de décisions*, *Fil de preuves*, *Arbitrage RICE × MoSCoW & Avocat du diable*, *Studio User Story & DoR*) impose de résoudre quatre contraintes conjointes côté frontend (`React 19.1+`, `TypeScript 5.8+`, `Vite 6.3+`, déploiement statique Cloudflare Pages, discipline de dépôt `≤ 500 lignes / fichier`) :

1. **Identité éditoriale Thiga 2026 sans effet « ERP »** : surfaces chaudes Ivory `#FFFCF9` et Sand `#F7F3EF`, cartes blanches `#FFFFFF`, micro-bordures `#E8E1DA`, typographie éditoriale `Kanit` + `Inter` + `JetBrains Mono`, accents Burgundy `#5E0028` / Crimson `#C50041` / Soft Rose `#FAE9F0`, et hiérarchie visuelle épurée de niveau Linear/Notion.
2. **Densité analytique sans lourdeur** : supporter une matrice d'arbitrage RICE × MoSCoW triable, filtrable et éditable inline (`Reach /trimestre`, hypothèse `Effort`, jauge de capacité `Must ≤ 60 %`) sans sacrifier la vitesse de chargement ni l'accessibilité WCAG AA.
3. **Generative UI sûre et fiable en démo live** : permettre à l'agent de composer et mettre à jour différentiellement des surfaces décisionnelles (*Avocat du diable What-If*, bannière de coût d'opportunité, cartes comparatives Copilote) **sans jamais générer de JSX/HTML arbitraire** ni reconstruire l'écran complet.
4. **Lisibilité immédiate de la frontière Déterminisme vs IA** : le Product Owner doit distinguer en un coup d'œil ce qui relève d'un calcul mathématique déterministe ou d'un contrôle sécurité de ce qui relève d'une inférence probabiliste IA — sans aucun jargon technique dans l'interface.

---

## 2. Benchmark pondéré des Design Systems (2026/2027)

Cinq architectures UI compatibles React 19 ont été évaluées sur **8 critères pondérés** calibrés sur les exigences produit, techniques et de soutenance Thiga (échelle `0` à `10`) :

| # | Critère d'évaluation | Poids | **`shadcn/ui` + Base UI v1.0** | `shadcn/ui` + Radix UI | Mantine v8 | Custom TW4 + Headless purs | Ant Design v6 |
| :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: |
| **C1** | **Fidélité charte Thiga 2026 & esthétique Linear/Notion** *(éviter le look ERP)* | **18 %** | **9,6** | **9,6** | 7,9 | **9,8** | 5,8 |
| **C2** | **React 19 + Vite + Cloudflare Pages** *(bundle gzip & synergie Tailwind v4)* | **14 %** | 9,1 | **9,5** | 7,5 | **9,6** | 6,5 |
| **C3** | **Widgets PM data-denses** *(matrice RICE, drawers, sliders, `NumberField`, `⌘K`)* | **14 %** | 8,7 | 8,1 | **9,6** | 5,2 | **9,7** |
| **C4** | **Ergonomie Component Registry pour Zod Generative UI** *(props strictes, `data-slot`, code possédé)* | **16 %** | **9,6** | 9,5 | 8,2 | 8,8 | 6,8 |
| **C5** | **Mises à jour différentielles (`UIPatch`) & stabilité focus/scroll** | **10 %** | **9,3** | **9,3** | 8,3 | **9,5** | 7,4 |
| **C6** | **Accessibilité WCAG AA & navigation clavier native** | **10 %** | 9,3 | 9,1 | 9,1 | **9,5** | 7,8 |
| **C7** | **Vitesse d'exécution MVP & démo 30 min** *(cycles FDE courts)* | **10 %** | 9,1 | 8,9 | **9,4** | 5,0 | 8,5 |
| **C8** | **Absence de lock-in, maintenabilité & règle `≤ 500 lignes`** | **8 %** | **9,5** | **9,5** | 7,5 | 8,4 | 6,0 |
| — | **SCORE PONDÉRÉ TOTAL (/10)** | **100 %** | **9,29** | **9,20** | **8,41** | **8,32** | **7,25** |

*(Note : Chakra UI v3 / Ark UI sur Zag.js a également été étudié — score `8,16/10` — mais écarté en raison de la redondance de sa couche de style face à Tailwind CSS 4 déjà présent dans le dépôt.)*

### 2.1 Décision retenue : `shadcn/ui` + Base UI v1.0 (`@base-ui/react`) + Tailwind CSS 4 + TanStack Table

#### Pourquoi `shadcn/ui` + Base UI v1.0 l'emporte sur `shadcn/ui` + Radix UI
- En 2026, `shadcn/ui` supporte nativement **Base UI v1.0** (`@base-ui/react`) en alternative officielle à **Radix UI** (`radix-ui`), sans `forwardRef` en React 19 et avec attributs `data-slot`.
- **Avantage décisif pour un outil Product Owner** : Base UI v1.0 fournit des primitives critiques **absentes de Radix UI**, notamment `NumberField` (édition clavier/incrémentale fiable des hypothèses RICE *Reach* et *Effort*), `Combobox` et `Drawer`, ainsi qu'une composition `render` plus propre sans le pattern `asChild`.
- **Arbitrage bundle assumé** : sur un jeu complet de 6 primitives interactives, Radix UI reste plus léger (`~42 Ko gzip` contre `~66 Ko gzip` pour Base UI v1.0, soit `~118 Ko` vs `~149 Ko gzip` total incluant React 19). Cet écart d'environ `~20–25 Ko gzip` reste largement sous le budget Cloudflare Pages (`< 160 Ko gzip`) et se rentabilise immédiatement par des composants PM natifs et homogènes.

#### Pourquoi les alternatives sont écartées
- **Mantine v8 (`8,41/10`, meilleur runner-up)** : excellent kit *batteries-included* (`@mantine/spotlight`, `Slider` gradué, `mantine-react-table`), mais fondé sur CSS Modules et un stylesheet global (`~35 Ko+ gzip`). Sa cohabitation avec Tailwind CSS 4 imposerait une double cascade `@layer` et davantage d'efforts pour reproduire la sobriété éditoriale Thiga. Pertinent uniquement si une équipe choisit d'abandonner Tailwind CSS.
- **Custom Tailwind CSS 4 + Headless purs (`8,32/10`)** : contrôle maximal, mais reconstruire manuellement drawers, portails, états de focus et animations ralentit inutilement les cycles FDE sans bénéfice métier pour le PO.
- **Ant Design v6 (`7,25/10`)** : bien que la v6 corrige le support natif React 19 et passe aux CSS Variables, son ADN visuel reste fortement ERP/back-office, son poids bundle et son couplage `ConfigProvider` sont les plus élevés, et ses composants à 40–80 props se prêtent mal à un registre Zod fermé.

---

## 3. Justification explicite de Tailwind CSS 4 et TanStack Table

### 3.1 Tailwind CSS 4 (`@tailwindcss/vite`) et audit WCAG AA Thiga 2026
- **Déjà natif dans le socle client** (`tailwindcss@4.1+`, `@tailwindcss/vite`), éliminant tout coût de migration ou conflit de cascade CSS.
- **Configuration CSS-first via `@theme`** : les tokens Thiga 2026 sont compilés par Lightning CSS en un bundle minimal (`< 12 Ko gzip`), directement réutilisables par toutes les primitives `shadcn/ui` via `cn()` (`clsx` + `tailwind-merge`).
- **Garde-fou d'accessibilité WCAG AA vérifié** :
  - Surfaces & titres : Midnight Indigo `#1B0442` sur Ivory `#FFFCF9` (`~18,0:1`, AAA), Deep Ink `#1A1A1A` sur Ivory (`~17,0:1`, AAA), Deep Burgundy `#5E0028` sur Soft Rose `#FAE9F0` (`~12,0:1`, AAA), Blanc `#FFFFFF` sur Crimson `#C50041` (`~6,1:1`, AA+).
  - **Correction contraste petit texte (`< 18 px`)** : Emerald `#059669` (`~3,8:1`) et Amber `#D97706` (`~3,2:1`) sont réservés aux éléments graphiques (barres, icônes, bordures), tandis que les tokens dédiés **`--color-emerald-text: #047857`** (`≥ 5,4:1`) et **`--color-amber-text: #B45309`** (`≥ 5,0:1`) sont imposés pour tous les libellés et badges textuels afin de garantir **WCAG AA ≥ 4,5:1 partout**.

### 3.2 TanStack Table (`@tanstack/react-table` v8+)
- **Logique tabulaire headless à 100 % découplée du rendu** : permet de styler la matrice d'arbitrage *RICE × MoSCoW* avec les tokens Thiga 2026 sans hériter d'un thème de tableau externe.
- **Besoins métier couverts nativement** : tri multi-colonnes (rang, score RICE déterministe, ARR exposé, nombre de clients distincts, catégorie MoSCoW), filtrage par segment/statut, sélection de ligne synchronisée avec le tiroir sticky *Avocat du diable*, et cellules enrichies (`Reach /trim.`, badge `Effort` à valider par Dev).
- **Hygiène & modularité** : s'intègre proprement dans `BacklogTable.tsx` en respectant la limite stricte `≤ 500 lignes / fichier` et avec un surcoût bundle maîtrisé (`~15 Ko gzip`, zéro dépendance CSS).

---

## 4. Runtime interne Zod Generative UI (3 contrats & `UIPatch` différentiel)

### 4.1 Pourquoi un Runtime Zod interne plutôt que du HTML généré ou un protocole lourd en v2 ?
Le consensus industriel 2026 (inspiré du *Catalog Pattern* de `json-render` et de `A2UI`) rejette la génération libre de JSX/HTML par un LLM (risques XSS, dérive visuelle, crashs runtime). Un runtime interne Zod (`client/src/genui/`) représente ~250–350 lignes de TypeScript auditable, sans lock-in SDK externe, et garantit une fidélité visuelle de 100 % à la charte Thiga.

### 4.2 Séparation stricte en 3 contrats validés (`.safeParse()`)

| Contrat | Responsabilité | Règle de sûreté |
| :--- | :--- | :--- |
| **`UI Schema`** (`UINodeSchema`) | Décrit **quels composants autorisés** afficher et dans quelle zone (`main`, `drawer`, `banner`, `copilot_dock`), avec un état de cycle de vie explicite (`streaming \| ready \| stale \| error`). | Union discriminée `z.discriminatedUnion("type", [...])` en `z.strictObject` sur un catalogue fermé (`DecisionCard`, `DevilsAdvocateDrawer`, `OpportunityCostBanner`, `ComparisonSplitCard`, `StoryDoRCard`, etc.). Tout composant ou prop inconnue est rejetée. |
| **`Data Schema`** | Porte les **données métier ancrées** (scores RICE, ARR, clients distincts, verbatims `FB-XXX`, capacité MoSCoW) calculées et hydratées côté serveur déterministe. | Le LLM sélectionne *quelle comparaison ou alerte présenter*, jamais les valeurs financières ni les calculs arithmétiques. |
| **`Action Schema`** (`UIActionSchema`) | Typage fermé des intentions déclenchées par le PO (`approve_decision`, `simulate_whatif_delta`, `confirm_swap`, `split_story_mvp`, etc., en `snake_case` canonique). | Toute action est **validée et exécutée exclusivement côté backend** (contrôle RBAC, invariants métier et journal d'audit — zéro écriture silencieuse). |

### 4.3 Mises à jour différentielles (`UIPatch`) sans rebuild d'écran

Au lieu de régénérer tout l'écran lors d'une simulation *What-If* ou d'une question Copilote, le backend émet une enveloppe versionnée (`revision`) contenant uniquement des opérations différentielles atomiques :

```ts
// Opérations UIPatch canoniques validées par Zod (.safeParse())
type UIPatchOp =
  | { op: "upsert_node"; zone: "main" | "drawer" | "banner" | "copilot_dock"; afterNodeId?: string | null; node: UINode }
  | { op: "patch_props"; nodeId: string; propsPatch: Record<string, unknown> }
  | { op: "set_status";  nodeId: string; status: "streaming" | "ready" | "stale" | "error" }
  | { op: "remove_node"; nodeId: string };
```

Chaque `patch_props` fusionne le patch avec le nœud existant puis **re-valide le nœud complet contre `UINodeSchema.safeParse()`** avant commit dans le store React. En cas d'échec de validation, le patch invalide est ignoré proprement avec fallback gracieux — sans jamais casser l'interface.

```mermaid
flowchart LR
    Action["Interaction PO\n(Slider Effort / Question Copilote)"] --> API["Backend FastAPI / Edge Worker\n(Calcul déterministe + Synthèse IA)"]
    API --> Patch["Enveloppe UIPatch différentielle\n(upsert_node · patch_props · set_status · remove_node)"]
    Patch --> Zod["Validation stricte Zod .safeParse()\n(UI / Action / Data Schemas)"]
    Zod --> Registry["DynamicPatchRenderer\n(Registre fermé React 19 + shadcn/ui)"]
    Registry --> UI["Mise à jour ciblée du nœud\n(Focus & scroll préservés)"]
```

### 4.4 Périmètre MVP ciblé pour la fiabilité démo & Passerelle Horizon 2

- **Arbitrage de proportionnalité v2 (anti-fragilité démo 10 min)** : les 4 écrans métier principaux restent des vues React 19 / `shadcn/ui` rapides et déterministes. Le **Runtime Zod `UIPatch`** est ciblé sur les deux moments à plus forte valeur démonstrative :
  1. **Tiroir *Avocat du diable* & What-If** (`DevilsAdvocateDrawer` + `OpportunityCostBanner` patchés en direct lorsque le PO déplace le curseur d'Effort ou simule une promotion en `Must`).
  2. **Cartes comparatives du Copilote IA** (`ComparisonSplitCard` générée et raffinée différentiellement sur requête comme *« Compare Enterprise vs SMB »*).
- **Passerelle Horizon 2** : comme les contrats `UI / Action / Data` sont découplés du transport, le même catalogue Zod exporté via JSON Schema pourra alimenter sans réécriture des composants : **AG-UI** (`STATE_DELTA` / RFC 6902), **Google A2UI** (clients multi-OS) et **MCP Apps (`ui://`, SEP-1865)** (rendu dans Claude Desktop ou Cursor).

---

## 5. Politique de Signifiants IA (`Sparkles` ✨) — Rendre visible la frontière Déterminisme vs IA

Un biais fréquent des produits « IA » consiste soit à parsemer l'interface d'étoiles décoratives (perte de crédibilité), soit à masquer entièrement où intervient l'IA (perte de vigilance critique du PO). PulsePO v2 institue une **règle stricte et auditable d'usage de l'icône `Sparkles` (`lucide-react`)** :

> **Règle d'or :** L'icône `Sparkles` (✨) est réservée **exclusivement** aux surfaces où un modèle IA produit une inférence, une hypothèse probabiliste, une synthèse ou une recommandation sujette à jugement humain. Elle est **strictement interdite** sur tout calcul déterministe, donnée comptable factuelle ou contrôle de sécurité.

### Matrice d'application dans l'interface Product Owner

| Catégorie | Usage de `Sparkles` (✨) | Exemples concrets dans PulsePO v2 | Message implicite envoyé au PO |
| :--- | :---: | :--- | :--- |
| **Inférences, hypothèses & générations IA** | **OBLIGATOIRE** *(subtil, token Burgundy/Soft Rose)* | `✨ Proposition IA` (carte de la Boîte de décisions)<br>`✨ Hypothèse IA · À valider par Dev` (colonne Effort)<br>`✨ Avocat du diable` (bouton & analyse contradictoire)<br>`✨ Générer la Story` / `✨ Découpage MVP` (Studio US)<br>`✨ Copilote IA` (barre & carte comparative `ComparisonSplitCard`) | *« Ceci est une aide probabiliste de l'IA : je dois exercer mon jugement métier ou demander validation à l'équipe. »* |
| **Calculs déterministes & faits vérifiés** | **INTERDIT** *(typographie mono tabulaire / icônes neutres ou bouclier)* | Formule et score **RICE** `(R×I×C)/E`<br>Jauge de capacité **MoSCoW ≤ 60 % Must**<br>Montants **ARR exposé (€)** et **clients distincts**<br>Badge de scan fichier **`Fichier vérifié · 0 menace`** | *« Ceci est un fait ou un calcul mathématique reproductible à 100 % : aucune hallucination possible. »* |

### Bénéfice produit & Jury Thiga
Cette politique traduit visuellement l'architecture hybride (moteur déterministe + couche IA gouvernée) en un **repère de confiance naturel pour le Product Owner**, sans jamais afficher de termes d'ingénierie dans l'UI (`Tier 0/1/2`, `System-1`, `PO-I01..I10`, `ECE`).

---

## 6. Conséquences, risques et mitigations

### Conséquences positives
- **Zéro friction technique** : alignement direct avec React 19, Vite 6 et Tailwind CSS 4 déjà présents ; composants modulaires dans `client/src/components/ui/` et `client/src/genui/` conformes à la limite `≤ 500 lignes / fichier`.
- **Sécurité UI par construction** : impossible pour le backend ou un LLM d'injecter du HTML arbitraire ou une action non autorisée.
- **Clarté UX mesurable** : contrastes WCAG AA garantis, focus clavier préservé lors des simulations *What-If*, et frontière visuelle sans ambiguïté entre calcul déterministe et assistance IA.

### Risques identifiés et mitigations
- **Risque 1 — Décalage de noms entre schémas Python et TypeScript** : *Mitigation* — contrat canonique gelé en `snake_case` pour les actions et opérations `UIPatch` (`upsert_node`, `patch_props`, `set_status`, `remove_node`), vérifié par tests unitaires Vitest côté client et pytest côté backend.
- **Risque 2 — Surcharge de complexité si tous les écrans passent en Generative UI** : *Mitigation* — confinement volontaire du `DynamicPatchRenderer` aux zones dynamiques (*Avocat du diable What-If*, *OpportunityCostBanner*, *Copilote comparatif*), garantissant un rendu instantané et fiable pendant les 10 minutes de démo live.
- **Risque 3 — Inflation d'icônes ✨ dans le temps** : *Mitigation* — composant unique `AiSparkleBadge` centralisé dans `client/src/components/ui/primitives.tsx` et revue systématique de conformité à la table §5.

---

## 7. Références publiques

- **`shadcn/ui` (Base UI v1.0 & Radix UI, support React 19 & Tailwind CSS v4)** — `https://ui.shadcn.com/`
- **Base UI (`@base-ui/react`)** — Primitives headless accessibles (`NumberField`, `Drawer`, `Combobox`) — `https://base-ui.com/`
- **Tailwind CSS v4 (`@theme`, `@tailwindcss/vite`, Lightning CSS)** — `https://tailwindcss.com/`
- **TanStack Table v8 (`@tanstack/react-table`)** — Table headless TypeScript/React — `https://tanstack.com/table/`
- **Vercel Labs `json-render` & Google `A2UI` (`a2ui.org`)** — *Catalog Pattern* Zod et mises à jour différentielles JSON Patch (RFC 6902) — `https://json-render.dev/` · `https://a2ui.org/`
- **W3C WCAG 2.1 / 2.2 (Critère 1.4.3 Contraste Minimum AA)** — `https://www.w3.org/WAI/WCAG21/Understanding/contrast-minimum.html`
