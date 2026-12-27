import { useState } from 'react';
import { Check, Copy, FileCode2, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { GenerateStoryResponse, HarnessFeedbackResponse } from '../../types/api';
import type {
  FeatureItem,
  InvariantReport,
  RuntimeMode,
  UserStory,
} from '../../types/domain';
import { storyToMarkdown } from '../../utils/format';
import { EmptyState } from '../common/EmptyState';
import { InvariantFirewall } from './InvariantFirewall';
import { StoryCard } from './StoryCard';

interface StoryStudioViewProps {
  features: FeatureItem[];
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

  const effectiveFeatureId = selectedFeatureId ?? features[0]?.id ?? null;
  const activeFeature = features.find((f) => f.id === effectiveFeatureId);

  const activeStory =
    latestGeneration?.story.feature_id === effectiveFeatureId
      ? latestGeneration.story
      : stories.find((s) => s.feature_id === effectiveFeatureId) ?? null;

  const activeReport: InvariantReport | null | undefined =
    latestGeneration?.story.feature_id === effectiveFeatureId
      ? latestGeneration.invariant_report
      : activeStory?.invariant_report;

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
      <section className="po-card flex flex-wrap items-end justify-between gap-4 p-4">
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
                ? t('Régénérer la User Story', 'Regenerate User Story')
                : t('Générer la User Story', 'Generate User Story')}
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
        <div className="lg:col-span-8">
          {activeStory ? (
            <StoryCard
              key={activeStory.id}
              story={activeStory}
              feature={activeFeature}
              onJumpToFeedback={onJumpToFeedback}
              onHarnessSignal={onHarnessSignal}
            />
          ) : (
            <EmptyState
              icon={<FileCode2 className="h-5 w-5 text-[#C50041]" />}
              title={t('Aucune User Story rédigée pour ce sujet', 'No User Story drafted for this item')}
              description={t(
                'Cliquez sur « Générer la User Story » pour obtenir une fiche prête pour le sprint : besoin utilisateur, critères Gherkin, scénarios de test QA et estimation.',
                'Click "Generate User Story" to draft a sprint-ready spec with user value, Gherkin acceptance criteria, QA test scenarios, and estimation.',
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
                    {t('Rédiger maintenant', 'Draft now')}
                  </button>
                ) : undefined
              }
            />
          )}
        </div>

        <div className="lg:col-span-4">
          <InvariantFirewall
            featureId={effectiveFeatureId}
            qaTestCount={activeStory?.test_cases?.length ?? 4}
            report={activeReport}
            onDraftExported={onDraftExported}
          />
        </div>
      </div>
    </div>
  );
}
