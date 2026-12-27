import { useState } from 'react';
import { CheckCircle2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import type { HarnessFeedbackResponse, HarnessTargetType } from '../../types/api';

interface HarnessFeedbackBarProps {
  targetType: HarnessTargetType;
  targetId: string;
  compact?: boolean;
  onSubmitted?: (response: HarnessFeedbackResponse) => void;
}

const REASON_TAGS: Array<{ value: string; fr: string; en: string }> = [
  { value: 'Priorité', fr: 'Priorité', en: 'Priority' },
  { value: 'Gherkin vague', fr: 'Gherkin vague', en: 'Vague Gherkin' },
  { value: 'Cas limite', fr: 'Cas limite', en: 'Edge case' },
  { value: 'Thème', fr: 'Thème', en: 'Theme' },
];

export function HarnessFeedbackBar({
  targetType,
  targetId,
  compact = false,
  onSubmitted,
}: HarnessFeedbackBarProps) {
  const { locale, t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const [showReasons, setShowReasons] = useState(false);
  const [sentRating, setSentRating] = useState<'up' | 'down' | null>(null);
  const [sentReason, setSentReason] = useState<string | null>(null);
  const [quorumLabel, setQuorumLabel] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function sendSignal(rating: 'up' | 'down', reasonTag?: string) {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await pulsepoApi.submitHarnessFeedback({
        target_type: targetType,
        target_id: targetId,
        signal_type: 'THUMBS_SIGNAL',
        rating,
        reason_tag: reasonTag,
      });
      setSentRating(rating);
      setSentReason(reasonTag ?? null);
      setShowReasons(false);
      setQuorumLabel(`${res.summary.total_events}/${res.summary.outer_loop_quorum}`);
      onSubmitted?.(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('Erreur enregistrement signal HITL', 'Failed to record HITL signal'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        compact ? 'pt-2 border-t border-[#E8E1DA]/70' : 'rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/70 px-3 py-2'
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] font-medium text-[#615C6B]">
          {t('Signal HITL Harness :', 'HITL Harness Signal:')}
        </span>

        {sentRating ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-[#059669]/25 bg-[#059669]/10 px-2 py-0.5 text-[11px] font-semibold text-[#065F46]">
            <CheckCircle2 className="h-3 w-3 text-[#059669]" />
            {sentRating === 'up'
              ? t('Validé utile', 'Marked helpful')
              : t(
                  `Correction signalée${sentReason ? ` · ${sentReason}` : ''}`,
                  `Correction flagged${sentReason ? ` · ${sentReason}` : ''}`,
                )}
            {quorumLabel && (
              <span className="ml-1 font-mono text-[10px] opacity-80">
                (Quorum {quorumLabel})
              </span>
            )}
          </span>
        ) : (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void sendSignal('up')}
              className="inline-flex items-center gap-1 rounded-md border border-[#E8E1DA] bg-white px-2 py-1 text-[11px] font-medium text-[#1A1A1A] transition hover:border-[#059669]/40 hover:text-[#059669] disabled:opacity-50"
            >
              <ThumbsUp className="h-3 w-3" />
              {t('Utile', 'Helpful')}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setShowReasons((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition disabled:opacity-50 ${
                showReasons
                  ? 'border-[#5E0028] bg-[#5E0028]/10 text-[#5E0028]'
                  : 'border-[#E8E1DA] bg-white text-[#1A1A1A] hover:border-[#5E0028]/40 hover:text-[#5E0028]'
              }`}
            >
              <ThumbsDown className="h-3 w-3" />
              {t('Corriger', 'Correct')}
            </button>
          </div>
        )}
      </div>

      {showReasons && !sentRating && (
        <div className="flex w-full flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#737373]">
            {t('Motif :', 'Reason:')}
          </span>
          {REASON_TAGS.map((tag) => (
            <button
              key={tag.value}
              type="button"
              disabled={submitting}
              onClick={() => void sendSignal('down', locale === 'en' ? tag.en : tag.fr)}
              className="rounded-md border border-[#5E0028]/30 bg-white px-2 py-0.5 text-[11px] font-medium text-[#5E0028] transition hover:bg-[#5E0028] hover:text-white disabled:opacity-50"
            >
              {locale === 'en' ? tag.en : tag.fr}
            </button>
          ))}
        </div>
      )}

      {error && <span className="text-[11px] text-[#DC2626]">{error}</span>}
    </div>
  );
}
