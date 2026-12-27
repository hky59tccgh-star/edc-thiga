import { useState } from 'react';
import { Check, Copy, FileCode2, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { MODE_I18N } from '../../i18n/messages';
import type { GenerateStoryResponse, HarnessFeedbackResponse } from '../../types/api';
import type {
  FeatureItem,
  InvariantReport,
  PipelineTrace,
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

const MODES: RuntimeMode[] = ['hybrid', 'ollama', 'openrouter', 'offline'];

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
  const { locale, t } = useI18n();
  const [mode, setMode] = useState<RuntimeMode>('hybrid');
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

  const activeTrace: PipelineTrace | null | undefined =
    latestGeneration?.story.feature_id === effectiveFeatureId
      ? latestGeneration.trace
      : activeStory?.trace;

  async function handleCopyMarkdown() {
    if (!activeStory) return;
    const md = storyToMarkdown(activeStory, activeFeature, activeReport ?? undefined);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      onCopiedMarkdown();
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea copy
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
      {/* Top Studio Controls */}
      <section className="po-card flex flex-wrap items-end justify-between gap-4 p-4">
        <div className="min-w-[260px] flex-1 space-y-1">
          <label
            htmlFor="story-feature-select"
            className="block text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]"
          >
            {t('Feature priorisée à formaliser', 'Prioritized feature to formalize')}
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

        <div className="space-y-1">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
            {t('Mode d’exécution', 'Execution mode')}
          </span>
          <div className="inline-flex rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] p-0.5">
            {MODES.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  mode === m
                    ? 'bg-white text-[#C50041] shadow-xs font-semibold'
                    : 'text-[#615C6B] hover:text-[#1A1A1A]'
                }`}
              >
                {MODE_I18N[locale][m]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!effectiveFeatureId || isGenerating}
            onClick={() => effectiveFeatureId && void onGenerateStory(effectiveFeatureId, mode)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            <Sparkles className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
            {isGenerating
              ? t('Génération + Vérification PO-I01..10…', 'Generating + Checking PO-I01..10…')
              : activeStory
                ? t('Régénérer User Story', 'Regenerate User Story')
                : t('Générer User Story', 'Generate User Story')}
          </button>

          {activeStory && (
            <button
              type="button"
              onClick={() => void handleCopyMarkdown()}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition ${
                copied
                  ? 'border-[#059669] bg-[#059669]/10 text-[#059669]'
                  : 'border-[#E8E1DA] bg-white text-[#1A1A1A] hover:border-[#D8CEC5] hover:bg-[#FFFCF9]'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied
                ? t('Markdown copié !', 'Markdown copied!')
                : t('Copier Markdown (Jira / Linear)', 'Copy Markdown (Jira / Linear)')}
            </button>
          )}
        </div>
      </section>

      {/* Main Studio Grid */}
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
              title={t('Aucune User Story générée pour cette feature', 'No User Story generated for this feature')}
              description={t(
                'Cliquez sur « Générer User Story » pour produire une fiche INVEST complète, ses scénarios Gherkin, son estimation Fibonacci et son audit PO-I01..I10.',
                'Click "Generate User Story" to produce a complete INVEST spec, Gherkin scenarios, Fibonacci estimate, and PO-I01..I10 audit.',
              )}
              action={
                effectiveFeatureId ? (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => void onGenerateStory(effectiveFeatureId, mode)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5E0028] disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {t('Générer maintenant', 'Generate now')}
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
            trace={activeTrace}
            onDraftExported={onDraftExported}
          />
        </div>
      </div>
    </div>
  );
}
