import { Columns3, Download, Rows3 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import type { StrategyWeights } from '../../types/api';
import type {
  FeatureItem,
  FeedbackItem,
  PipelineTrace,
  PrioritizationFramework,
  StrategyPreset,
  UserStory,
} from '../../types/domain';
import { EmptyState } from '../common/EmptyState';
import { BacklogKanban } from './BacklogKanban';
import { FeatureRow } from './FeatureRow';
import { PriorityDrawer } from './PriorityDrawer';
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
  trace: PipelineTrace | null;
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
  trace,
  onSelectFeature,
  onSelectPreset,
  onSelectFramework,
  onApplyWeights,
  onJumpToFeedback,
  onOpenStoryStudio,
}: BacklogViewProps) {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<'matrix' | 'kanban'>('matrix');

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

  const effectiveSelectedId = selectedFeatureId ?? sortedFeatures[0]?.id ?? null;
  const selectedIndex = sortedFeatures.findIndex((f) => f.id === effectiveSelectedId);
  const selectedFeature = selectedIndex >= 0 ? sortedFeatures[selectedIndex] : null;

  return (
    <div className="space-y-5">
      <StrategyBar
        activePreset={activePreset}
        activeFramework={activeFramework}
        weights={weights}
        isPrioritizing={isPrioritizing}
        explanationSummary={explanationSummary}
        recommendedSprintPoints={recommendedSprintPoints}
        sprintCapacity={sprintCapacity}
        trace={trace}
        onSelectPreset={onSelectPreset}
        onSelectFramework={onSelectFramework}
        onApplyWeights={onApplyWeights}
      />

      {sortedFeatures.length === 0 ? (
        <EmptyState
          title={t('Aucune feature priorisée', 'No prioritized features')}
          description={t(
            'Ajoutez des feedbacks ou lancez l’analyse pour synthétiser et scorer le backlog.',
            'Add feedback or run analysis to synthesize and score the backlog.',
          )}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-[#615C6B]">
              {t('Vue d’arbitrage : ', 'Prioritization view: ')}
              <strong className="text-[#1A1A1A]">
                {viewMode === 'matrix'
                  ? t('Table comparative (style Monday)', 'Comparison table (Monday-style)')
                  : t('Kanban (MoSCoW / Capacité Sprint)', 'Kanban (MoSCoW / Sprint Capacity)')}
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
                  Table (Monday)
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
                  Kanban (MoSCoW / Sprint)
                </button>
              </div>
            </div>
          </div>

          {viewMode === 'kanban' ? (
            <div className="space-y-4">
              <BacklogKanban
                features={sortedFeatures}
                selectedFeatureId={effectiveSelectedId}
                storyFeatureIds={storyFeatureIds}
                recommendedSet={recommendedSet}
                recommendedSprintPoints={recommendedSprintPoints}
                sprintCapacity={sprintCapacity}
                onSelect={onSelectFeature}
                onOpenStory={onOpenStoryStudio}
              />
              <PriorityDrawer
                feature={selectedFeature}
                rank={selectedIndex >= 0 ? selectedIndex + 1 : null}
                feedbackMap={feedbackMap}
                hasStory={Boolean(selectedFeature && storyFeatureIds.has(selectedFeature.id))}
                onJumpToFeedback={onJumpToFeedback}
                onGenerateStory={onOpenStoryStudio}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              <div className="space-y-2.5 lg:col-span-8">
                {sortedFeatures.map((feature, idx) => (
                  <FeatureRow
                    key={feature.id}
                    feature={feature}
                    rank={idx + 1}
                    selected={feature.id === effectiveSelectedId}
                    hasStory={storyFeatureIds.has(feature.id)}
                    inRecommendedSprint={recommendedSet.has(feature.id)}
                    onSelect={() => onSelectFeature(feature.id)}
                    onOpenStory={() => onOpenStoryStudio(feature.id)}
                  />
                ))}
              </div>

              <div className="lg:col-span-4">
                <PriorityDrawer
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
