import type { Locale } from '../i18n/messages';
import type { StrategyWeights } from '../types/api';
import type {
  CustomerSegment,
  FeedbackChannel,
  MemoryScope,
  MemoryTier,
  PrioritizationFramework,
  RuntimeMode,
  StrategyPreset,
} from '../types/domain';

export const CHANNEL_LABELS: Record<FeedbackChannel, string> = {
  email: 'Email',
  support_ticket: 'Ticket Support',
  in_app: 'In-App',
  community: 'Communauté',
};

export const SEGMENT_LABELS: Record<CustomerSegment, string> = {
  enterprise: 'Enterprise',
  mid_market: 'Mid-Market',
  smb: 'SMB',
};

export const MODE_LABELS: Record<RuntimeMode, string> = {
  hybrid: 'Hybride',
  ollama: 'Ollama local',
  openrouter: 'OpenRouter (Jev 1.16 + Gemma 4)',
  offline: 'Offline',
};

export const STRATEGY_PRESETS: Array<{
  id: StrategyPreset;
  label: string;
  subtitle: string;
  weights: StrategyWeights;
}> = [
  {
    id: 'balanced',
    label: 'Équilibré',
    subtitle: 'Compromis RICE, WSJF, System-1 et rétention ARR',
    weights: { rice: 0.4, wsjf: 0.3, decision_model: 0.2, arr_risk: 0.1 },
  },
  {
    id: 'enterprise_retention',
    label: 'Rétention Enterprise',
    subtitle: 'Sécurise les comptes >60k€ ARR & conformité SOC2/SSO',
    weights: { rice: 0.15, wsjf: 0.25, decision_model: 0.2, arr_risk: 0.4 },
  },
  {
    id: 'plg_growth',
    label: 'Croissance PLG / SMB',
    subtitle: 'Maximise activation self-serve, reach & quick wins',
    weights: { rice: 0.52, wsjf: 0.18, decision_model: 0.25, arr_risk: 0.05 },
  },
  {
    id: 'stability_debt',
    label: 'Stabilité & Sécurité',
    subtitle: 'Priorise résilience boards >2k cartes & dette critique',
    weights: { rice: 0.18, wsjf: 0.44, decision_model: 0.23, arr_risk: 0.15 },
  },
];

export const FRAMEWORKS: Array<{ id: PrioritizationFramework; label: string; hint: string }> = [
  { id: 'composite', label: 'Composite', hint: 'Score pondéré stratégie + System-1' },
  { id: 'rice', label: 'RICE', hint: '(Reach × Impact × Confidence) / Effort' },
  { id: 'wsjf', label: 'WSJF', hint: 'Cost of Delay / Job Size' },
  { id: 'moscow', label: 'MoSCoW', hint: 'Must / Should / Could / Won’t' },
];

export const MEMORY_TIER_LABELS: Record<MemoryTier, string> = {
  turn: 'Tour actif',
  sprint: 'Sprint',
  evergreen: 'Evergreen',
  inferred: 'Inférée',
};

export const MEMORY_SCOPE_LABELS: Record<MemoryScope, string> = {
  global: 'Global produit',
  enterprise: 'Enterprise',
  mid_market: 'Mid-Market',
  smb: 'SMB',
};

export function formatMoscowLabel(moscow: string): string {
  return moscow.toLowerCase() === 'wont' ? "Won't" : moscow;
}

export function moscowBadgeClass(moscow: string): string {
  const normalized = moscow.toLowerCase();
  if (normalized.startsWith('must')) {
    return 'bg-[#3730A3] text-white border-[#3730A3]';
  }
  if (normalized.startsWith('should')) {
    return 'bg-[#3730A3]/10 text-[#3730A3] border-[#3730A3]/25';
  }
  if (normalized.startsWith('could')) {
    return 'bg-[#9A5B32]/10 text-[#9A5B32] border-[#9A5B32]/25';
  }
  return 'bg-zinc-100 text-zinc-600 border-zinc-200';
}

export function segmentBadgeClass(segment: string): string {
  if (segment === 'enterprise') {
    return 'bg-[#3730A3]/10 text-[#3730A3] border-[#3730A3]/25';
  }
  if (segment === 'mid_market') {
    return 'bg-[#9A5B32]/10 text-[#9A5B32] border-[#9A5B32]/25';
  }
  return 'bg-zinc-100 text-zinc-700 border-zinc-200';
}

export function confidenceTone(
  confidenceRatio: number,
  locale: Locale = 'fr',
): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  if (confidenceRatio >= 0.8) {
    return {
      bg: 'bg-[#059669]/10',
      text: 'text-[#059669]',
      border: 'border-[#059669]/25',
      label: locale === 'en' ? 'High confidence' : 'Haute confiance',
    };
  }
  if (confidenceRatio >= 0.6) {
    return {
      bg: 'bg-[#D97706]/10',
      text: 'text-[#B45309]',
      border: 'border-[#D97706]/25',
      label: locale === 'en' ? 'Moderate confidence' : 'Confiance modérée',
    };
  }
  return {
    bg: 'bg-[#DC2626]/10',
    text: 'text-[#DC2626]',
    border: 'border-[#DC2626]/25',
    label: locale === 'en' ? 'Low calibration (<60%)' : 'Calibration faible (<60%)',
  };
}
