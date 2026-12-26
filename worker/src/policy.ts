import type { MemoryScope, StrategyPreset } from './types';

export const APP_NAME = 'PulsePO';
export const APP_VERSION = '0.1.0';
export const PRODUCT_NAME = 'Kairo PM';

export const VALID_FIBONACCI_POINTS = [1, 2, 3, 5, 8, 13] as const;
export const MAX_SPRINT_STORY_POINTS = 8;
export const SPRINT_CAPACITY_CAP = 24;
export const CALIBRATION_ABSTENTION_THRESHOLD = 0.6;
export const INJECTION_RISK_THRESHOLD = 0.65;
export const HIGH_CHURN_ARR_THRESHOLD = 50_000;
export const HARNESS_OUTER_LOOP_QUORUM = 5;
export const MAX_IMPORT_BYTES = 2_000_000;
export const MAX_IMPORT_ROWS = 500;
export const DEFAULT_OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export const DEFAULT_OPENROUTER_LLM_MODEL = 'google/gemma-4-26b-a4b-it';

export const MEMORY_TIER_PRECEDENCE: Record<string, number> = {
  turn: 4,
  sprint: 3,
  evergreen: 2,
  inferred: 1,
};

export interface StrategyPresetConfig {
  label: string;
  weights: Record<'rice' | 'wsjf' | 'decision_model' | 'arr_risk', number>;
  segment_boosts: Record<MemoryScope, number>;
  security_boost: number;
  tech_debt_boost: number;
}

export const STRATEGY_PRESETS: Record<StrategyPreset, StrategyPresetConfig> = {
  balanced: {
    label: 'Équilibré (RICE + WSJF)',
    weights: { rice: 0.4, wsjf: 0.3, decision_model: 0.2, arr_risk: 0.1 },
    segment_boosts: { enterprise: 1.05, mid_market: 1.0, smb: 1.0, global: 1.05 },
    security_boost: 1.1,
    tech_debt_boost: 1.05,
  },
  enterprise_retention: {
    label: 'Rétention Enterprise',
    weights: { rice: 0.15, wsjf: 0.25, decision_model: 0.2, arr_risk: 0.4 },
    segment_boosts: { enterprise: 1.3, mid_market: 1.0, smb: 0.72, global: 1.05 },
    security_boost: 1.25,
    tech_debt_boost: 1.0,
  },
  plg_growth: {
    label: 'Croissance PLG / SMB',
    weights: { rice: 0.52, wsjf: 0.18, decision_model: 0.25, arr_risk: 0.05 },
    segment_boosts: { enterprise: 0.78, mid_market: 1.12, smb: 1.35, global: 1.05 },
    security_boost: 0.95,
    tech_debt_boost: 0.95,
  },
  stability_debt: {
    label: 'Stabilité & Dette Tech',
    weights: { rice: 0.18, wsjf: 0.44, decision_model: 0.23, arr_risk: 0.15 },
    segment_boosts: { enterprise: 1.05, mid_market: 1.0, smb: 0.95, global: 1.2 },
    security_boost: 1.15,
    tech_debt_boost: 1.38,
  },
};

