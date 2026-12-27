import {
  AlertTriangle,
  Cpu,
  Mail,
  MessageSquare,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Zap,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { CHANNEL_I18N, SEGMENT_I18N } from '../../i18n/messages';
import type { FeedbackChannel, PipelineTrace } from '../../types/domain';
import {
  formatLatency,
  formatPercent,
  formatUsd,
  getTraceCost,
  getTraceIterations,
  getTraceModel,
  getTraceTier,
  normalizeRatio,
} from '../../utils/format';
import {
  confidenceTone,
  formatMoscowLabel,
  moscowBadgeClass,
  segmentBadgeClass,
} from '../../utils/ui';

export function MoSCoWBadge({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold tracking-tight ${moscowBadgeClass(value)}`}
    >
      {formatMoscowLabel(value)}
    </span>
  );
}

export function SegmentBadge({ segment }: { segment: string }) {
  const { locale } = useI18n();
  const label = SEGMENT_I18N[locale][segment as keyof (typeof SEGMENT_I18N)['fr']] ?? segment;
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${segmentBadgeClass(segment)}`}
    >
      {label}
    </span>
  );
}

export function ChannelBadge({ channel }: { channel: FeedbackChannel | string }) {
  const { locale } = useI18n();
  const label = CHANNEL_I18N[locale][channel as FeedbackChannel] ?? channel;
  const Icon =
    channel === 'email'
      ? Mail
      : channel === 'support_ticket' || channel === 'ticket'
        ? Ticket
        : channel === 'community'
          ? Users
          : MessageSquare;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[#E8E1DA] bg-[#FFFCF9] px-2 py-0.5 text-[11px] font-medium text-[#615C6B]">
      <Icon className="h-3 w-3 text-[#737373]" />
      {label}
    </span>
  );
}

export function ConfidencePill({
  confidence,
  label = 'Calib.',
}: {
  confidence: number;
  label?: string;
}) {
  const { locale } = useI18n();
  const ratio = normalizeRatio(confidence);
  const tone = confidenceTone(ratio, locale);
  return (
    <span
      title={`${tone.label} (${formatPercent(ratio, 0)})`}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium tabular-nums ${tone.bg} ${tone.text} ${tone.border}`}
    >
      {ratio < 0.6 && <AlertTriangle className="h-3 w-3" />}
      <span>{label}</span>
      <span className="font-semibold">{formatPercent(ratio, 0)}</span>
    </span>
  );
}

export function RoutingTierPill({ tier }: { tier?: string }) {
  const { t } = useI18n();
  if (!tier) return null;
  const lower = tier.toLowerCase();
  const isTier0 = lower.includes('0') || lower.includes('det');
  const isTier2 = lower.includes('2') || lower.includes('llm') || lower.includes('recursive');

  const label = isTier0
    ? t('Tier 0 · Déterministe', 'Tier 0 · Deterministic')
    : isTier2
      ? t('Tier 2 · LLM Réflexion', 'Tier 2 · LLM Reflection')
      : 'Tier 1 · System-1 SLM';

  const style = isTier0
    ? 'bg-emerald-50 text-[#059669] border-[#059669]/25'
    : isTier2
      ? 'bg-[#C50041]/10 text-[#C50041] border-[#C50041]/25'
      : 'bg-[#5E0028]/10 text-[#5E0028] border-[#5E0028]/25';

  const Icon = isTier0 ? Zap : isTier2 ? Sparkles : Cpu;

  return (
    <span
      title={tier}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${style}`}
    >
      <Icon className="h-3 w-3" />
      {label}
    </span>
  );
}

export function QuarantinePill({ reason }: { reason?: string | null }) {
  const { t } = useI18n();
  return (
    <span
      title={reason ?? t('Prompt injection détectée et isolée (PO-I07)', 'Prompt injection detected and isolated (PO-I07)')}
      className="inline-flex items-center gap-1 rounded-md border border-[#DC2626]/30 bg-[#DC2626]/10 px-2 py-0.5 text-[11px] font-semibold text-[#DC2626]"
    >
      <ShieldAlert className="h-3.5 w-3.5" />
      {t('Quarantaine · PO-I07', 'Quarantine · PO-I07')}
    </span>
  );
}

export function SecurityVetoPill({ reason }: { reason?: string | null }) {
  const { t } = useI18n();
  return (
    <span
      title={reason ?? t('Veto Sécurité / Conformité actif (PO-I08)', 'Security / Compliance veto active (PO-I08)')}
      className="inline-flex items-center gap-1 rounded-md border border-[#059669]/30 bg-[#059669]/10 px-2 py-0.5 text-[11px] font-semibold text-[#059669]"
    >
      <ShieldCheck className="h-3.5 w-3.5" />
      {t('Veto Sécurité · PO-I08', 'Security Veto · PO-I08')}
    </span>
  );
}

export function TraceBar({ trace }: { trace?: PipelineTrace | null }) {
  const { t } = useI18n();
  if (!trace) return null;
  const tier = getTraceTier(trace);
  const model = getTraceModel(trace);
  const cost = getTraceCost(trace);
  const iterations = getTraceIterations(trace);

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs text-[#615C6B]">
      <span className="font-semibold text-[#1A1A1A]">{t('Trace pipeline', 'Pipeline trace')}</span>
      {tier && <RoutingTierPill tier={tier} />}
      {trace.provider_used && (
        <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] border border-[#E8E1DA]">
          {trace.provider_used}
        </span>
      )}
      {model && (
        <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] border border-[#E8E1DA]">
          {model}
        </span>
      )}
      {typeof trace.latency_ms === 'number' && (
        <span className="tabular-nums font-mono text-[11px]">
          {formatLatency(trace.latency_ms)}
        </span>
      )}
      <span className="tabular-nums font-mono text-[11px] text-[#059669]">
        {formatUsd(cost)}
      </span>
      {iterations > 0 && (
        <span className="tabular-nums text-[11px]">{iterations} iter.</span>
      )}
    </div>
  );
}
