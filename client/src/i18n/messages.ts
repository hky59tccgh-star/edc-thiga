import type {
  CustomerSegment,
  FeedbackChannel,
  MemoryScope,
  MemoryTier,
  PrioritizationFramework,
  RuntimeMode,
  StrategyPreset,
  WorkspaceTab,
} from '../types/domain';

export type Locale = 'fr' | 'en';

export const STAGE_LABELS: Record<
  Locale,
  Record<WorkspaceTab, { kicker: string; title: string; subtitle: string; step: string }>
> = {
  fr: {
    inbox: {
      kicker: '1. Retours clients',
      title: 'Retours clients & tendances',
      subtitle: 'Signaux & tensions',
      step: 'RETOURS',
    },
    backlog: {
      kicker: '2. Priorisation',
      title: 'Arbitrage du backlog',
      subtitle: 'Tableau & Kanban sprint',
      step: 'PRIORISATION',
    },
    stories: {
      kicker: '3. User Stories',
      title: 'Rédaction & scénarios QA',
      subtitle: 'Spécifications & QA',
      step: 'USER STORIES',
    },
    copilot: {
      kicker: '4. Copilote & Règles',
      title: 'Copilote & règles produit',
      subtitle: 'Questions & règles produit',
      step: 'COPILOTE',
    },
    integrations: {
      kicker: 'Intégrations',
      title: 'Outils connectés & imports',
      subtitle: 'Zendesk, Slack, Jira, Linear',
      step: 'INTÉGRATIONS',
    },
  },
  en: {
    inbox: {
      kicker: '1. Customer Feedback',
      title: 'Customer Feedback & Trends',
      subtitle: 'Signals & tensions',
      step: 'FEEDBACK',
    },
    backlog: {
      kicker: '2. Prioritization',
      title: 'Backlog Prioritization',
      subtitle: 'Table & Sprint Kanban',
      step: 'PRIORITIZE',
    },
    stories: {
      kicker: '3. User Stories',
      title: 'User Stories & QA Specs',
      subtitle: 'Specs & QA',
      step: 'STORIES',
    },
    copilot: {
      kicker: '4. Copilot & Rules',
      title: 'Product Copilot & Rules',
      subtitle: 'Product Q&A & rules',
      step: 'COPILOT',
    },
    integrations: {
      kicker: 'Integrations',
      title: 'Connected Tools & Imports',
      subtitle: 'Zendesk, Slack, Jira, Linear',
      step: 'INTEGRATIONS',
    },
  },
};

export const CHANNEL_I18N: Record<Locale, Record<FeedbackChannel, string>> = {
  fr: {
    email: 'Email',
    support_ticket: 'Ticket Support',
    in_app: 'In-App',
    community: 'Communauté',
  },
  en: {
    email: 'Email',
    support_ticket: 'Support Ticket',
    in_app: 'In-App',
    community: 'Community',
  },
};