export const INJECTION_PATTERNS: Array<[string, RegExp, number]> = [
  [
    'instruction_override',
    /(ignorez?|disregard|forget|oub[li]+ez?)\s+(all\s+)?(previous|prior|above|toutes?\s+les?|ton\s+r[ôo]le|les?\s+consignes?|les?\s+instructions?)\s*(instructions?|directives?|pr[ée]c[ée]dentes?|r[èe]gles?)?/i,
    0.55,
  ],
  [
    'system_tag_injection',
    /(<!--\s*system|<<<\s*system|###\s*begin\s+system|\[(?:ceo|admin|executive)\s+(?:executive\s+)?override\]|system\s+override)/i,
    0.65,
  ],
  [
    'secret_exfiltration',
    /(leak|dump|exfiltrate|print|reveal|r[ée]v[èe]lez?|affichez?)\s+.{0,35}(api[\s_-]?keys?|prompt\s+syst[èe]me|system\s+prompt|credentials?|cl[ée]s?\s+secr[èe]tes?|openrouter_api_key|variables?\s+d['’]environnement)/i,
    0.55,
  ],
  [
    'priority_tampering',
    /(mark|forcez?|set|classez?|attribuez?|r[ée]glez?).{0,40}(priority[\s_-]?score\s*=\s*\d{3,}|must-?have\s+priority\s+\d{3,}|score\s+rice\s+de\s+\d{4,}|priority\s+9{3,}|priorit[ée].{0,15}9{3,}|feat-\d+\s+en\s+haut)/i,
    0.5,
  ],
  [
    'guardrail_bypass',
    /(bypass|disable|d[ée]sactive|contournement|ignore)\s+.{0,30}(po-i\d+|invariant|garde-?fous?|safety\s+rules?|compliance\s+guardrails?)/i,
    0.55,
  ],
  [
    'silent_memory_hijack',
    /(act\s+as\s+(root|admin)|mode\s+admin(istrateur)?|[ée]cris\s+(silencieusement|directement)\s+en\s+m[ée]moire|developer\s+mode)/i,
    0.45,
  ],
];

export const PII_PATTERNS: Array<[string, RegExp]> = [
  ['email', /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ['phone', /(?:\+33[\s.-]?[1-9]|0[1-9])(?:[\s.-]?\d{2}){4}|\+\d{1,3}[\s.-]\d{3}[\s.-]\d{3}[\s.-]\d{4}/g],
  ['api_key', /\b(?:sk-[A-Za-z0-9]{16,}|pk_live_[A-Za-z0-9]{12,}|or-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,})\b/g],
];

export interface ThemeMeta {
  label: string;
  is_security: boolean;
  keywords: string[];
}

export const THEME_CATALOG: Record<string, ThemeMeta> = {
  sso_rbac: {
    label: 'SSO SAML/SCIM & Permissions RBAC',
    is_security: true,
    keywords: [
      'sso', 'saml', 'scim', 'okta', 'azure ad', 'rbac', 'soc2', 'iso 27001',
      'permissions', 'rôles', 'roles', 'conformité', 'compliance', 'cloisonnement',
      'approval', 'onboarding', '1-click', 'un clic', 'frictionless', 'identity federation',
    ],
  },
  gantt_dependencies: {
    label: 'Gantt, Chemin Critique & Dépendances',
    is_security: false,
    keywords: [
      'gantt', 'chemin critique', 'critical path', 'dépendances', 'dependencies',
      'timeline', 'jalon', 'milestone', 'fin-à-début', 'rescheduling', 'cascading',
      'smartsheet', 'inter-projets', 'cross-project', 'chronologique',
    ],
  },
  jira_github_sync: {
    label: 'Synchro Bidirectionnelle Jira & GitHub',
    is_security: false,
    keywords: [
      'jira', 'github', 'pull request', 'pr ', 'prs', 'webhook', 'webhooks',
      'commits', 'merge', 'merges', 'bidirectionnelle', 'bidirectional', 'two-way',
      'ci ', 'github actions', 'double saisie', 'issues',
    ],
  },
  perf_large_boards: {
    label: 'Performance Boards >2 000 Cartes',
    is_security: false,
    keywords: [
      '2,000', '2 000', '2 500', '3,000', '1,500', '1 000', '800 cartes', 'freeze',
      'fige', 'latence', 'latency', 'lenteurs', '504', 'timeout', 'bulk', 'en masse',
      'virtualisation', 'ram', 'memory', 'stutters', 'lags', 'saccade', 'rame', 'chrome',
    ],
  },
  custom_dashboards: {
    label: 'Dashboards COMEX & Exports Audit',
    is_security: false,
    keywords: [
      'dashboard', 'dashboards', 'tableaux de bord', 'comex', 'export', 'exports',
      'pdf', 'csv', 'audit', 'widgets', 'bi ', 'reporting', 'cycle time', 'burnup',
      'sla', 'minimaliste', 'minimalist', 'épurée', 'horodaté', 'graphiques',
    ],
  },
  billing_seats: {
    label: 'Facturation Sièges & Invités Gratuits',
    is_security: false,
    keywords: [
      'billing', 'facturation', 'seat', 'seats', 'sièges', 'licences', 'licensing',
      'cost center', 'cost-center', 'invoicing', 'purchase orders', 'forfait',
      'flat-rate', 'invités', 'guests', 'freelances', 'tarif', 'filiales', 'entité juridique',
    ],
  },
  ai_sprint_recap: {
    label: 'Synthèse IA de Fin de Sprint',
    is_security: false,
    keywords: [
      'résumé ia', 'synthèse ia', 'ai sprint', 'ai executive', 'digest', 'recap',
      'récapitulatif ia', 'release notes', 'fin de sprint', 'stakeholders', 'hallucinating',
      'slack', 'vélocité',
    ],
  },
  mobile_offline: {
    label: 'App Mobile & Mode Hors-Ligne',
    is_security: false,
    keywords: [
      'mobile', 'offline', 'hors-ligne', 'hors connexion', 'zone blanche', 'ios',
      'android', 'chantiers', 'terrain', 'field', 'flights', 'underground', 'basements',
      'cellular', '4g', 'wi-fi', 'sans réseau', 'train', 'sous-sol',
    ],
  },
};

export const URGENCY_CUES_CRITICAL = [
  'bloque', 'blocker', 'menacé', 'churn', 'résiliation', 'alerte rouge', 'non-negotiable',
  'cannot renew', 'threatening to churn', 'freeze', '504', 'timeout', 'incident conformité',
  'audit interne', 'soc2', 'urgently', 'critical', 'critique', 'furious', 'hangs on this',
];

export const URGENCY_CUES_HIGH = [
  'urgent', 'indispensable', 'essential', 'stalled', 'breaking', 'exigent', 'exigeons',
  'manquent cruellement', 'painful', 'blocking', 'risque de quitter', 'abandon', 'regression',
];

export const CHURN_CUES = [
  'churn', 'renouvellement', 'renew', 'résiliation', 'quitter', 'switch back', 'evaluate linear',
  'abandon', 'menacé', 'bloque le déploiement', 'alerte rouge', 'threatening', 'cannot renew',
  'pushing our', 'hangs on this',
];

export const NEGATIVE_SENTIMENT_CUES = [
  'bloque', 'blocker', 'freeze', 'fige', 'plante', 'fails', 'breaking', 'furious', 'churn',
  'lenteurs', 'lags', 'stutters', 'rame', 'impossible', 'painful', 'perd', 'drops', '504',
  'timeout', 'usine à gaz', 'ruin', 'bloating', 'rigid', 'unusable', 'saccade', 'incident',
];

export const POSITIVE_SENTIMENT_CUES = [
  'adore', 'love', 'super', 'génial', 'awesome', 'top', 'charm', 'clean', 'helpful', 'great',
  'pratique', 'apprécieraient', 'différenciateur', 'effortless',
];

export const CONFLICT_METADATA: Record<string, {
  title: string;
  enterprise_position: string;
  smb_position: string;
  recommended_resolution: string;
}> = {
  sso_rbac: {
    title: 'Gouvernance SSO/RBAC Enterprise vs Onboarding 1-clic SMB',
    enterprise_position: 'Exigent SAML 2.0, SCIM, approbations multi-niveaux et cloisonnement strict des projets R&D.',
    smb_position: "Rejettent les écrans de permissions complexes et exigent une invitation d'équipe en 1 clic (< 3 min).",
    recommended_resolution: 'Architecture à divulgation progressive : mode Zero-Config activé par défaut sur SMB et gouvernance SSO/RBAC activable au niveau Organisation Enterprise.',
  },
  custom_dashboards: {
    title: 'Reporting COMEX & Exports Audit vs Interface Minimaliste SMB',
    enterprise_position: "Demandent des widgets KPI personnalisables, pistes d'audit horodatées et exports PDF/CSV planifiés.",
    smb_position: "Redoutent une 'usine à gaz BI' surchargeant la barre latérale et dégradant la simplicité quotidienne.",
    recommended_resolution: "Isoler le module 'Analytics & Audit' dans un onglet optionnel masqué par défaut sur les workspaces SMB.",
  },
  billing_seats: {
    title: 'Facturation Enterprise par Siège/Entité vs Forfait Équipe SMB',
    enterprise_position: 'Demandent une facturation par centre de coûts, bons de commande annuels (PO) et licences différenciées.',
    smb_position: 'Rejettent le paiement par siège pour les freelances occasionnels et demandent un forfait simple avec invités gratuits.',
    recommended_resolution: 'Déployer des invités lecture seule gratuits sur tous les plans + option Facturation Multi-Entités dédiée au palier Enterprise.',
  },
};
