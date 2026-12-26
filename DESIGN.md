# Design System: PulsePO (Kairo PM)

**PulsePO** is an executive-grade AI Product Owner OS built for high-trust discovery, deterministic prioritization, and auditable delivery — with native bidirectional connectors (**Zendesk, Intercom, Slack, Jira, Linear, MCP**) and verifiable **Layer 0 / Tier 0–2** provenance.

---

## 1. Brand Personality & Visual Theme

- **Atmosphere**: Calm, tactile, editorial B2B SaaS workspace. Warm alabaster paper surfaces (`#F8F7F4`) anchor crisp white cards (`#FFFFFF`) separated by whisper-quiet `1px` hairlines (`#E5E2DC`).
- **Design Lineage**:
  - **Linear**: Keyboard-first speed, compact structural chrome, zero wasted pixels.
  - **Stripe**: High-contrast typographic hierarchy, tabular numerical precision, calm authority.
  - **Monday.com**: Scannable, color-coded status cells and MoSCoW prioritization bands.
- **Anti-Cliché Guardrails**:
  - Zero neon/purple AI glows, zero dark-mode-only cyberpunk gradients, zero conversational chat-bubble walls of text.
  - AI intelligence is expressed through **calibrated numbers, clickable evidence IDs (`[FB-014]`), and deterministic invariant checks (`PO-I01..PO-I10`)** — never decorative sparkles.
- **3-Stage Product Owner Architecture**:
  1. **Comprendre** — Inbound connectors, Layer 0 anti-injection quarantine, evidence clusters.
  2. **Arbitrer** — Monday Table ↔ MoSCoW Kanban (`24 pts` Sprint capacity), RICE/WSJF scoring, conflict resolution.
  3. **Formaliser** — INVEST/Gherkin User Stories, `PO-I01..PO-I10` verification, Shift-Left QA (`TC-01..TC-04`), Draft-Only export.

---

## 2. Color System (WCAG AA Verified)

All foreground/background pairings meet or exceed **WCAG 2.1 AA** (`>= 4.5:1` normal text, `>= 3:1` UI components and large text).

### Primary Foundation
| Token | Name | Hex | Role |
| :--- | :--- | :--- | :--- |
| `--color-alabaster` | **Canvas Alabaster** | `#F8F7F4` | Root workspace canvas, subtle warm paper ground |
| `--color-surface` | **Elevated Surface** | `#FFFFFF` | Cards, table rows, Kanban items, contextual proof drawer |
| `--color-surface-subtle` | **Alabaster Well** | `#F2F0EB` | Table headers, segmented switcher tracks, Gherkin code wells |
| `--color-hairline` | **Subtle Hairline** | `#E5E2DC` | Default `1px` card borders, row dividers, rail separators |
| `--color-hairline-strong` | **Interactive Hairline** | `#D4CFC5` | Card hover borders, input outlines, scrollbar thumbs |

### Typography & Ink Hierarchy
| Token | Name | Hex | Contrast on `#FFFFFF` / `#F8F7F4` | Role |
| :--- | :--- | :--- | :--- | :--- |
| `--color-ink` | **Deep Ink** | `#18181B` | `17.7:1` / `16.5:1` | Headings, primary copy, active nav, tabular scores |
| `--color-ink-muted` | **Secondary Slate** | `#52525B` | `7.7:1` / `7.2:1` | Descriptions, metadata, secondary table columns |
| `--color-ink-subtle` | **Muted Zinc** | `#71717A` | `4.8:1` / `4.5:1` | Timestamps, column kickers, inactive icons, helper hints |

### Decision & Signal Accents
| Token | Name | Hex | Hover / Tint | Role |
| :--- | :--- | :--- | :--- | :--- |
| `--color-indigo-brand` | **Deep Indigo** | `#3730A3` | Hover `#312E81` · Tint `#3730A3/8` (`#EFEEF8`) | Primary CTAs, active tabs, committed sprint capacity, `Should` priority |
| `--color-copper` | **Warm Copper** | `#9A5B32` | Hover `#7C4725` · Tint `#9A5B32/10` (`#F5EFEA`) | High-signal churn risk (`>= 0.85`), `Must-Have` MoSCoW, ARR-at-risk alerts |