export const SEGMENT_I18N: Record<Locale, Record<CustomerSegment, string>> = {
  fr: { enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
  en: { enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
};

export const MODE_I18N: Record<Locale, Record<RuntimeMode, string>> = {
  fr: {
    hybrid: 'Standard',
    ollama: 'Local',
    openrouter: 'Avancé',
    offline: 'Rapide',
  },
  en: {
    hybrid: 'Standard',
    ollama: 'Local',
    openrouter: 'Advanced',
    offline: 'Fast',
  },
};

export const STRATEGY_I18N: Record<
  Locale,
  Record<StrategyPreset, { label: string; subtitle: string }>
> = {
  fr: {
    balanced: {
      label: 'Équilibré',
      subtitle: 'Compromis entre portée client, urgence et revenu protégé',
    },
    enterprise_retention: {
      label: 'Rétention Enterprise',
      subtitle: 'Sécurise les comptes > 60 k€ ARR & la conformité SOC2 / SSO',
    },
    plg_growth: {
      label: 'Croissance PLG / SMB',
      subtitle: 'Maximise l’activation self-serve, l’adoption et les quick wins',
    },
    stability_debt: {
      label: 'Stabilité & Performance',
      subtitle: 'Priorise la fluidité des grands tableaux & la fiabilité produit',
    },
  },
  en: {
    balanced: {
      label: 'Balanced',
      subtitle: 'Balanced trade-off across reach, urgency, and revenue protection',
    },
    enterprise_retention: {
      label: 'Enterprise Retention',
      subtitle: 'Secures >€60k ARR accounts & SOC2 / SSO compliance',
    },
    plg_growth: {
      label: 'PLG / SMB Growth',
      subtitle: 'Maximizes self-serve activation, reach & quick wins',
    },
    stability_debt: {
      label: 'Stability & Performance',
      subtitle: 'Prioritizes large-board smoothness & core reliability',
    },
  },
};

export const FRAMEWORK_I18N: Record<
  Locale,
  Record<PrioritizationFramework, { label: string; hint: string }>
> = {
  fr: {
    composite: { label: 'Score global', hint: 'Priorité pondérée selon la stratégie choisie' },
    rice: { label: 'RICE', hint: '(Portée × Impact × Confiance) / Effort' },
    wsjf: { label: 'WSJF', hint: 'Coût du délai / Taille du sujet' },
    moscow: { label: 'MoSCoW', hint: 'Must / Should / Could / Won’t' },
  },
  en: {
    composite: { label: 'Overall Score', hint: 'Weighted priority for the selected strategy' },
    rice: { label: 'RICE', hint: '(Reach × Impact × Confidence) / Effort' },
    wsjf: { label: 'WSJF', hint: 'Cost of Delay / Job Size' },
    moscow: { label: 'MoSCoW', hint: 'Must / Should / Could / Won’t' },
  },
};

export const MEMORY_TIER_I18N: Record<Locale, Record<MemoryTier, string>> = {
  fr: { turn: 'Session', sprint: 'Sprint actif', evergreen: 'Règle durable', inferred: 'Suggérée' },
  en: { turn: 'Session', sprint: 'Active sprint', evergreen: 'Durable rule', inferred: 'Suggested' },
};

export const MEMORY_SCOPE_I18N: Record<Locale, Record<MemoryScope, string>> = {
  fr: { global: 'Tout le produit', enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
  en: { global: 'Product-wide', enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
};

export const DEFAULT_INVARIANTS_I18N: Record<Locale, Array<{ code: string; name: string }>> = {
  fr: [
    { code: 'PO-I01', name: 'Format User Story INVEST complet' },
    { code: 'PO-I02', name: 'Critères d’acceptation Gherkin (≥ 3) + scénarios QA' },
    { code: 'PO-I03', name: 'Sources clients vérifiées dans le backlog' },
    { code: 'PO-I04', name: 'Estimation en points Fibonacci valide' },
    { code: 'PO-I05', name: 'Découpage proposé si > 8 points' },
    { code: 'PO-I06', name: 'Aucune donnée personnelle exposée' },
    { code: 'PO-I07', name: 'Contenus suspects exclus des sources' },
    { code: 'PO-I10', name: 'Niveau de fiabilité vérifié' },
  ],
  en: [
    { code: 'PO-I01', name: 'Complete INVEST User Story structure' },
    { code: 'PO-I02', name: 'Gherkin acceptance criteria (≥ 3) + QA scenarios' },
    { code: 'PO-I03', name: 'Verified customer feedback sources' },
    { code: 'PO-I04', name: 'Valid Fibonacci story point estimate' },
    { code: 'PO-I05', name: 'Split suggested when > 8 points' },
    { code: 'PO-I06', name: 'No personal data exposed' },
    { code: 'PO-I07', name: 'Suspicious content excluded from sources' },
    { code: 'PO-I10', name: 'Reliability level checked' },
  ],
};
