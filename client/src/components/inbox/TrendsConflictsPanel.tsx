import { ArrowUpRight, Flame, GitCompareArrows, TrendingUp } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { SegmentConflict, TrendItem } from '../../types/domain';
import { formatEur } from '../../utils/format';

interface TrendsConflictsPanelProps {
  trends: TrendItem[];
  conflicts: SegmentConflict[];
  onSelectFeedbackId: (id: string) => void;
}

export function TrendsConflictsPanel({
  trends,
  conflicts,
  onSelectFeedbackId,
}: TrendsConflictsPanelProps) {
  const { locale, t } = useI18n();
  return (
    <aside className="space-y-4">
      {/* Recurring Motifs & Trends */}
      <div className="po-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#18181B]">
              {t('Motifs récurrents & Tendances', 'Recurring Motifs & Trends')}
            </h3>
          </div>
          <span className="font-mono text-[11px] text-[#71717A]">{trends.length}</span>
        </div>

        {trends.length === 0 ? (
          <p className="mt-3 text-xs text-[#71717A]">
            {t('Lancez une analyse pour agréger les motifs récurrents.', 'Run an analysis to aggregate recurring motifs.')}
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {trends.map((trend, idx) => {
              const label = trend.label ?? trend.theme;
              const isSpike = trend.velocity_pct >= 20;

              return (
                <div
                  key={`${trend.theme}-${idx}`}
                  className="rounded-lg border border-[#E5E2DC] bg-[#F8F7F4]/70 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#18181B]">{label}</p>
                      <p className="mt-0.5 text-[11px] text-[#52525B]">
                        {trend.feedback_count}{' '}
                        {t(
                          trend.feedback_count > 1 ? 'signaux' : 'signal',
                          trend.feedback_count > 1 ? 'signals' : 'signal',
                        )}{' '}
                        ·{' '}
                        <span className="font-semibold text-[#18181B] tabular-nums">
                          {formatEur(trend.total_arr_eur, locale)}
                        </span>{' '}
                        ARR
                        {typeof trend.at_risk_arr_eur === 'number' && trend.at_risk_arr_eur > 0 && (
                          <span className="text-[#9A5B32]">
                            {' '}
                            ({formatEur(trend.at_risk_arr_eur, locale)} {t('à risque', 'at risk')})
                          </span>
                        )}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                        isSpike
                          ? 'bg-[#9A5B32]/12 text-[#9A5B32]'
                          : 'bg-white text-[#52525B] border border-[#E5E2DC]'
                      }`}
                    >
                      {isSpike && <Flame className="h-2.5 w-2.5" />}
                      {trend.velocity_pct > 0
                        ? `+${Math.round(trend.velocity_pct)}%`
                        : `${Math.round(trend.velocity_pct)}%`}
                    </span>
                  </div>
                  {trend.summary && (
                    <p className="mt-1.5 text-[11px] leading-relaxed text-[#52525B]">
                      {trend.summary}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inter-segment Conflicts */}
      <div className="po-card p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-4 w-4 text-[#9A5B32]" />
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#18181B]">
              {t('Conflits inter-segments', 'Cross-Segment Conflicts')}
            </h3>
          </div>
          <span className="rounded-full bg-[#9A5B32]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[#9A5B32]">
            {t('Tension Segment', 'Segment Conflict')}
          </span>
        </div>

        {conflicts.length === 0 ? (
          <p className="mt-3 text-xs text-[#71717A]">
            {t(
              'Aucune tension Enterprise vs SMB détectée sur les signaux actifs.',
              'No Enterprise vs SMB tension detected on active signals.',
            )}
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {conflicts.map((conflict) => {
              const allIds = [
                ...(conflict.enterprise_feedback_ids ?? []),
                ...(conflict.smb_feedback_ids ?? []),
              ];
              const totalStake =
                (conflict.enterprise_arr_eur ?? 0) + (conflict.smb_arr_eur ?? 0);

              return (
                <div
                  key={conflict.id}
                  className="rounded-lg border border-[#9A5B32]/30 bg-[#9A5B32]/[0.04] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-[#18181B]">{conflict.title}</h4>
                    {totalStake > 0 && (
                      <span className="shrink-0 font-mono text-[11px] font-semibold text-[#9A5B32] tabular-nums">
                        {formatEur(totalStake, locale)}
                      </span>
                    )}
                  </div>

                  <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11px]">
                    {conflict.enterprise_position && (
                      <div className="rounded bg-white px-2.5 py-1.5 border border-[#E5E2DC]">
                        <span className="font-semibold text-[#3730A3]">
                          Enterprise ({formatEur(conflict.enterprise_arr_eur, locale)}) :{' '}
                        </span>
                        <span className="text-[#52525B]">{conflict.enterprise_position}</span>
                      </div>
                    )}
                    {conflict.smb_position && (
                      <div className="rounded bg-white px-2.5 py-1.5 border border-[#E5E2DC]">
                        <span className="font-semibold text-[#9A5B32]">
                          SMB ({formatEur(conflict.smb_arr_eur, locale)}) :{' '}
                        </span>
                        <span className="text-[#52525B]">{conflict.smb_position}</span>
                      </div>
                    )}
                  </div>

                  {conflict.recommended_resolution && (
                    <div className="mt-2 rounded-md border border-[#3730A3]/20 bg-white px-2.5 py-2 text-[11px]">
                      <span className="font-semibold text-[#3730A3]">
                        {t('Arbitrage recommandé : ', 'Recommended trade-off: ')}
                      </span>
                      <span className="text-[#18181B]">{conflict.recommended_resolution}</span>
                    </div>
                  )}

                  {allIds.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {allIds.slice(0, 6).map((fbId) => (
                        <button
                          key={fbId}
                          type="button"
                          onClick={() => onSelectFeedbackId(fbId)}
                          className="inline-flex items-center gap-0.5 rounded border border-[#E5E2DC] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#3730A3] hover:border-[#3730A3]/40"
                        >
                          {fbId}
                          <ArrowUpRight className="h-2.5 w-2.5" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