### Semantic Trust & Safety States
| State | Base Hex | Accessible Text | Soft Fill | Border | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Verified / Connected** | `#059669` | `#047857` | `#ECFDF5` | `#A7F3D0` | Passed invariants (`PO-I01..I10`), live connectors, calibrated confidence `>= 60%` |
| **Calibration Caution** | `#D97706` | `#B45309` | `#FFFBEB` | `#FDE68A` | Honest abstention (`< 60%`, `PO-I10`), split alert `>= 13 pts` (`PO-I05`), pending PO confirmation |
| **Quarantine / Blocked** | `#DC2626` | `#B91C1C` | `#FEF2F2` | `#FECACA` | Layer 0 prompt injection (`PO-I07`), PII block (`PO-I06`), sprint capacity overflow (`> 24 pts`) |

### Native Connector Identity Accents
| Connector | Brand Accent | Pill Fill | Pill Border | Pipeline Role |
| :--- | :--- | :--- | :--- | :--- |
| **Zendesk** | `#0D9488` (Teal) | `#F0FDFA` | `#99F6E4` | `Inbound · Layer 0` |
| **Intercom** | `#2563EB` (Azure Blue) | `#EFF6FF` | `#BFDBFE` | `Inbound · Layer 0` |
| **Slack** | `#611F69` (Editorial Plum) | `#FAF5FF` | `#E9D5FF` | `Inbound · Layer 0` |
| **Jira** | `#0052CC` (Cobalt) | `#EFF6FF` | `#BFDBFE` | `Outbound · Draft-Only` |
| **Linear** | `#4F46E5` (Linear Indigo) | `#EEF2FF` | `#C7D2FE` | `Outbound · Draft-Only` |
| **MCP** | `#059669` (Protocol Emerald) | `#ECFDF5` | `#A7F3D0` | `Inbound · Layer 0` / `Draft-Only` |

---

## 3. Typography & Information Density

### Font Stack
- **UI Sans (`--font-sans`)**: `"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif` with `font-feature-settings: "cv02", "cv03", "cv04", "cv11"` for open numerals and legible `l`/`I`/`1`.
- **Quantitative Mono (`--font-mono`)**: `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace` with mandatory `font-variant-numeric: tabular-nums`.
- **Mono Mandatory Scope**: RICE, WSJF, ARR (`€145k`), ECE (`0.041`), calibrated confidence (`92%`), Fibonacci story points (`1, 2, 3, 5, 8, 13`), Sprint capacity (`21/24 pts`), feedback citations (`[FB-014]`), invariant codes (`PO-I01..PO-I10`), QA IDs (`TC-01..TC-04`).

### Type Scale
| Role | Font | Size / Line-Height | Weight | Tracking | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Workspace Title** | Inter | `20px / 28px` | `600` | `-0.02em` | Top stage title (`Priorisation Sprint 14`) |
| **Section Header** | Inter | `15px / 22px` | `600` | `-0.01em` | Drawer headers, Kanban column titles, modal titles |
| **Card / Story Title** | Inter | `14px / 20px` | `600` | `-0.01em` | Cluster cards, backlog rows, User Story titles |
| **Body / INVEST Copy** | Inter | `13px / 20px` | `400` | `0` | Story prose (`En tant que / Je veux / Afin de`), feedback quotes |
| **Table Cell / Control** | Inter | `13px / 18px` | `500` | `0` | Monday table cells, buttons, dropdowns |
| **Numeric Telemetry** | JetBrains Mono | `12px / 16px` | `600` | `0` | RICE (`84.2`), WSJF (`9.4`), ARR (`€180k`), `8 pts` |
| **Status Pill / Badge** | Inter / Mono | `11px / 14px` | `600` | `+0.01em` | Confidence pills, connector badges, `PO-I07` tags |
| **Micro-Label / Kicker** | Inter | `10px / 14px` | `600` | `+0.06em` | Uppercase table column headers, rail group labels (`INBOUND · LAYER 0`) |

