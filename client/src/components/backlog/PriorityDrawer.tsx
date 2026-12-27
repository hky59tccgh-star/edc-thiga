import {
  ArrowRight,
  ArrowUpRight,
  HelpCircle,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem, FeedbackItem } from '../../types/domain';
import {
  formatEur,
  getFeatureArr,
  getFeatureConfidence,
  isFeatureSecurityVeto,
} from '../../utils/format';
import {
  ConfidencePill,
  MoSCoWBadge,
  SecurityVetoPill,
  SegmentBadge,
} from '../common/Badges';

interface PriorityDrawerProps {
  feature: FeatureItem | null;
  rank: number | null;
  feedbackMap: Map<string, FeedbackItem>;
  hasStory: boolean;
  onJumpToFeedback: (feedbackId: string) => void;
  onGenerateStory: (featureId: string) => void;
}

export function PriorityDrawer({
  feature,
  rank,
  feedbackMap,
  hasStory,
  onJumpToFeedback,
  onGenerateStory,
}: PriorityDrawerProps) {
  const { locale, t } = useI18n();
  if (!feature) {
    return (
      <aside className="po-card flex flex-col items-center justify-center gap-2 p-8 text-center">
        <HelpCircle className="h-6 w-6 text-[#737373]" />
        <p className="text-xs font-semibold text-[#1A1A1A]">
          {t('Sélectionnez une feature du backlog', 'Select a backlog feature')}
        </p>
        <p className="text-[11px] text-[#737373]">
          {t(
            'Inspectez la traçabilité exacte des feedbacks, les paramètres RICE/WSJF et lancez la rédaction INVEST.',
            'Inspect exact feedback citations, RICE/WSJF parameters, and launch INVEST authoring.',
          )}
        </p>
      </aside>
    );
  }

  const sources = feature.feedback_ids ?? [];
  const arr = getFeatureArr(feature);
  const confidence = getFeatureConfidence(feature);
  const securityVeto = isFeatureSecurityVeto(feature);

  return (
    <aside className="po-card sticky top-[72px] flex max-h-[calc(100vh-92px)] flex-col overflow-hidden">
      {/* Scrollable Contextual Evidence Body */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 scrollbar-thin">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#C50041]">
              {t('Pourquoi cette priorité ?', 'Why this priority?')}{' '}
              {rank ? `· ${t('Rang', 'Rank')} #${rank}` : ''}
            </span>
            <h3 className="mt-1 text-sm font-bold text-[#1A1A1A]">{feature.title}</h3>
          </div>
          <MoSCoWBadge value={feature.moscow} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] p-2.5">
            <span className="text-[10px] text-[#737373]">Composite / RICE / WSJF</span>
            <p className="mt-0.5 font-mono text-xs font-bold text-[#1A1A1A] tabular-nums">
              {feature.composite_score.toFixed(1)} · {feature.rice_score.toFixed(1)} ·{' '}
              {feature.wsjf_score.toFixed(1)}
            </p>
          </div>
          <div className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] p-2.5">
            <span className="text-[10px] text-[#737373]">{t('ARR à risque', 'ARR at risk')}</span>
            <p className="mt-0.5 font-mono text-xs font-bold text-[#5E0028] tabular-nums">
              {formatEur(arr, locale)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-center">
          <MiniStat label="Reach" value={String(feature.reach ?? '—')} />
          <MiniStat label="Impact" value={String(feature.impact ?? '—')} />
          <MiniStat label="Effort" value={`${feature.effort ?? '—'}${locale === 'en' ? 'd' : 'j'}`} />
          <MiniStat label="Points" value={`${feature.story_points ?? '—'}pt`} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConfidencePill confidence={confidence} label="System-1" />
          {securityVeto && <SecurityVetoPill reason={feature.guardrail_applied} />}
          {feature.segment_focus && feature.segment_focus !== 'global' && (
            <SegmentBadge segment={feature.segment_focus} />
          )}
        </div>

        {securityVeto && (
          <div className="flex items-start gap-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-3 text-xs text-[#047857]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
            <div>
              <p className="font-semibold">
                {t('Garde-fou Sécurité & Churn actif (PO-I08)', 'Security & Churn Guardrail Active (PO-I08)')}
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed">
                {feature.guardrail_applied ||
                  t(
                    'Les exigences de sécurité, conformité et rétention critique ne peuvent pas être déclassées sous Must/Should.',
                    'Security, compliance, and critical churn items cannot be downgraded below Must/Should.',
                  )}
              </p>
            </div>
          </div>
        )}

        {feature.rationale && (
          <div className="space-y-1">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
              {t('Justification d’arbitrage', 'Prioritization rationale')}
            </h4>
            <p className="text-xs leading-relaxed text-[#27272A]">{feature.rationale}</p>
          </div>
        )}

        <div className="space-y-2 border-t border-[#E8E1DA] pt-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
              {t(`Traçabilité sources (${sources.length})`, `Source citations (${sources.length})`)}
            </h4>
            <span className="font-mono text-[10px] text-[#737373]">PO-I03</span>
          </div>

          {sources.length === 0 ? (
            <p className="text-[11px] text-[#737373]">
              {t('Aucun feedback source rattaché.', 'No linked feedback sources.')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {sources.map((id) => {
                const fb = feedbackMap.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onJumpToFeedback(id)}
                    className="group flex w-full items-start justify-between gap-2 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9]/70 p-2 text-left transition hover:border-[#C50041]/40 hover:bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#FAE9F0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#C50041]">
                          [{id}]
                        </span>
                        {fb && (
                          <span className="truncate text-[11px] font-medium text-[#1A1A1A]">
                            {fb.company} · {formatEur(fb.arr_eur, locale)}
                          </span>
                        )}
                      </div>
                      {fb && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-[#615C6B]">
                          “{fb.text}”
                        </p>
                      )}
                    </div>
                    <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#737373] group-hover:text-[#C50041]" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sticky PO-I09 Confirmation Footer */}
      <div className="shrink-0 space-y-2.5 border-t border-[#E8E1DA] bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(24,24,27,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#615C6B]">
            <Lock className="h-3 w-3 text-[#C50041]" />
            {t('Zéro écriture silencieuse · PO-I09', 'Zero silent write · PO-I09')}
          </span>
          <span className="rounded-full bg-[#F7F3EF] px-2 py-0.5 font-mono text-[9px] font-semibold text-[#615C6B]">
            {t('Action PO', 'PO Action')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onGenerateStory(feature.id)}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-md bg-[#C50041] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028]"
        >
          <span>{hasStory ? t('Voir la US', 'View Story') : t('Générer User Story', 'Generate User Story')}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-[#E8E1DA] bg-white px-2 py-1">
      <span className="block text-[9px] text-[#737373]">{label}</span>
      <span className="font-mono text-[11px] font-semibold text-[#1A1A1A] tabular-nums">
        {value}
      </span>
    </div>
  );
}
