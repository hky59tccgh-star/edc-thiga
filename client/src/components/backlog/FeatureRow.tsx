import { ArrowRight, CheckCircle2, FileText } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem } from '../../types/domain';
import {
  formatEur,
  getFeatureArr,
  getFeatureConfidence,
  isFeatureSecurityVeto,
} from '../../utils/format';
import { ConfidencePill, MoSCoWBadge, SecurityVetoPill } from '../common/Badges';

interface FeatureRowProps {
  feature: FeatureItem;
  rank: number;
  selected: boolean;
  hasStory: boolean;
  inRecommendedSprint?: boolean;
  onSelect: () => void;
  onOpenStory: () => void;
}

export function FeatureRow({
  feature,
  rank,
  selected,
  hasStory,
  inRecommendedSprint = false,
  onSelect,
  onOpenStory,
}: FeatureRowProps) {
  const { locale, t } = useI18n();
  const arr = getFeatureArr(feature);
  const confidence = getFeatureConfidence(feature);
  const sources = feature.feedback_ids ?? [];
  const securityVeto = isFeatureSecurityVeto(feature);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`rounded-xl border p-4 transition ${
        selected
          ? 'border-[#C50041] bg-[#C50041]/[0.03] ring-2 ring-[#C50041]/15'
          : 'border-[#E8E1DA] bg-white hover:border-[#D8CEC5] hover:shadow-xs'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
              rank === 1
                ? 'bg-[#C50041] text-white'
                : rank <= 3
                  ? 'bg-[#C50041]/12 text-[#C50041]'
                  : 'bg-[#FFFCF9] text-[#615C6B] border border-[#E8E1DA]'
            }`}
          >
            #{rank}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <MoSCoWBadge value={feature.moscow} />
              <span className="font-mono text-[11px] text-[#737373]">{feature.id}</span>
              {typeof feature.story_points === 'number' && (
                <span className="rounded bg-[#FFFCF9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#615C6B] border border-[#E8E1DA]">
                  {feature.story_points} pts
                </span>
              )}
              {securityVeto && <SecurityVetoPill reason={feature.guardrail_applied} />}
              {inRecommendedSprint && (
                <span className="rounded-md border border-[#C50041]/25 bg-[#C50041]/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#C50041]">
                  {t('Sprint actif', 'Active sprint')}
                </span>
              )}
              {hasStory && (
                <span className="inline-flex items-center gap-1 rounded-md border border-[#059669]/25 bg-[#059669]/8 px-1.5 py-0.5 text-[10px] font-semibold text-[#059669]">
                  <CheckCircle2 className="h-3 w-3" />
                  {t('Story prête', 'Story ready')}
                </span>
              )}
            </div>

            <h3 className="mt-1.5 text-sm font-semibold text-[#1A1A1A]">{feature.title}</h3>

            {feature.description && (
              <p className="mt-1 line-clamp-2 text-xs text-[#615C6B]">{feature.description}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <MetricPill label="Composite" value={feature.composite_score.toFixed(1)} primary />
          <MetricPill label="RICE" value={feature.rice_score.toFixed(1)} />
          <MetricPill label="WSJF" value={feature.wsjf_score.toFixed(1)} />
          <MetricPill label={t('ARR à risque', 'ARR at risk')} value={formatEur(arr, locale)} tone="copper" />
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E1DA]/70 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <ConfidencePill confidence={confidence} label={t('Fiabilité', 'Confidence')} />
          <span className="rounded bg-[#FFFCF9] px-2 py-0.5 font-mono text-[11px] text-[#615C6B] border border-[#E8E1DA] tabular-nums">
            Decision: {feature.decision_score.toFixed(1)}
          </span>
          <span className="text-[11px] text-[#737373]">
            {t(
              `${sources.length} feedback${sources.length > 1 ? 's' : ''} tracé${sources.length > 1 ? 's' : ''}`,
              `${sources.length} linked feedback${sources.length > 1 ? 's' : ''}`,
            )}
          </span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenStory();
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[#C50041]/25 bg-white px-2.5 py-1 text-xs font-semibold text-[#C50041] transition hover:bg-[#C50041] hover:text-white"
        >
          <FileText className="h-3.5 w-3.5" />
          {hasStory ? t('Voir la Story', 'View Story') : t('Générer Story', 'Generate Story')}
          <ArrowRight className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function MetricPill({
  label,
  value,
  primary = false,
  tone = 'default',
}: {
  label: string;
  value: string;
  primary?: boolean;
  tone?: 'default' | 'copper';
}) {
  return (
    <div
      className={`min-w-[68px] rounded-lg border px-2.5 py-1.5 text-right ${
        primary
          ? 'border-[#C50041]/25 bg-[#C50041]/7'
          : 'border-[#E8E1DA] bg-[#FFFCF9]/70'
      }`}
    >
      <span className="block text-[10px] font-medium text-[#737373]">{label}</span>
      <span
        className={`font-mono text-xs font-bold tabular-nums ${
          primary
            ? 'text-[#C50041]'
            : tone === 'copper'
              ? 'text-[#5E0028]'
              : 'text-[#1A1A1A]'
        }`}
      >
        {value}
      </span>
    </div>
  );
}