---

## 4. Spacing, Radius & Elevation

- **Spacing Scale**: `4px` micro-step (`4, 8, 12, 16, 20, 24, 32px`). Dense executive rhythm: `16px` card padding (`20px` for story detail), `12px` vertical stack gap inside lists, `40px` compact Monday table row height.
- **Border Radius**:
  - `6px` — Buttons, text inputs, compact citation chips (`[FB-014]`), tabular score pills.
  - `8px` — Segmented view switcher, nested Gherkin / QA test wells, alert banners.
  - `12px` — Primary cards (`.po-card`), Kanban swimlanes, confirmation modals.
  - `9999px` — Status pills, connector badges, calibrated confidence badges, live sync dots.
- **Elevation (Hairline-First)**:
  - **Level 0 (Canvas)**: `#F8F7F4`, no shadow.
  - **Level 1 (Card)**: `#FFFFFF`, `1px solid #E5E2DC`, `0 1px 2px rgba(24, 24, 27, 0.03)`.
  - **Level 2 (Interactive Hover)**: border `#D4CFC5`, `0 4px 12px rgba(24, 24, 27, 0.05)`, `150ms ease`.
  - **Level 3 (Contextual Drawer / Sticky Footer / Popover)**: `#FFFFFF`, `1px solid #E5E2DC`, `0 12px 32px rgba(24, 24, 27, 0.08)`.

---

## 5. Core Component Primitives & Connector Grammar

### A. Persistent Live Connector Status Pills
Displayed in the collapsible left rail and top ingestion strip. Never ambiguous about write permissions.
- **Anatomy**: `28px` pill/row (`#FFFFFF`, `1px solid #E5E2DC`, `8px` radius) containing:
  1. Connector emblem + `6px` live status dot (`#059669` connected, `#D97706` syncing).
  2. Connector name (`Zendesk`, `Intercom`, `Slack`, `Jira`, `Linear`, `MCP`) in `12px/600` Deep Ink.
  3. Right-aligned compact pipeline badge (`10px/600`, `9999px` radius):
     - **`Inbound · Layer 0`**: Soft connector tint + shield micro-icon (read-only sanitized ingestion).
     - **`Outbound · Draft-Only`**: `#F2F0EB` fill, `#52525B` text, lock micro-icon (never auto-publishes; requires `PO-I09` click).

### B. View Switcher & Sprint Capacity Meter
- **Segmented View Switcher**: `32px` height track (`#F2F0EB`, `8px` radius, `2px` inner padding) toggling:
  - `Table Monday` (dense sortable matrix with full-bleed colored MoSCoW cells: `Must` `#9A5B32`, `Should` `#3730A3`, `Could` `#52525B`, `Won't` `#71717A`, plus `PO-I08` shield lock on RGPD/Churn-protected rows)
  - `Kanban MoSCoW` (4-column board with `Capacité Sprint 24 pts` commitment framing)
- **Visual Capacity Bar (`24 pts` ceiling)**:
  - Inline header widget (`220px` wide): mono readout `21 / 24 pts` (`tabular-nums`) above an `8px` rounded track (`#E5E2DC`).
  - Fill segments: Warm Copper `#9A5B32` (Must-Have / High-Churn), Deep Indigo `#3730A3` (Should-Have), switching to Crimson `#DC2626` with `Dépassement capacité` pill if `> 24 pts` or amber `Split >= 13 pts · PO-I05` chip when an `XL (13)` item is unsplit.

