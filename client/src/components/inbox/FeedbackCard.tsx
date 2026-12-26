import { useState } from 'react';
import { ArrowUpRight, ShieldAlert, ShieldCheck, Tag } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FeedbackItem } from '../../types/domain';
import {
  formatDateTime,
  formatEur,
  getChurnRatio,
  getFeedbackAuthor,
  getFeedbackConfidence,
  getUrgencyMeta,
  isFeedbackQuarantined,
} from '../../utils/format';
import {
  ChannelBadge,
  ConfidencePill,
  QuarantinePill,
  SegmentBadge,
} from '../common/Badges';

interface FeedbackCardProps {
  feedback: FeedbackItem;
  linkedFeatureId?: string | null;
  highlighted?: boolean;
  onOpenFeature?: (featureId: string) => void;
  onReleaseQuarantine?: (feedbackId: string) => Promise<void>;
}

export function FeedbackCard({
  feedback,
  linkedFeatureId,
  highlighted = false,
  onOpenFeature,
  onReleaseQuarantine,
}: FeedbackCardProps) {
  const { locale, t } = useI18n();
  const [inspectOpen, setInspectOpen] = useState(false);
  const [releasing, setReleasing] = useState(false);
  const quarantined = isFeedbackQuarantined(feedback);
  const confidence = getFeedbackConfidence(feedback);
  const churnRatio = getChurnRatio(feedback);
  const urgency = getUrgencyMeta(feedback.urgency, locale);
  const featureId = linkedFeatureId ?? feedback.feature_id;

  const churnColor =
    churnRatio >= 0.7
      ? 'bg-[#DC2626]'
      : churnRatio >= 0.45
        ? 'bg-[#9A5B32]'
        : 'bg-[#059669]';

  return (
    <article
      id={`feedback-${feedback.id}`}
      className={`rounded-xl border p-4 transition ${
        quarantined
          ? 'border-[#DC2626]/40 bg-[#DC2626]/[0.03]'
          : highlighted
            ? 'border-[#3730A3] bg-[#3730A3]/[0.03] ring-2 ring-[#3730A3]/20'
            : 'border-[#E5E2DC] bg-white hover:border-[#D4CFC5]'
      }`}
    >
      {/* Top Meta Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded bg-[#F8F7F4] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#18181B] border border-[#E5E2DC]">
            {feedback.id}
          </span>
          <ChannelBadge channel={feedback.channel} />
          <SegmentBadge segment={feedback.segment} />
          <span className="inline-flex items-center rounded-md border border-[#E5E2DC] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#18181B]">
            {formatEur(feedback.arr_eur, locale)} ARR
          </span>
          {quarantined && <QuarantinePill reason={feedback.injection_reason} />}
        </div>

        <div className="flex items-center gap-2">
          <ConfidencePill confidence={confidence} label="S1" />
          {feedback.created_at && (
            <span className="text-[11px] text-[#71717A]">
              {formatDateTime(feedback.created_at, locale)}
            </span>
          )}
        </div>
      </div>

      {/* Author & Company */}
      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <p className="text-xs font-semibold text-[#18181B]">
          {getFeedbackAuthor(feedback)}{' '}
          <span className="font-normal text-[#71717A]">· {feedback.company}</span>
        </p>
        {feedback.theme && !quarantined && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3730A3]">
            <Tag className="h-3 w-3" />
            {feedback.theme}
          </span>
        )}
      </div>

      {/* Verbatim Text */}
      <p
        className={`mt-2 text-xs leading-relaxed ${
          quarantined
            ? 'font-mono text-[#991B1B] line-through decoration-[#DC2626]/40'
            : 'text-[#27272A]'
        }`}
      >
        “{feedback.text}”
      </p>

      {/* Quarantine Explanation OR Signal Bars */}
      {quarantined ? (
        <div className="mt-3 space-y-2 rounded-lg border border-[#DC2626]/25 bg-white/90 px-3 py-2 text-[11px] text-[#991B1B]">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-1 items-start gap-2">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
              <div>
                <span className="font-semibold">
                  {t('Contenu isolé par Layer 0 (PO-I07) : ', 'Content isolated by Layer 0 (PO-I07): ')}
                </span>
                <span>
                  {feedback.injection_reason ||
                    t(
                      'Tentative de contournement d’instructions détectée. Exclu du scoring RICE/WSJF et de la mémoire.',
                      'Instruction override attempt detected. Excluded from RICE/WSJF scoring and memory.',
                    )}
                </span>
              </div>
            </div>

            {onReleaseQuarantine && !inspectOpen && (
              <button
                type="button"
                onClick={() => setInspectOpen(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#DC2626]/30 bg-white px-2 py-1 text-[11px] font-semibold text-[#991B1B] transition hover:bg-[#DC2626]/10"
              >
                <ShieldCheck className="h-3 w-3" />
                {t('Inspecter / Lever quarantaine', 'Inspect / Release quarantine')}
              </button>
            )}
          </div>

          {onReleaseQuarantine && inspectOpen && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DC2626]/20 pt-2">
              <span className="font-medium text-[#18181B]">
                {t('Confirmer faux positif (PO-I09) ? ', 'Confirm false positive (PO-I09)? ')}
                <span className="font-normal text-[#52525B]">
                  {t(
                    'Ré-inclut ce signal dans le scoring après validation humaine.',
                    'Re-includes this signal in scoring after human approval.',
                  )}
                </span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={releasing}
                  onClick={() => setInspectOpen(false)}
                  className="rounded-md border border-[#E5E2DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:bg-[#F8F7F4]"
                >
                  {t('Annuler', 'Cancel')}
                </button>
                <button
                  type="button"
                  disabled={releasing}
                  onClick={async () => {
                    setReleasing(true);
                    try {
                      await onReleaseQuarantine(feedback.id);
                      setInspectOpen(false);
                    } finally {
                      setReleasing(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[#3730A3] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-[#4338CA] disabled:opacity-50"
                >
                  <ShieldCheck className="h-3 w-3" />
                  {releasing
                    ? t('Levée…', 'Releasing…')
                    : t('Confirmer faux positif (PO-I09)', 'Confirm false positive (PO-I09)')}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC]/70 pt-2.5">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#71717A]">{t('Urgence', 'Urgency')}</span>
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                  urgency.high
                    ? 'bg-[#9A5B32]/12 text-[#9A5B32]'
                    : 'bg-[#F8F7F4] text-[#18181B]'
                }`}
              >
                {urgency.label}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[#71717A]">{t('Risque churn', 'Churn risk')}</span>
              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#E5E2DC]">
                <div
                  className={`h-full rounded-full ${churnColor}`}
                  style={{ width: `${Math.round(churnRatio * 100)}%` }}
                />
              </div>
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#52525B]">
                {typeof feedback.churn_risk === 'boolean'
                  ? feedback.churn_risk
                    ? t('Élevé', 'High')
                    : t('Faible', 'Low')
                  : `${Math.round(churnRatio * 100)}%`}
              </span>
            </div>
          </div>

          {featureId && onOpenFeature && (
            <button
              type="button"
              onClick={() => onOpenFeature(featureId)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium text-[#3730A3] transition hover:bg-[#3730A3]/8"
            >
              Feature {featureId}
              <ArrowUpRight className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}
