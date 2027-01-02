import { Columns3, Download, Rows3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import {
  applyBacklogPredicate,
  buildBacklogPredicateChips,
  deriveProactiveBacklogFilters,
  parseBacklogFilterQuery,
  type BacklogFilterPredicate,
} from '../../genui/filter_schema';
import { useI18n } from '../../i18n/I18nContext';
import type { StrategyWeights } from '../../types/api';
import type {
  FeatureItem,
  FeedbackItem,
  PrioritizationFramework,
  StrategyPreset,
  UserStory,
} from '../../types/domain';
import { EmptyState } from '../common/EmptyState';
import { CapacityGauge } from '../ui/primitives';
import { SmartFilterBar } from '../ui/SmartFilterBar';
import { BacklogKanban } from './BacklogKanban';
import { BacklogTable } from './BacklogTable';
import { DevilsAdvocateDrawer } from './DevilsAdvocateDrawer';
import { StrategyBar } from './StrategyBar';

interface BacklogViewProps {
  features: FeatureItem[];
  feedbacks: FeedbackItem[];
  stories: UserStory[];
  selectedFeatureId: string | null;
  activePreset: StrategyPreset;
  activeFramework: PrioritizationFramework;
  weights: StrategyWeights;
  isPrioritizing: boolean;
  explanationSummary: string | null;
  recommendedSprintIds: string[];
  recommendedSprintPoints: number | null;
  sprintCapacity: number | null;
  onSelectFeature: (featureId: string) => void;
  onSelectPreset: (preset: StrategyPreset) => void;
  onSelectFramework: (framework: PrioritizationFramework) => void;
  onApplyWeights: (weights: StrategyWeights) => void;
  onJumpToFeedback: (feedbackId: string) => void;
  onOpenStoryStudio: (featureId: string) => void;
}

const MOSCOW_ORDER: Record<string, number> = {
  must: 0,
  should: 1,
  could: 2,
  wont: 3,
  "won't": 3,
};

export function BacklogView({
  features,
  feedbacks,
  stories,
  selectedFeatureId,
  activePreset,
  activeFramework,
  weights,
  isPrioritizing,
  explanationSummary,
  recommendedSprintIds,
  recommendedSprintPoints,
  sprintCapacity,
  onSelectFeature,
  onSelectPreset,
  onSelectFramework,
  onApplyWeights,
  onJumpToFeedback,
  onOpenStoryStudio,
}: BacklogViewProps) {
  const { locale, t } = useI18n();
  const [viewMode, setViewMode] = useState<'matrix' | 'kanban'>('matrix');
  const [backlogFilterInput, setBacklogFilterInput] = useState('');
  const [aiPredicate, setAiPredicate] = useState<BacklogFilterPredicate>({});
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);

  const feedbackMap = useMemo(
    () => new Map(feedbacks.map((fb) => [fb.id, fb])),
    [feedbacks],
  );

  const storyFeatureIds = useMemo(
    () => new Set(stories.map((s) => s.feature_id)),
    [stories],
  );

  const recommendedSet = useMemo(
    () => new Set(recommendedSprintIds),
    [recommendedSprintIds],
  );

  const sortedFeatures = useMemo(() => {
    const list = [...features];
    if (activeFramework === 'rice') {
      list.sort((a, b) => b.rice_score - a.rice_score);
    } else if (activeFramework === 'wsjf') {
      list.sort((a, b) => b.wsjf_score - a.wsjf_score);
    } else if (activeFramework === 'moscow') {
      list.sort((a, b) => {
        const ma = MOSCOW_ORDER[a.moscow.toLowerCase()] ?? 4;
        const mb = MOSCOW_ORDER[b.moscow.toLowerCase()] ?? 4;
        if (ma !== mb) return ma - mb;
        return b.composite_score - a.composite_score;
      });
    } else {
      list.sort((a, b) => (a.rank || 99) - (b.rank || 99) || b.composite_score - a.composite_score);
    }
    return list;
  }, [features, activeFramework]);

  const proactiveSuggestions = useMemo(
    () => deriveProactiveBacklogFilters(sortedFeatures, feedbacks, locale),
    [sortedFeatures, feedbacks, locale],
  );
  const activeAiChips = useMemo(
    () => buildBacklogPredicateChips(aiPredicate, locale),
    [aiPredicate, locale],
  );
  const displayedFeatures = useMemo(() => {
    let list =
      activeAiChips.length > 0
        ? applyBacklogPredicate(sortedFeatures, feedbacks, aiPredicate)
        : sortedFeatures;

    const trimmed = backlogFilterInput.trim();
    if (!trimmed) return list;

    const liveCompiled = parseBacklogFilterQuery(trimmed, locale);
    const p = liveCompiled.predicate;
    const hasStructuredCriteria = Boolean(
      p.moscow ||
        p.only_security ||
        p.only_unvalidated_effort ||
        p.only_single_customer ||
        p.only_oversized_split ||
        typeof p.min_arr_eur === 'number' ||
        typeof p.max_story_points === 'number',
    );
    const hasOperatorToken = /[<>€]|>=|<=|\d+\s*(?:k|pts?)\b/i.test(trimmed);
    if (liveCompiled.matched && (hasStructuredCriteria || hasOperatorToken)) {
      list = applyBacklogPredicate(list, feedbacks, p);
    } else {
      const q = trimmed.replace(/[[\]]/g, '').toLowerCase();
      list = list.filter(
        (feat) =>
          feat.id.toLowerCase().includes(q) ||
          feat.title.toLowerCase().includes(q) ||
          (feat.theme ?? '').toLowerCase().includes(q) ||
          (feat.description ?? '').toLowerCase().includes(q),
      );
    }
    return list;
  }, [sortedFeatures, feedbacks, aiPredicate, activeAiChips.length, backlogFilterInput, locale]);

  const validSelectedId =
    selectedFeatureId && features.some((f) => f.id === selectedFeatureId)
      ? selectedFeatureId
      : null;
  const effectiveSelectedId =
    validSelectedId ?? displayedFeatures[0]?.id ?? sortedFeatures[0]?.id ?? null;
  const selectedIndex = displayedFeatures.findIndex((f) => f.id === effectiveSelectedId);
  const selectedFeature =
    selectedIndex >= 0
      ? displayedFeatures[selectedIndex]
      : sortedFeatures.find((f) => f.id === effectiveSelectedId) ?? null;

  const moscowMetrics = useMemo(() => {
    const cap = sprintCapacity ?? 24;
    let mustPts = 0;
    let shouldPts = 0;
    let couldPts = 0;
    for (const feat of features) {
      const pts = feat.story_points ?? 5;
      const bucket = feat.moscow.toLowerCase();
      if (bucket === 'must') mustPts += pts;
      else if (bucket === 'should') shouldPts += pts;
      else if (bucket === 'could') couldPts += pts;
    }
    const mustRatioPct = cap > 0 ? Math.round((mustPts / cap) * 100) : 0;
    const dropCandidate = [...features]
      .filter((f) => f.moscow.toLowerCase() === 'must' && !f.is_security_compliance)
      .sort((a, b) => (a.story_points ?? 5) - (b.story_points ?? 5))[0];
    const projectedMustPct =
      mustRatioPct > 60 && dropCandidate
        ? Math.max(0, Math.round(((mustPts - (dropCandidate.story_points ?? 5)) / cap) * 100))
        : null;
    return {
      cap,
      mustPts,
      shouldPts,
      couldPts,
      mustRatioPct,
      projectedMustPct,
      dropTitle: dropCandidate?.title ?? null,
    };
  }, [features, sprintCapacity]);

  return (
    <div className="space-y-5">
      <div data-tour="backlog-strategy">
        <StrategyBar
        activePreset={activePreset}
        activeFramework={activeFramework}
        weights={weights}
        isPrioritizing={isPrioritizing}
        explanationSummary={explanationSummary}
        recommendedSprintPoints={recommendedSprintPoints}
        sprintCapacity={sprintCapacity}
        onSelectPreset={onSelectPreset}
        onSelectFramework={onSelectFramework}
        onApplyWeights={onApplyWeights}
      />
      </div>

      {sortedFeatures.length > 0 && (
        <>
          <CapacityGauge
            compact
            mustPoints={moscowMetrics.mustPts}
            sprintCapacity={moscowMetrics.cap}
            mustRatioPct={moscowMetrics.mustRatioPct}
            shouldPoints={moscowMetrics.shouldPts}
            couldPoints={moscowMetrics.couldPts}
            projectedMustPct={moscowMetrics.projectedMustPct}
            proposedDropTitle={moscowMetrics.dropTitle}
            label={t(
              'Capacité MoSCoW · Garde-fou 60 % Must',
              'MoSCoW Capacity · 60% Must Guardrail',
            )}
          />

          <SmartFilterBar
            placeholder={t(
              'Ex. Must sécurité <= 8 pts, sujets 1 seul client, à découper > 8 pts…',
              'E.g. Must security <= 8 pts, single client items, split > 8 pts…',
            )}
            suggestions={proactiveSuggestions}
            activeSuggestionId={activeSuggestionId}
            activeChips={activeAiChips}
            parseQuery={(nl) => parseBacklogFilterQuery(nl, locale)}
            inputValue={backlogFilterInput}
            onInputChange={setBacklogFilterInput}
            onSelectSuggestion={(suggestion) => {
              setBacklogFilterInput('');
              if (!suggestion) {
                setActiveSuggestionId(null);
                setAiPredicate({});
              } else {
                setActiveSuggestionId(suggestion.id);
                setAiPredicate(suggestion.predicate);
              }
            }}
            onApplyCompiled={(compiled) => {
              setActiveSuggestionId(null);
              setAiPredicate(compiled.predicate);
              setBacklogFilterInput('');
            }}
            onClear={() => {
              setActiveSuggestionId(null);
              setAiPredicate({});
              setBacklogFilterInput('');
            }}
            resultCountLabel={
              activeAiChips.length > 0 || backlogFilterInput.trim() !== ''
                ? t(
                    `${displayedFeatures.length} / ${sortedFeatures.length} sujets`,
                    `${displayedFeatures.length} / ${sortedFeatures.length} items`,
                  )
                : undefined
            }
          />
        </>
      )}

      {sortedFeatures.length === 0 ? (
        <EmptyState
          title={t('Aucun sujet priorisé pour le moment', 'No prioritized items yet')}
          description={t(
            'Importez des retours clients dans le Fil de preuves (CSV/JSON ou saisie manuelle), puis cliquez sur « Analyser » dans la barre supérieure pour regrouper et scorer votre backlog.',
            'Import customer feedback in the Evidence Thread (CSV/JSON or manual entry), then click "Analyze" in the top bar to cluster and score your backlog.',
          )}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#615C6B]">
              {t('Vue d’arbitrage : ', 'Prioritization view: ')}
              <strong className="text-[#1A1A1A]">
                {viewMode === 'matrix'
                  ? t('Tableau comparatif', 'Comparison table')
                  : t('Kanban de capacité sprint', 'Sprint capacity Kanban')}
              </strong>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={pulsepoApi.exportBacklogCsvUrl()}
                download="pulsepo-backlog.csv"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A1A1A] transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9] hover:text-[#C50041]"
              >
                <Download className="h-3.5 w-3.5 text-[#C50041]" />
                {t('Exporter Backlog CSV', 'Export Backlog CSV')}
              </a>

              <div className="inline-flex rounded-lg border border-[#E8E1DA] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setViewMode('matrix')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                    viewMode === 'matrix'
                      ? 'bg-[#C50041] text-white'
                      : 'text-[#615C6B] hover:text-[#1A1A1A]'
                  }`}
                >
                  <Rows3 className="h-3.5 w-3.5" />
                  {t('Tableau', 'Table')}
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition ${
                    viewMode === 'kanban'
                      ? 'bg-[#C50041] text-white'
                      : 'text-[#615C6B] hover:text-[#1A1A1A]'
                  }`}
                >
                  <Columns3 className="h-3.5 w-3.5" />
                  {t('Kanban Sprint', 'Sprint Kanban')}
                </button>
              </div>
            </div>
          </div>

          {displayedFeatures.length === 0 ? (
            <EmptyState
              title={t('Aucun sujet ne correspond à ce filtre IA', 'No item matches this AI filter')}
              description={t(
                'Effacez ou ajustez le filtre pour réafficher l’ensemble du backlog priorisé.',
                'Clear or adjust the filter to show the full prioritized backlog.',
              )}
              action={
                <button
                  type="button"
                  onClick={() => {
                    setActiveSuggestionId(null);
                    setAiPredicate({});
                    setBacklogFilterInput('');
                  }}
                  className="rounded-lg bg-[#C50041] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E0028]"
                >
                  {t('Effacer le filtre', 'Clear filter')}
                </button>
              }
            />
          ) : viewMode === 'kanban' ? (
            <div className="space-y-4">
              <BacklogKanban
                features={displayedFeatures}
                selectedFeatureId={effectiveSelectedId}
                storyFeatureIds={storyFeatureIds}
                recommendedSet={recommendedSet}
                recommendedSprintPoints={recommendedSprintPoints}
                sprintCapacity={sprintCapacity}
                onSelect={onSelectFeature}
                onOpenStory={onOpenStoryStudio}
              />
              <div data-tour="backlog-devils-advocate">
                <DevilsAdvocateDrawer
                  feature={selectedFeature}
                  rank={selectedIndex >= 0 ? selectedIndex + 1 : null}
                  feedbackMap={feedbackMap}
                  hasStory={Boolean(selectedFeature && storyFeatureIds.has(selectedFeature.id))}
                  onJumpToFeedback={onJumpToFeedback}
                  onGenerateStory={onOpenStoryStudio}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <BacklogTable
                  features={displayedFeatures}
                  feedbackMap={feedbackMap}
                  selectedFeatureId={effectiveSelectedId}
                  storyFeatureIds={storyFeatureIds}
                  recommendedSet={recommendedSet}
                  onSelectFeature={onSelectFeature}
                  onOpenStory={onOpenStoryStudio}
                />
              </div>

              <div className="lg:col-span-4" data-tour="backlog-devils-advocate">
                <DevilsAdvocateDrawer
                  feature={selectedFeature}
                  rank={selectedIndex >= 0 ? selectedIndex + 1 : null}
                  feedbackMap={feedbackMap}
                  hasStory={Boolean(selectedFeature && storyFeatureIds.has(selectedFeature.id))}
                  onJumpToFeedback={onJumpToFeedback}
                  onGenerateStory={onOpenStoryStudio}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
