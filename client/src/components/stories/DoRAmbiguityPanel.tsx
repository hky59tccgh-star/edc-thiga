import {
  CheckSquare,
  Code2,
  Loader2,
  Palette,
  Scissors,
  Square,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { pulsepoV2Api, type StoryDoRResponse } from '../../api/v2';
import { useI18n } from '../../i18n/I18nContext';
import { AiSparkleBadge, ProactiveBadge, SectionBadge, SurfaceCard } from '../ui/primitives';

interface DoRAmbiguityPanelProps {
  featureId: string | null;
  storyPoints?: number | null;
  initialDor?: StoryDoRResponse | null;
  embedded?: boolean;
  resolvedIds?: Record<string, boolean>;
  onToggleResolved?: (id: string) => void;
}

interface QuestionItem {
  id: string;
  role: 'tech_lead' | 'designer';
  text: string;
}

export function DoRAmbiguityPanel({
  featureId,
  storyPoints,
  initialDor = null,
  embedded = false,
  resolvedIds: controlledResolvedIds,
  onToggleResolved,
}: DoRAmbiguityPanelProps) {
  const { t } = useI18n();
  const [fetchedDor, setFetchedDor] = useState<StoryDoRResponse | null>(null);
  const [settledFeatureId, setSettledFeatureId] = useState<string | null>(null);
  const [internalResolvedIds, setInternalResolvedIds] = useState<Record<string, boolean>>({});

  const resolvedIds = controlledResolvedIds ?? internalResolvedIds;

  const hasInitialDor = Boolean(initialDor && initialDor.feature_id === featureId);
  const dor = hasInitialDor
    ? initialDor
    : fetchedDor?.feature_id === featureId
      ? fetchedDor
      : null;
  const loading = Boolean(featureId && !hasInitialDor && settledFeatureId !== featureId);

  useEffect(() => {
    if (!featureId || hasInitialDor) return;
    const controller = new AbortController();
    pulsepoV2Api
      .getStoryDoR(featureId, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setFetchedDor(res);
          setSettledFeatureId(featureId);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSettledFeatureId(featureId);
        }
      });

    return () => controller.abort();
  }, [featureId, hasInitialDor]);

  if (!featureId) return null;

  const techQuestions =
    dor?.open_questions_tech && dor.open_questions_tech.length > 0
      ? dor.open_questions_tech
      : [
          t(
            'Quels contrats API ou webhooks existants doivent rester rétrocompatibles ?',
            'Which existing API contracts or webhooks must remain backward-compatible?',
          ),
          t(
            'Quelle stratégie de rollback ou feature flag prévoir en production ?',
            'What rollback or feature-flag strategy is required in production?',
          ),
        ];

  const designQuestions =
    dor?.open_questions_design && dor.open_questions_design.length > 0
      ? dor.open_questions_design
      : [
          t(
            'Quels états vides, d’erreur et de permission doivent être maquetés avant sprint ?',
            'Which empty, error, and permission states must be designed before sprint?',
          ),
        ];

  const questions: QuestionItem[] = [
    ...techQuestions.slice(0, 2).map((text, idx) => ({
      id: `${featureId}-tech-${idx}`,
      role: 'tech_lead' as const,
      text,
    })),
    ...designQuestions.slice(0, 1).map((text, idx) => ({
      id: `${featureId}-design-${idx}`,
      role: 'designer' as const,
      text,
    })),
  ];

  const resolvedCount = questions.filter((q) => Boolean(resolvedIds[q.id])).length;
  const baseScore = dor?.ready_score_pct ?? 72;
  const effectiveScore = Math.min(100, Math.round(baseScore + resolvedCount * 9));
  const needsSplit = Boolean(dor?.mvp_split?.required || (storyPoints && storyPoints > 8));
  const splitSlices =
    dor?.mvp_split?.proposed_slices && dor.mvp_split.proposed_slices.length > 0
      ? dor.mvp_split.proposed_slices
      : [
          {
            title: t('Lot 1 · Incrément MVP cœur', 'Slice 1 · Core MVP increment'),
            points: 5,
            scope: t('Parcours nominal sécurisé & testable en production', 'Secured nominal path testable in production'),
          },
          {
            title: t('Lot 2 · Automatisation & cas avancés', 'Slice 2 · Automation & advanced cases'),
            points: 8,
            scope: t('Synchronisation avancée, audit et cas limites', 'Advanced sync, audit, and edge cases'),
          },
        ];

  function toggleResolved(id: string) {
    if (onToggleResolved) {
      onToggleResolved(id);
    } else {
      setInternalResolvedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    }
  }

  const content = (
    <div className="space-y-4">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <ProactiveBadge label={t('Détecté auto', 'Auto-detected')} />
            <p className="text-[11px] text-[#615C6B]">
              {t(
                'Questions à lever avec Tech Lead & Design avant engagement.',
                'Questions to resolve with Tech Lead & Design before commitment.',
              )}
            </p>
          </div>
          {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#C50041]" />}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
                {t('Zones d’ombre · Refinement (DoR)', 'Open Questions · Refinement (DoR)')}
              </h3>
              <ProactiveBadge label={t('Détecté auto', 'Auto-detected')} />
            </div>
            <p className="mt-0.5 text-[11px] text-[#615C6B]">
              {t(
                '3 questions à lever avec Tech Lead & Design avant engagement.',
                '3 questions to resolve with Tech Lead & Design before commitment.',
              )}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C50041]" />}
            <SectionBadge tone={effectiveScore >= 85 ? 'emerald' : 'amber'}>
              <span className="font-mono tabular-nums">{effectiveScore}% DoR</span>
            </SectionBadge>
          </div>
        </div>
      )}

      <ul className="space-y-2">
        {questions.map((q) => {
          const checked = Boolean(resolvedIds[q.id]);
          const isTech = q.role === 'tech_lead';
          return (
            <li key={q.id}>
              <button
                type="button"
                aria-pressed={checked}
                onClick={() => toggleResolved(q.id)}
                className={`flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                  checked
                    ? 'border-[#A7F3D0] bg-[#ECFDF5]/60 text-[#047857]'
                    : 'border-[#E8E1DA] bg-[#FFFCF9] text-[#1A1A1A] hover:border-[#C50041]/35'
                }`}
              >
                {checked ? (
                  <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
                ) : (
                  <Square className="mt-0.5 h-4 w-4 shrink-0 text-[#737373]" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isTech
                        ? 'bg-[#1B0442]/8 text-[#1B0442]'
                        : 'bg-[#FAE9F0] text-[#5E0028]'
                    }`}
                  >
                    {isTech ? (
                      <Code2 className="h-2.5 w-2.5" aria-hidden="true" />
                    ) : (
                      <Palette className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    {isTech ? 'Tech Lead' : 'Designer'}
                  </span>
                  <p className={`text-xs leading-snug ${checked ? 'line-through opacity-80' : ''}`}>
                    {q.text}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>

      {needsSplit && (
        <div className="space-y-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <ProactiveBadge label={t('Détecté auto', 'Auto-detected')} />
              <AiSparkleBadge label={t('Découpage MVP proposé', 'Suggested MVP Split')} tone="amber" />
            </div>
            <span className="font-mono text-[11px] font-bold text-[#B45309] tabular-nums">
              {dor?.mvp_split?.total_points ?? storyPoints ?? 13} pts → 2 {t('lots', 'slices')}
            </span>
          </div>
          <div className="space-y-1.5">
            {splitSlices.map((slice, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[#FDE68A] bg-white px-2.5 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1B0442]">
                    <Scissors className="h-3 w-3 text-[#B45309]" />
                    {slice.title}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#B45309] tabular-nums">
                    {slice.points} pts
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#615C6B]">{slice.scope}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return content;

  return <SurfaceCard className="p-4">{content}</SurfaceCard>;
}