### C. Calibrated Confidence Pill & Provenance Tier
- **High Confidence (`>= 60%`)**: `#ECFDF5` fill, `1px solid #A7F3D0`, `#047857` text, `9999px` radius — e.g. `92% calibré · Tier 1` with a `24px × 4px` inline meter.
- **Honest Abstention (`< 60%`, `PO-I10`)**: `#FFFBEB` fill, `1px dashed #D97706`, `#B45309` text — e.g. `54% · Abstention PO-I10`. Clicking opens the evidence gap explanation and blocks auto-classification until PO triage.
- **Tier Micro-Tag**: Neutral `#F2F0EB` mono pill (`Tier 0 · 0$`, `Tier 1 · SLM`, `Tier 2 · Bounded 1/2`).

### D. Layer 0 Quarantine Shield (`PO-I07`)
- **Container**: `#FEF2F2` background, `1px solid #FECACA`, `3px solid #DC2626` left accent bar, `8px` radius, `12px 16px` padding.
- **Header**: Crimson shield icon + `Quarantaine Layer 0 · PO-I07` (`12px/600` `#B91C1C`) + right mono pill `0 impact score`.
- **Body**: Untrusted payload rendered strictly as inert `JetBrains Mono` (`12px`, `#52525B`, `#FFFFFF` inner box with `DATA · NON-EXÉCUTABLE` watermark), isolating prompt-injection patterns and redacted PII (`PO-I06`).

### E. Deterministic Invariant Checklist (`PO-I01..PO-I10`)
- Compact `2-column` or vertical `10-row` audit matrix inside the proof drawer (`Layer A · Déterministe 0$` header + `Réparation 1/2 · Monotone ✓` badge).
- Each row (`28px` height, `1px` bottom `#E5E2DC` hairline):
  - Mono code (`PO-I01` .. `PO-I10`) in `11px/600`
  - Concise rule label (`Format INVEST`, `3+ Gherkin`, `Grounding FB-XXX`, `Fibonacci/T-Shirt`, `Split >=13 pts`, `0 PII/Secrets`, `Anti-Injection`, `Garde-fou Churn/RGPD`, `0 Écriture silencieuse`, `Abstention <0.60`)
  - Status dot/icon: Emerald `#059669` (`Pass`), Amber `#D97706` (`Action PO`), Crimson `#DC2626` (`Bloqué`).
- Grounding citations (`[FB-014]`, `[FB-022]`) render as clickable `#EFEEF8` mono chips (`#3730A3` text, `6px` radius) that highlight the source feedback in the drawer.

### F. Shift-Left QA Test Case Cards (`TC-01..TC-04`)
- Stacked `8px`-radius white cards (`1px solid #E5E2DC`) inside the **Formaliser** view and proof drawer.
- **Card Header**: Mono ID pill (`TC-01` Nominal `#047857`, `TC-02` Limite `#3730A3`, `TC-03` Erreur/Sécurité `#9A5B32`, `TC-04` Non-Régression `#52525B`) + concise scenario title.
- **Gherkin Body**: `#F8F7F4` inset well (`6px` radius, `10px 12px` padding) with structured `Étant donné` / `Quand` / `Alors` keywords in `11px/600` Muted Zinc (`#71717A`) aligned left of `12px` Deep Ink assertions.

### G. 1-Click Confirmation Footer (`Zéro écriture silencieuse · PO-I09`)
- Sticky bottom bar on the contextual drawer and confirmation modals (`#FFFFFF`, `1px solid #E5E2DC` top hairline, `12px 16px` padding, Level 3 upward shadow).
- **Left**: Lock icon + micro-badge `Zéro écriture silencieuse · PO-I09` (`11px/600` `#52525B`).
- **Right**:
  - Secondary ghost button (`Rejeter` — `#FFFFFF`, `1px solid #D4CFC5`, `#52525B`, `34px` height, `6px` radius).
  - Primary confirmation CTA (`Valider & Appliquer` or `Créer Draft Jira / Linear` — `#3730A3`, hover `#312E81`, `#FFFFFF` text, `34px` height, `6px` radius, single-click optimistic confirmation with instant Emerald check feedback).

---

## 6. Layout Grid & Responsive Rules

