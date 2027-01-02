import type { Locale } from '../../i18n/messages';
import type { WorkspaceTab } from '../../types/domain';

export interface LocalizedCopy {
  fr: string;
  en: string;
}

export interface TourStep {
  id: string;
  tab: WorkspaceTab;
  targetSelector: string;
  placement?: 'right' | 'bottom' | 'left' | 'top' | 'center';
  isAiStep?: boolean;
  badge: LocalizedCopy;
  title: LocalizedCopy;
  description: LocalizedCopy;
  tryIt: LocalizedCopy;
}

export const GUIDED_TOUR_STEPS: readonly TourStep[] = [
  {
    id: 'workflow-rail',
    tab: 'decisions',
    targetSelector: '[data-tour="sidebar-nav"]',
    placement: 'right',
    badge: { fr: 'Parcours PO · 4 écrans', en: 'PO Workflow · 4 screens' },
    title: {
      fr: 'Bienvenue dans PulsePO (Kairo PM)',
      en: 'Welcome to PulsePO (Kairo PM)',
    },
    description: {
      fr: 'PulsePO n’est pas un chatbot : c’est un poste de décision structuré autour de votre cycle Product Owner — de la veille proactive jusqu’à la User Story prête pour le sprint, sans aucune écriture silencieuse.',
      en: 'PulsePO is not a chatbot: it is a decision workspace structured around your Product Owner workflow — from proactive triage to sprint-ready User Stories, with zero silent writes.',
    },
    tryIt: {
      fr: 'Utilisez les flèches ← / → du clavier ou cliquez sur les points ci-dessous pour explorer chaque étape, et basculez FR / EN à tout moment.',
      en: 'Use your ← / → arrow keys or click the step dots below to jump anywhere, and switch FR / EN at any time.',
    },
  },
  {
    id: 'decision-inbox',
    tab: 'decisions',
    targetSelector: '[data-tour="decision-inbox-header"]',
    placement: 'bottom',
    badge: { fr: 'Étape 1 · Proactivité maîtrisée', en: 'Step 1 · Controlled Proactivity' },
    title: {
      fr: 'Boîte de décisions & Interrupt Budget',
      en: 'Proactive Decision Inbox & Interrupt Budget',
    },
    description: {
      fr: 'Au lieu de vous noyer d’alertes, l’agent absorbe le bruit et ne remonte qu’un briefing matinal (max 1 alerte critique / jour). Chaque proposition exige votre clic explicite (Valider, Corriger ou Refuser).',
      en: 'Instead of alert fatigue, the agent absorbs routine noise and surfaces only a morning briefing (max 1 critical alert/day). Every proposal requires your explicit click (Approve, Adjust, or Reject).',
    },
    tryIt: {
      fr: 'Après la visite, cliquez sur « Simuler email client entrant » pour voir un signal critique Enterprise (215 k€) remonter en direct.',
      en: 'After the tour, click "Simulate incoming customer email" to watch a €215k Enterprise churn signal surface live.',
    },
  },
  {
    id: 'evidence-smart-filters',
    tab: 'inbox',
    targetSelector: '[data-tour="inbox-smart-filters"]',
    placement: 'bottom',
    isAiStep: true,
    badge: { fr: 'Étape 2 · Traçabilité & IA', en: 'Step 2 · Traceability & AI' },
    title: {
      fr: 'Fil de preuves & Filtres IA (Zod)',
      en: 'Evidence Thread & AI Smart Filters (Zod)',
    },
    description: {
      fr: 'Chaque demande est reliée à ses verbatims clients exacts (zéro hallucination de source). Les ✨ Filtres IA détectent des anomalies en 1 clic ou traduisent une requête libre en prédicat déterministe.',
      en: 'Every feature request links back to exact customer verbatims (zero fabricated sources). ✨ AI Smart Filters highlight anomalies in 1 click or compile plain language into deterministic predicates.',
    },
    tryIt: {
      fr: 'Essayez une requête comme « Enterprise churn > 50 k€ sur SSO » : l’icône ✨ signale la traduction IA, puis le filtrage est 100 % exact.',
      en: 'Try typing "Enterprise churn > €50k on SSO": ✨ signals AI translation, while the actual row filtering runs 100% deterministically.',
    },
  },
  {
    id: 'security-import',
    tab: 'inbox',
    targetSelector: '[data-tour="inbox-import-btn"]',
    placement: 'left',
    badge: { fr: 'Sécurité pré-import · 5 couches', en: 'Pre-Import Security · 5 layers' },
    title: {
      fr: 'Import CSV/JSON & Scanner antivirus',
      en: 'CSV/JSON Import & Antivirus Scanner',
    },
    description: {
      fr: 'Importez vos exports Zendesk, Jira, Monday ou tableurs. Chaque fichier passe un scanner 5 couches avant lecture (magic bytes, signature EICAR, scripts, formules CSV/DDE) et une quarantaine anti-injection.',
      en: 'Import Zendesk, Jira, Monday, or spreadsheet exports. Every file passes a 5-layer scanner before parsing (magic bytes, EICAR signature, scripts, CSV/DDE formulas) plus prompt-injection quarantine.',
    },
    tryIt: {
      fr: 'En mode « Mon espace produit », vous pouvez démarrer d’un espace vierge et importer votre propre fichier CSV/JSON réel.',
      en: 'In "My Product Workspace" mode, you can start from a blank workspace and import your own real CSV/JSON file.',
    },
  },
  {
    id: 'backlog-prioritization',
    tab: 'backlog',
    targetSelector: '[data-tour="backlog-strategy"]',
    placement: 'bottom',
    badge: { fr: 'Étape 3 · Calcul déterministe', en: 'Step 3 · Deterministic Scoring' },
    title: {
      fr: 'Arbitrage RICE × MoSCoW (garde-fou ≤ 60 %)',
      en: 'RICE × MoSCoW Prioritization (≤ 60% Must Cap)',
    },
    description: {
      fr: 'RICE classe les sujets par code pur (zéro hallucination mathématique) et MoSCoW engage le sprint en surveillant la règle DSDM des 60 % max en Must Have. Basculez librement entre Tableau et Kanban Sprint.',
      en: 'RICE ranks items in pure deterministic code (zero LLM math errors), while MoSCoW commits the sprint and enforces the 60% max Must Have cap. Switch seamlessly between Table and Sprint Kanban views.',
    },
    tryIt: {
      fr: 'Changez le cap stratégique (ex. Rétention Enterprise vs Croissance) pour observer le recalcul instantané du classement.',
      en: 'Switch the strategic preset (e.g., Enterprise Retention vs Growth) to see the ranking recompute immediately.',
    },
  },
  {
    id: 'devils-advocate',
    tab: 'backlog',
    targetSelector: '[data-tour="backlog-devils-advocate"]',
    placement: 'left',
    isAiStep: true,
    badge: { fr: 'Challenge IA · What-If', en: 'AI Challenge · What-If' },
    title: {
      fr: 'Avocat du diable & Simulateur What-If',
      en: 'Devil’s Advocate & What-If Simulator',
    },
    description: {
      fr: 'PulsePO challenge vos biais avant comité : effort marqué « ✨ Hypothèse IA · À valider Dev », sensibilité du classement si l’effort varie et coût d’opportunité explicite si un sujet passe en Must.',
      en: 'PulsePO challenges trade-offs before steering committee: effort is flagged as "✨ AI Hypothesis · Dev to confirm", with rank sensitivity sliders and explicit opportunity cost.',
    },
    tryIt: {
      fr: 'Déplacez le curseur d’effort dans ce tiroir pour tester instantanément si le sujet bascule hors du périmètre sprint.',
      en: 'Drag the effort slider inside this drawer to test immediately whether the item drops out of sprint scope.',
    },
  },
  {
    id: 'story-studio',
    tab: 'stories',
    targetSelector: '[data-tour="story-studio-header"]',
    placement: 'bottom',
    isAiStep: true,
    badge: { fr: 'Étape 4 · Delivery & DoR', en: 'Step 4 · Delivery & DoR' },
    title: {
      fr: 'Studio User Story, DoR & 4 Scénarios QA',
      en: 'User Story Studio, DoR & 4 QA Scenarios',
    },
    description: {
      fr: 'Transformez un sujet prioritaire en User Story INVEST complète : 3 critères Gherkin, 4 cas de test QA, questions ouvertes Tech/Design (Definition of Ready), proposition de split MVP > 8 pts et export Draft Jira/Linear.',
      en: 'Turn any prioritized item into a complete INVEST User Story: 3 Gherkin criteria, 4 QA test cases, open Tech/Design questions (Definition of Ready), MVP split > 8 pts, and Draft-Only Jira/Linear export.',
    },
    tryIt: {
      fr: 'Après la visite, cliquez sur « Générer la Story » puis inspectez le pare-feu qualité et les questions ouvertes prêtes pour le Refinement.',
      en: 'After the tour, click "Generate Story" then inspect the quality checks and open questions ready for Backlog Refinement.',
    },
  },
  {
    id: 'mcp-playground',
    tab: 'developer',
    targetSelector: '[data-tour="developer-playground"]',
    placement: 'bottom',
    badge: { fr: 'Interopérabilité · MCP Natif', en: 'Interoperability · Native MCP' },
    title: {
      fr: 'Developer Playground MCP (10 outils live)',
      en: 'MCP Developer Playground (10 live tools)',
    },
    description: {
      fr: 'Le même cœur métier est exposé via un serveur MCP natif (/mcp) testable ici en JSON-RPC 2.0, avec tutoriels prêts à copier pour brancher PulsePO dans Claude, ChatGPT, Gemini et Antigravity.',
      en: 'The exact same domain core is exposed as a native MCP server (/mcp) you can invoke live here over JSON-RPC 2.0, complete with copy-paste setup guides for Claude, ChatGPT, Gemini, and Antigravity.',
    },
    tryIt: {
      fr: 'La visite est terminée ! Vous pouvez la relancer à tout moment depuis le bouton « Visite guidée » en haut à droite.',
      en: 'Tour complete! You can replay it anytime using the "Guided tour" button in the top-right bar.',
    },
  },
];

export function pickTourText(copy: LocalizedCopy, locale: Locale): string {
  return locale === 'en' ? copy.en : copy.fr;
}
