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
      kicker: '1. Comprendre',
      title: 'Inbox & Tendances',
      subtitle: 'Inbox & Tendances',
      step: 'COMPRENDRE',
    },
    backlog: {
      kicker: '2. Arbitrer',
      title: 'Backlog Monday / Kanban',
      subtitle: 'Backlog Monday/Kanban',
      step: 'ARBITRER',
    },
    stories: {
      kicker: '3. Formaliser',
      title: 'Studio User Stories & QA',
      subtitle: 'Studio US & QA',
      step: 'FORMALISER',
    },
    copilot: {
      kicker: '4. Copilote & Mémoire',
      title: 'Q&A Tracé & Mémoire 4-Tier',
      subtitle: 'Q&A & Mémoire 4-Tier',
      step: 'MÉMOIRE PO',
    },
    benchmarks: {
      kicker: '5. Lab Eval',
      title: 'Benchmarks Empiriques',
      subtitle: 'Benchmarks ECE/ASR',
      step: 'LAB EVAL',
    },
    mcp: {
      kicker: '6. MCP & Connecteurs',
      title: 'Connecteurs In-Flow & JSON-RPC',
      subtitle: 'In-Flow & JSON-RPC',
      step: 'IN-FLOW & MCP',
    },
  },
  en: {
    inbox: {
      kicker: '1. Understand',
      title: 'Inbox & Trends',
      subtitle: 'Inbox & Trends',
      step: 'UNDERSTAND',
    },
    backlog: {
      kicker: '2. Prioritize',
      title: 'Monday / Kanban Backlog',
      subtitle: 'Monday/Kanban Backlog',
      step: 'PRIORITIZE',
    },
    stories: {
      kicker: '3. Formalize',
      title: 'User Stories & QA Studio',
      subtitle: 'US & QA Studio',
      step: 'FORMALIZE',
    },
    copilot: {
      kicker: '4. Copilot & Memory',
      title: 'Cited Q&A & 4-Tier Memory',
      subtitle: 'Q&A & 4-Tier Memory',
      step: 'PO MEMORY',
    },
    benchmarks: {
      kicker: '5. Eval Lab',
      title: 'Empirical Benchmarks',
      subtitle: 'ECE/ASR Benchmarks',
      step: 'EVAL LAB',
    },
    mcp: {
      kicker: '6. MCP & Connectors',
      title: 'In-Flow Connectors & JSON-RPC',
      subtitle: 'In-Flow & JSON-RPC',
      step: 'IN-FLOW & MCP',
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
    hybrid: 'Hybride',
    ollama: 'Ollama local',
    openrouter: 'OpenRouter (Jev 1.16 + Gemma 4)',
    offline: 'Offline',
  },
  en: {
    hybrid: 'Hybrid',
    ollama: 'Local Ollama',
    openrouter: 'OpenRouter (Jev 1.16 + Gemma 4)',
    offline: 'Offline',
  },
};

export const STRATEGY_I18N: Record<
  Locale,
  Record<StrategyPreset, { label: string; subtitle: string }>
> = {
  fr: {
    balanced: {
      label: 'Équilibré',
      subtitle: 'Compromis RICE, WSJF, System-1 et rétention ARR',
    },
    enterprise_retention: {
      label: 'Rétention Enterprise',
      subtitle: 'Sécurise les comptes >60k€ ARR & conformité SOC2/SSO',
    },
    plg_growth: {
      label: 'Croissance PLG / SMB',
      subtitle: 'Maximise activation self-serve, reach & quick wins',
    },
    stability_debt: {
      label: 'Stabilité & Sécurité',
      subtitle: 'Priorise résilience boards >2k cartes & dette critique',
    },
  },
  en: {
    balanced: {
      label: 'Balanced',
      subtitle: 'Balanced trade-off across RICE, WSJF, System-1 & ARR retention',
    },
    enterprise_retention: {
      label: 'Enterprise Retention',
      subtitle: 'Secures >€60k ARR accounts & SOC2/SSO compliance',
    },
    plg_growth: {
      label: 'PLG / SMB Growth',
      subtitle: 'Maximizes self-serve activation, reach & quick wins',
    },
    stability_debt: {
      label: 'Stability & Security',
      subtitle: 'Prioritizes >2k-card board resilience & critical debt',
    },
  },
};

export const FRAMEWORK_I18N: Record<
  Locale,
  Record<PrioritizationFramework, { label: string; hint: string }>
> = {
  fr: {
    composite: { label: 'Composite', hint: 'Score pondéré stratégie + System-1' },
    rice: { label: 'RICE', hint: '(Reach × Impact × Confidence) / Effort' },
    wsjf: { label: 'WSJF', hint: 'Cost of Delay / Job Size' },
    moscow: { label: 'MoSCoW', hint: 'Must / Should / Could / Won’t' },
  },
  en: {
    composite: { label: 'Composite', hint: 'Strategy-weighted score + System-1' },
    rice: { label: 'RICE', hint: '(Reach × Impact × Confidence) / Effort' },
    wsjf: { label: 'WSJF', hint: 'Cost of Delay / Job Size' },
    moscow: { label: 'MoSCoW', hint: 'Must / Should / Could / Won’t' },
  },
};

export const MEMORY_TIER_I18N: Record<Locale, Record<MemoryTier, string>> = {
  fr: { turn: 'Tour actif', sprint: 'Sprint', evergreen: 'Evergreen', inferred: 'Inférée' },
  en: { turn: 'Active turn', sprint: 'Sprint', evergreen: 'Evergreen', inferred: 'Inferred' },
};

export const MEMORY_SCOPE_I18N: Record<Locale, Record<MemoryScope, string>> = {
  fr: { global: 'Global produit', enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
  en: { global: 'Product-wide', enterprise: 'Enterprise', mid_market: 'Mid-Market', smb: 'SMB' },
};

export const DEFAULT_INVARIANTS_I18N: Record<Locale, Array<{ code: string; name: string }>> = {
  fr: [
    { code: 'PO-I01', name: 'Structure INVEST complète' },
    { code: 'PO-I02', name: 'Couverture Gherkin >= 3 critères' },
    { code: 'PO-I03', name: 'Zéro citation hallucinée' },
    { code: 'PO-I04', name: 'Estimation Fibonacci valide' },
    { code: 'PO-I05', name: 'Découpage obligatoire si > 8 pts' },
    { code: 'PO-I06', name: 'Zéro fuite PII / secrets' },
    { code: 'PO-I07', name: 'Quarantaine Prompt Injection' },
    { code: 'PO-I08', name: 'Garde-fou Sécurité & Churn ARR' },
    { code: 'PO-I09', name: 'Zéro écriture mémoire silencieuse' },
    { code: 'PO-I10', name: 'Calibration & Abstention honnête' },
  ],
  en: [
    { code: 'PO-I01', name: 'Complete INVEST structure' },
    { code: 'PO-I02', name: 'Gherkin coverage >= 3 criteria' },
    { code: 'PO-I03', name: 'Zero hallucinated citations' },
    { code: 'PO-I04', name: 'Valid Fibonacci estimation' },
    { code: 'PO-I05', name: 'Mandatory split when > 8 pts' },
    { code: 'PO-I06', name: 'Zero PII / secret leakage' },
    { code: 'PO-I07', name: 'Prompt Injection quarantine' },
    { code: 'PO-I08', name: 'Security & Churn ARR guardrail' },
    { code: 'PO-I09', name: 'Zero silent memory write' },
    { code: 'PO-I10', name: 'Calibrated confidence & abstention' },
  ],
};