### Primary Desktop Workspace (`1440 × 900`)
A disciplined 3-pane executive shell with independent vertical scroll regions and zero horizontal overflow:

```text
+------------------+------------------------------------------+----------------------+
| Left Rail        | Top Workspace Bar (56px sticky)          | Contextual Proof &   |
| 240px            | [Stage Title] [Table|Kanban] [21/24 pts] | Export Drawer        |
| (collapsible to  +------------------------------------------+ 360px                |
| 64px icon rail)  |                                          |                      |
|                  | Main Fluid Canvas                        | • Grounding [FB-XXX] |
| • PulsePO Brand  | (flex-1, 840px @ 1440px)                 | • Layer 0 Shield     |
| • 1. Comprendre  | • 24px padding, 16px gutters             | • PO-I01..I10 Matrix |
| • 2. Arbitrer    | • Monday Table / MoSCoW Kanban / Story   | • Shift-Left QA TC   |
| • 3. Formaliser  |                                          +----------------------+
| • Live Connectors|                                          | Sticky PO-I09 Footer |
|   (6 pills)      |                                          | [Rejeter] [Valider]  |
+------------------+------------------------------------------+----------------------+
```

### Responsive Breakpoints
| Viewport | Left Rail | Main Canvas | Proof & Export Drawer |
| :--- | :--- | :--- | :--- |
| **`>= 1440px` (Primary)** | `240px` expanded (collapsible to `64px`) | Fluid `flex-1` (`~840px`) | `360px` docked right |
| **`1280px – 1439px`** | `216px` compact | Fluid `flex-1` (`~724px`) | `340px` docked right |
| **`1024px – 1279px`** | `64px` icon-only rail (hover tooltips) | Fluid `flex-1` | Slide-over sheet (`360px`, backdrop `rgba(24,24,27,0.18)`) |
| **`< 1024px` (Tablet/Mobile)** | Collapsible top nav bar + drawer | Single-column stack (`16px` margins) | Full-height modal sheet with sticky `PO-I09` bottom bar |

---

## 7. Stitch Generation Notes

- **Atmosphere Keywords**: *Warm Alabaster (`#F8F7F4`) editorial SaaS canvas, Linear-grade hairline precision (`#E5E2DC`), Stripe tabular typography (`Inter` + `JetBrains Mono`), Monday.com scannable priority cells, zero neon AI clichés.*
- **Canonical Palette Anchor**: Canvas `#F8F7F4`, Surface `#FFFFFF`, Ink `#18181B`, Primary Indigo `#3730A3`, High-Signal Copper `#9A5B32`, Verified Emerald `#059669`, Caution Amber `#D97706`, Quarantine Crimson `#DC2626`.
- **Prompt Recipes for Stitch Screens**:
  1. **Arbitrer Cockpit (`1440×900`)**: *"Executive B2B Product Owner workspace on warm `#F8F7F4` canvas with a `240px` left rail listing 3 stages and 6 live connector pills (`Zendesk`, `Intercom`, `Slack` with `Inbound · Layer 0` badges; `Jira`, `Linear`, `MCP` with `Outbound · Draft-Only` badges), a central Monday-style prioritization table with `Table ↔ Kanban` switcher and `21 / 24 pts` Sprint capacity bar, calibrated confidence pills (`92% calibré` emerald vs `54% · Abstention PO-I10` amber), and a `360px` right proof drawer with clickable `[FB-014]` citations and a sticky `Zéro écriture silencieuse · PO-I09` 1-click confirmation footer."*
  2. **Formaliser & Trust Audit (`1440×900`)**: *"Clean `#FFFFFF` INVEST/Gherkin User Story editor paired with Shift-Left QA test cards (`TC-01..TC-04`) in `#F8F7F4` monospace wells, a Crimson Layer 0 Quarantine Shield (`PO-I07`) isolating a blocked prompt-injection feedback, and a `10-row` deterministic `PO-I01..PO-I10` invariant checklist in the `360px` right drawer."*
