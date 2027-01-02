import {
  ArrowRight,
  ArrowUpRight,
  HelpCircle,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { pulsepoV2Api, type DevilsAdvocateResponse } from '../../api/v2';
import { DynamicPatchRenderer } from '../../genui/DynamicPatchRenderer';
import type { UIPatch } from '../../genui/schemas';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem, FeedbackItem } from '../../types/domain';
import { formatEur, getFeatureArr } from '../../utils/format';
import { MoSCoWBadge } from '../common/Badges';
import { AiSparkleBadge, BaseSlider } from '../ui/primitives';

interface DevilsAdvocateDrawerProps {
  feature: FeatureItem | null;
  rank: number | null;
  feedbackMap: Map<string, FeedbackItem>;
  hasStory: boolean;
  onJumpToFeedback: (feedbackId: string) => void;
  onGenerateStory: (featureId: string) => void;
}

export function DevilsAdvocateDrawer({
  feature,
  rank,
  feedbackMap,
  hasStory,
  onJumpToFeedback,
  onGenerateStory,
}: DevilsAdvocateDrawerProps) {
  const { locale, t } = useI18n();
  const baseEffort = Math.max(
    1,
    Math.min(13, Math.round(feature?.effort ?? (feature?.story_points ? feature.story_points / 2 : 3))),
  );
  const [override, setOverride] = useState<{
    featureId: string;
    effort: number;
    forceMust: boolean;
  } | null>(null);
  const [analysis, setAnalysis] = useState<{
    featureId: string;
    effort: number;
    forceMust: boolean;
    response: DevilsAdvocateResponse;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const simulatedEffort =
    feature && override?.featureId === feature.id ? override.effort : baseEffort;
  const forceMust = feature && override?.featureId === feature.id ? override.forceMust : false;

  function updateEffort(nextEffort: number) {
    if (!feature) return;
    setOverride({ featureId: feature.id, effort: nextEffort, forceMust });
  }

  function updateForceMust(nextForceMust: boolean) {
    if (!feature) return;
    setOverride({ featureId: feature.id, effort: simulatedEffort, forceMust: nextForceMust });
  }

  useEffect(() => {
    if (!feature) return;
    const controller = new AbortController();
    const featureId = feature.id;
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      pulsepoV2Api
        .runDevilsAdvocate({
          feature_id: featureId,
          simulated_effort: simulatedEffort,
          force_must: forceMust,
        })
        .then((res) => {
          if (!controller.signal.aborted) {
            setAnalysis({
              featureId,
              effort: simulatedEffort,
              forceMust,
              response: res,
            });
            setLoading(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, 140);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [feature, simulatedEffort, forceMust]);

  const patches = useMemo<UIPatch[]>(() => {
    if (!feature) return [];
    const matchesCurrent =
      analysis &&
      analysis.featureId === feature.id &&
      analysis.effort === simulatedEffort &&
      analysis.forceMust === forceMust;
    if (matchesCurrent && analysis.response.ui_patches.length > 0) {
      return analysis.response.ui_patches;
    }
    const ratio = baseEffort / Math.max(1, simulatedEffort);
    const simulatedRice = Number((feature.rice_score * ratio).toFixed(1));
    const currentRank = rank ?? feature.rank ?? 1;
    const simulatedRank = simulatedEffort > baseEffort + 1 ? currentRank + 1 : currentRank;
    const companies = new Set(
      (feature.feedback_ids ?? [])
        .map((id) => feedbackMap.get(id)?.company)
        .filter((c): c is string => Boolean(c)),
    );
    return [
      {
        op: 'upsert_node',
        node_id: `da-${feature.id}`,
        component: 'DevilsAdvocateDrawer',
        props: {
          feature_id: feature.id,
          feature_title: feature.title,
          reach_unit: t('utilisateurs / trimestre', 'users / quarter'),
          effort_confidence_label: t('Hypothèse IA · À valider par Dev', 'AI Estimate · Dev to confirm'),
          current_rice: feature.rice_score,
          simulated_rice: simulatedRice,
          current_rank: currentRank,
          simulated_rank: simulatedRank,
          sensitivity_summary:
            simulatedEffort !== baseEffort
              ? t(
                  `Avec un effort de ${simulatedEffort}j au lieu de ${baseEffort}j, le RICE passe de ${feature.rice_score.toFixed(1)} à ${simulatedRice.toFixed(1)}.`,
                  `At ${simulatedEffort}d effort instead of ${baseEffort}d, RICE shifts from ${feature.rice_score.toFixed(1)} to ${simulatedRice.toFixed(1)}.`,
                )
              : t(
                  'Déplacez le curseur Effort pour tester si le classement s’inverse en cas de dérive d’estimation.',
                  'Drag the Effort slider to test whether ranking flips under estimation drift.',
                ),
          distinct_customers: companies.size,
          single_customer_warning:
            companies.size === 1
              ? t(
                  'Attention : signal porté par un seul client — vérifiez sa représentativité segment.',
                  'Warning: signal backed by a single customer — check segment representativeness.',
                )
              : null,
          rice_bias_note: feature.is_security_compliance
            ? t(
                'Biais RICE détecté : la sécurité est pénalisée par son effort — MoSCoW la protège en Must.',
                'RICE bias detected: security is penalized by effort — MoSCoW protects it as Must.',
              )
            : null,
        },
      },
    ];
  }, [analysis, baseEffort, feature, feedbackMap, forceMust, rank, simulatedEffort, t]);

  if (!feature) {
    return (
      <aside className="po-card flex flex-col items-center justify-center gap-2 p-8 text-center">
        <HelpCircle className="h-6 w-6 text-[#737373]" />
        <p className="font-display text-xs font-semibold text-[#1B0442]">
          {t('Sélectionnez un sujet à challenger', 'Select an item to challenge')}
        </p>
        <p className="text-[11px] text-[#615C6B]">
          {t(
            'Simulez une variation d’Effort et mesurez le coût d’opportunité avant d’engager le sprint.',
            'Simulate an Effort shift and measure opportunity cost before committing the sprint.',
          )}
        </p>
      </aside>
    );
  }

  const sources = feature.feedback_ids ?? [];
  const arr = getFeatureArr(feature);

  return (
    <aside
      aria-label={t('Tiroir Avocat du diable', "Devil's Advocate drawer")}
      className="po-card flex flex-col overflow-hidden lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-92px)]"
    >
      <div className="flex-1 space-y-4 overflow-y-auto p-4 scrollbar-thin">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <AiSparkleBadge label={t('Avocat du diable', "Devil's Advocate")} tone="rose" />
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C50041]" />}
            </div>
            <h3 className="font-display text-sm font-bold text-[#1B0442]">{feature.title}</h3>
          </div>
          <MoSCoWBadge value={feature.moscow} />
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center">
          <MiniStat
            label={t('Reach (/trim.)', 'Reach (/qtr)')}
            value={String(feature.reach ?? '—')}
          />
          <MiniStat label={t('ARR exposé', 'ARR exposed')} value={formatEur(arr, locale)} />
          <MiniStat label="Points" value={`${feature.story_points ?? '—'} pts`} />
        </div>

        {/* Interactive What-If Controls (Base UI v1.0 Slider) */}
        <div className="space-y-2.5 rounded-xl border border-[#E8E1DA] bg-[#F7F3EF] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#1B0442]">
              {t('Simulation What-If · Effort', 'What-If Simulation · Effort')}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#C50041] tabular-nums">
                {simulatedEffort} {locale === 'en' ? 'd' : 'j'}
              </span>
              {simulatedEffort !== baseEffort && (
                <button
                  type="button"
                  onClick={() => updateEffort(baseEffort)}
                  aria-label={t('Réinitialiser l’effort', 'Reset effort')}
                  title={t('Réinitialiser', 'Reset')}
                  className="rounded p-0.5 text-[#615C6B] hover:bg-white hover:text-[#1B0442]"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <BaseSlider
            value={simulatedEffort}
            min={1}
            max={13}
            step={1}
            ariaLabel={t('Simuler l’effort en jours', 'Simulate effort in days')}
            onValueChange={updateEffort}
          />

          <div className="flex items-center justify-between text-[10px] font-mono text-[#737373] tabular-nums">
            <span>1{locale === 'en' ? 'd' : 'j'}</span>
            <span>
              {t('Initial :', 'Baseline:')} {baseEffort}
              {locale === 'en' ? 'd' : 'j'}
            </span>
            <span>13{locale === 'en' ? 'd' : 'j'}</span>
          </div>

          <label className="flex cursor-pointer items-center gap-2 pt-1 text-[11px] font-medium text-[#5E0028]">
            <input
              type="checkbox"
              checked={forceMust}
              onChange={(e) => updateForceMust(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#D8CEC5] accent-[#C50041]"
            />
            <span>
              {t(
                'Tester le coût d’opportunité d’un passage en Must',
                'Test opportunity cost of promoting to Must',
              )}
            </span>
          </label>
        </div>

        {/* Zod-Validated Generative UI Runtime Surface */}
        <DynamicPatchRenderer patches={patches} />

        {/* Traceable Customer Verbatims */}
        <div className="space-y-2 border-t border-[#E8E1DA] pt-3">
          <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
            {t(`Preuves clients liées (${sources.length})`, `Linked customer proofs (${sources.length})`)}
          </h4>
          {sources.length === 0 ? (
            <p className="text-[11px] text-[#737373]">
              {t('Aucun verbatim client rattaché.', 'No linked customer verbatim.')}
            </p>
          ) : (
            <div className="space-y-1.5">
              {sources.slice(0, 4).map((id) => {
                const fb = feedbackMap.get(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onJumpToFeedback(id)}
                    className="group flex w-full items-start justify-between gap-2 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] p-2 text-left transition hover:border-[#C50041]/40 hover:bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-[#FAE9F0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5E0028]">
                          [{id}]
                        </span>
                        {fb && (
                          <span className="truncate text-[11px] font-medium text-[#1A1A1A]">
                            {fb.company} · {formatEur(fb.arr_eur, locale)}
                          </span>
                        )}
                      </div>
                      {fb && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-[#615C6B]">“{fb.text}”</p>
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

      <div className="shrink-0 space-y-2 border-t border-[#E8E1DA] bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(27,4,66,0.05)]">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#615C6B]">
          <Lock className="h-3 w-3 text-[#5E0028]" />
          {t('Aucun changement sans validation PO', 'No change without PO confirmation')}
        </span>

        <button
          type="button"
          onClick={() => onGenerateStory(feature.id)}
          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#C50041] px-4 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028]"
        >
          {!hasStory && <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>
            {hasStory ? t('Voir la Story', 'View Story') : t('Générer la Story', 'Generate Story')}
          </span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </aside>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2 py-1.5">
      <span className="block text-[9px] text-[#737373]">{label}</span>
      <span className="font-mono text-[11px] font-semibold text-[#1B0442] tabular-nums">
        {value}
      </span>
    </div>
  );
}
