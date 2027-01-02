import { useState } from 'react';
import { Check, Copy, FileCode2, ShieldCheck, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { GenerateStoryResponse, HarnessFeedbackResponse } from '../../types/api';
import type {
  FeatureItem,
  FeedbackItem,
  InvariantReport,
  RuntimeMode,
  UserStory,
} from '../../types/domain';
import { storyToMarkdown } from '../../utils/format';
import { EmptyState, LoadingPanel } from '../common/EmptyState';
import { SectionBadge } from '../ui/primitives';
import { DoRAmbiguityPanel } from './DoRAmbiguityPanel';
import { InvariantFirewall } from './InvariantFirewall';
import { StoryCard } from './StoryCard';

interface StoryStudioViewProps {
  features: FeatureItem[];
  feedbacks?: FeedbackItem[];
  stories: UserStory[];
  selectedFeatureId: string | null;
  latestGeneration: GenerateStoryResponse | null;
  isGenerating: boolean;
  onSelectFeature: (featureId: string) => void;
  onGenerateStory: (featureId: string, mode: RuntimeMode) => Promise<void>;
  onJumpToFeedback: (feedbackId: string) => void;
  onCopiedMarkdown: () => void;
  onDraftExported?: (target: 'jira' | 'linear', storyId: string, qaCount: number) => void;
  onHarnessSignal?: (response: HarnessFeedbackResponse) => void;
}

export function StoryStudioView({
  features,
  stories,
  selectedFeatureId,
  latestGeneration,
  isGenerating,
  onSelectFeature,
  onGenerateStory,
  onJumpToFeedback,
  onCopiedMarkdown,
  onDraftExported,
  onHarnessSignal,
}: StoryStudioViewProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [dorTab, setDorTab] = useState<'quality' | 'refinement'>('quality');
  const [resolvedQuestionIds, setResolvedQuestionIds] = useState<Record<string, boolean>>({});

  const effectiveFeatureId =
    selectedFeatureId && features.some((f) => f.id === selectedFeatureId)
      ? selectedFeatureId
      : features[0]?.id ?? null;
  const activeFeature = features.find((f) => f.id === effectiveFeatureId);

  const activeStory =
    latestGeneration?.story.feature_id === effectiveFeatureId
      ? latestGeneration.story
      : stories.find((s) => s.feature_id === effectiveFeatureId) ?? null;

  const activeReport: InvariantReport | null | undefined =
    latestGeneration?.story.feature_id === effectiveFeatureId
      ? latestGeneration.invariant_report
      : activeStory?.invariant_report;

  const activeDor =
    latestGeneration?.story.feature_id === effectiveFeatureId ? latestGeneration.dor ?? null : null;

  const totalChecks = activeReport?.total_checks ?? activeReport?.checks?.length ?? 8;
  const passedChecks = activeReport
    ? (activeReport.total_passed ?? activeReport.checks.filter((c) => c.passed).length)
    : 0;
  const allChecksPassed = Boolean(activeReport && activeReport.passed && passedChecks === totalChecks);

  const questionIds = effectiveFeatureId
    ? [
        `${effectiveFeatureId}-tech-0`,
        `${effectiveFeatureId}-tech-1`,
        `${effectiveFeatureId}-design-0`,
      ]
    : [];
  const resolvedCount = questionIds.filter((id) => Boolean(resolvedQuestionIds[id])).length;
  const openQuestionsCount = Math.max(0, questionIds.length - resolvedCount);

  const readinessBadge = !activeReport
    ? { tone: 'sand' as const, label: t('En attente', 'Pending') }
    : !allChecksPassed
      ? {
          tone: 'danger' as const,
          label: `${passedChecks}/${totalChecks} · ${t('À revoir', 'Review')}`,
        }
      : openQuestionsCount > 0
        ? {
            tone: 'amber' as const,
            label: `${passedChecks}/${totalChecks} · ${openQuestionsCount} ${t('Q. ouvertes', 'open Q')}`,
          }
        : {
            tone: 'emerald' as const,
            label: `${passedChecks}/${totalChecks} · ${t('Prêt (DoR)', 'Ready (DoR)')}`,
          };

  function handleToggleResolvedQuestion(id: string) {
    setResolvedQuestionIds((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleCopyMarkdown() {
    if (!activeStory) return;
    const md = storyToMarkdown(activeStory, activeFeature, activeReport ?? undefined);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      onCopiedMarkdown();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      const el = document.createElement('textarea');
      el.value = md;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      onCopiedMarkdown();
      window.setTimeout(() => setCopied(false), 2200);
    }
  }

  return (
    <div className="space-y-5">
      <section data-tour="story-studio-header" className="po-card flex flex-wrap items-end justify-between gap-4 p-4">
        <div className="min-w-[260px] flex-1 space-y-1">
          <label
            htmlFor="story-feature-select"
            className="block text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]"
          >
            {t('Sujet prioritaire à spécifier', 'Prioritized item to specify')}
          </label>
          <select
            id="story-feature-select"
            value={effectiveFeatureId ?? ''}
            onChange={(e) => onSelectFeature(e.target.value)}
            className="w-full rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs font-semibold text-[#1A1A1A] focus:border-[#C50041] focus:bg-white focus:outline-none"
          >
            {features.map((f, idx) => (
              <option key={f.id} value={f.id}>
                #{f.rank ?? idx + 1} · [{f.moscow}] {f.title} ({f.id})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!effectiveFeatureId || isGenerating}
            onClick={() => effectiveFeatureId && void onGenerateStory(effectiveFeatureId, 'hybrid')}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#C50041] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating
              ? t('Rédaction en cours…', 'Drafting User Story…')
              : activeStory
                ? t('Régénérer la Story', 'Regenerate Story')
                : t('Générer la Story', 'Generate Story')}
          </button>

          {activeStory && (
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-3.5 py-2 text-xs font-semibold transition ${
                copied
                  ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                  : 'border-[#E8E1DA] bg-white text-[#1A1A1A] hover:border-[#D8CEC5] hover:bg-[#FFFCF9]'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied
                ? t('Markdown copié !', 'Markdown copied!')
                : t('Copier en Markdown', 'Copy Markdown')}
            </button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {activeStory ? (
            <StoryCard
              key={activeStory.id}
              story={activeStory}
              feature={activeFeature}
              onJumpToFeedback={onJumpToFeedback}
              onHarnessSignal={onHarnessSignal}
            />
          ) : isGenerating ? (
            <LoadingPanel
              label={t('Rédaction de la User Story en cours…', 'Drafting User Story…')}
            />
          ) : (
            <EmptyState
              icon={<FileCode2 className="h-5 w-5 text-[#C50041]" />}
              title={t('Aucune User Story rédigée pour ce sujet', 'No User Story drafted for this item')}
              description={t(
                'Cliquez sur « Générer la Story » pour obtenir une fiche prête pour le sprint : besoin utilisateur, critères Gherkin, scénarios de test QA et estimation.',
                'Click "Generate Story" to draft a sprint-ready spec with user value, Gherkin acceptance criteria, QA test scenarios, and estimation.',
              )}
              action={
                effectiveFeatureId ? (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void onGenerateStory(effectiveFeatureId, 'hybrid')}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#C50041] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5E0028] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t('Générer la Story', 'Generate Story')}
                  </button>
                ) : undefined
              }
            />
          )}
        </div>

        <div className="lg:col-span-4">
          <aside
            aria-label={t('Definition of Ready', 'Definition of Ready')}
            className="po-card flex flex-col overflow-hidden lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-92px)]"
          >
            {/* Unified Single DoR Header + Coherent Readiness Badge */}
            <div className="shrink-0 space-y-3 border-b border-[#E8E1DA] bg-white px-4 pt-4 pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#059669]" />
                  <h3 className="font-display text-xs font-bold uppercase tracking-wide text-[#1B0442]">
                    Definition of Ready
                  </h3>
                </div>
                <SectionBadge tone={readinessBadge.tone}>
                  <span className="font-mono tabular-nums">{readinessBadge.label}</span>
                </SectionBadge>
              </div>

              <div
                role="tablist"
                aria-label={t('Onglets Definition of Ready', 'Definition of Ready tabs')}
                className="grid grid-cols-2 gap-1 rounded-xl border border-[#E8E1DA] bg-[#F7F3EF] p-1"
              >
                <button
                  id="dor-tab-quality"
                  type="button"
                  role="tab"
                  aria-selected={dorTab === 'quality'}
                  aria-controls="dor-panel-quality"
                  onClick={() => setDorTab('quality')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    dorTab === 'quality'
                      ? 'bg-white text-[#1B0442] shadow-2xs'
                      : 'text-[#615C6B] hover:text-[#1B0442]'
                  }`}
                >
                  <span>{t('Qualité & Export', 'Quality & Export')}</span>
                  {activeReport && (
                    <span className="rounded-full bg-[#F7F3EF] px-1.5 py-0.2 font-mono text-[10px] tabular-nums">
                      {passedChecks}/{totalChecks}
                    </span>
                  )}
                </button>
                <button
                  id="dor-tab-refinement"
                  type="button"
                  role="tab"
                  aria-selected={dorTab === 'refinement'}
                  aria-controls="dor-panel-refinement"
                  onClick={() => setDorTab('refinement')}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    dorTab === 'refinement'
                      ? 'bg-white text-[#1B0442] shadow-2xs'
                      : 'text-[#615C6B] hover:text-[#1B0442]'
                  }`}
                >
                  <span>Refinement (DoR)</span>
                  {effectiveFeatureId && (
                    <span className="rounded-full bg-[#F7F3EF] px-1.5 py-0.2 font-mono text-[10px] tabular-nums">
                      {resolvedCount}/{questionIds.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {dorTab === 'quality' ? (
              <div
                id="dor-panel-quality"
                role="tabpanel"
                aria-labelledby="dor-tab-quality"
                className="flex flex-1 flex-col overflow-hidden"
              >
                <InvariantFirewall
                  embedded
                  featureId={effectiveFeatureId}
                  qaTestCount={activeStory?.test_cases?.length ?? 4}
                  report={activeReport}
                  onDraftExported={onDraftExported}
                />
              </div>
            ) : (
              <div
                id="dor-panel-refinement"
                role="tabpanel"
                aria-labelledby="dor-tab-refinement"
                className="flex-1 overflow-y-auto p-4 scrollbar-thin"
              >
                <DoRAmbiguityPanel
                  embedded
                  featureId={effectiveFeatureId}
                  storyPoints={activeStory?.story_points ?? activeFeature?.story_points}
                  initialDor={activeDor}
                  resolvedIds={resolvedQuestionIds}
                  onToggleResolved={handleToggleResolvedQuestion}
                />
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
