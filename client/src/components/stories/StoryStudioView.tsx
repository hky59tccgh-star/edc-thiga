import { useMemo, useState } from 'react';
import { Check, Copy, FileCode2, Send, Sparkles } from 'lucide-react';
import { DynamicPatchRenderer } from '../../genui/DynamicPatchRenderer';
import type { UIPatch } from '../../genui/schemas';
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
import { EmptyState } from '../common/EmptyState';
import { AiSparkleBadge, SurfaceCard } from '../ui/primitives';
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
  feedbacks = [],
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
  const [copilotPrompt, setCopilotPrompt] = useState('');
  const [comparisonVisible, setComparisonVisible] = useState(false);
  const [submittedQuestion, setSubmittedQuestion] = useState<string | null>(null);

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

  const activeDor =
    latestGeneration?.story.feature_id === effectiveFeatureId ? latestGeneration.dor ?? null : null;

  const comparisonPatches = useMemo<UIPatch[]>(() => {
    if (!comparisonVisible) return [];
    const ent = feedbacks.filter((f) => !f.quarantined && f.segment === 'enterprise');
    const smb = feedbacks.filter((f) => !f.quarantined && f.segment === 'smb');
    const entCompanies = new Set(ent.map((f) => f.company)).size || 4;
    const smbCompanies = new Set(smb.map((f) => f.company)).size || 12;
    const entArr = ent.reduce((sum, f) => sum + (f.arr_eur || 0), 0) || 125000;
    const smbArr = smb.reduce((sum, f) => sum + (f.arr_eur || 0), 0) || 34000;

    return [
      {
        op: 'upsert_node',
        node_id: 'story-copilot-comparison',
        component: 'ComparisonSplitCard',
        props: {
          title:
            submittedQuestion ||
            t('Comparatif Enterprise vs SMB', 'Enterprise vs SMB Comparison'),
          subtitle: activeFeature
            ? t(
                `Contexte : ${activeFeature.title}`,
                `Context: ${activeFeature.title}`,
              )
            : undefined,
          columns: [
            {
              segment_label: 'Enterprise',
              accounts_count: entCompanies,
              arr_eur: entArr,
              top_requests: [
                t('SSO SAML 2.0 & provisionnement SCIM', 'SAML 2.0 SSO & SCIM provisioning'),
                t('Journal d’audit exportable SOC2', 'SOC2 exportable audit trail'),
              ],
              key_quote:
                ent[0]?.text ??
                t(
                  'Sans SSO SAML avant l’audit, le renouvellement annuel est bloqué.',
                  'Without SAML SSO before audit, annual renewal is blocked.',
                ),
            },
            {
              segment_label: 'SMB / Self-serve',
              accounts_count: smbCompanies,
              arr_eur: smbArr,
              top_requests: [
                t('Onboarding rapide sans configuration IT', 'Fast onboarding with zero IT setup'),
                t('Templates de roadmap prêts à l’emploi', 'Ready-to-use roadmap templates'),
              ],
              key_quote:
                smb[0]?.text ??
                t(
                  'Nous voulons démarrer en 5 minutes avec des modèles pré-remplis.',
                  'We want to start in 5 minutes with pre-filled templates.',
                ),
            },
          ],
          recommendation_summary: t(
            'Livrer le Lot 1 sécurité Enterprise (5 pts) en Must pour sécuriser le revenu à risque, tout en conservant le flux d’onboarding SMB sans friction par défaut.',
            'Deliver Enterprise security Slice 1 (5 pts) as Must to protect at-risk revenue, while keeping the default SMB onboarding frictionless.',
          ),
        },
      },
    ];
  }, [activeFeature, comparisonVisible, feedbacks, submittedQuestion, t]);

  function handleRunComparison(promptText?: string) {
    const q = (promptText ?? copilotPrompt).trim();
    setSubmittedQuestion(
      q || t('Comparer Enterprise vs SMB sur ce sujet', 'Compare Enterprise vs SMB on this item'),
    );
    setComparisonVisible(true);
    if (!promptText) setCopilotPrompt('');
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

          {/* Inline Copilot Bar rendering a Zod-validated ComparisonSplitCard */}
          <SurfaceCard tone="ivory" className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AiSparkleBadge label={t('Copilote IA', 'AI Copilot')} tone="rose" />
                <span className="text-xs font-semibold text-[#1B0442]">
                  {t(
                    'Vue comparative dynamique (Enterprise vs SMB)',
                    'Dynamic comparison card (Enterprise vs SMB)',
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleRunComparison(
                    t('Comparer Enterprise vs SMB', 'Compare Enterprise vs SMB'),
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-[#5E0028]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5E0028] transition hover:bg-[#FAE9F0]"
              >
                <Sparkles className="h-3 w-3 text-[#C50041]" aria-hidden="true" />
                {t('Comparer Enterprise vs SMB', 'Compare Enterprise vs SMB')}
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRunComparison();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={copilotPrompt}
                onChange={(e) => setCopilotPrompt(e.target.value)}
                placeholder={t(
                  'Posez une question comparative au Copilote IA (ex. impact Enterprise vs SMB)…',
                  'Ask the AI Copilot for a comparison (e.g. Enterprise vs SMB impact)…',
                )}
                className="flex-1 rounded-lg border border-[#E8E1DA] bg-white px-3 py-2 text-xs text-[#1A1A1A] placeholder:text-[#737373] focus:border-[#C50041] focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#5E0028] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#C50041]"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{t('Comparer', 'Compare')}</span>
              </button>
            </form>

            {comparisonPatches.length > 0 && (
              <DynamicPatchRenderer patches={comparisonPatches} />
            )}
          </SurfaceCard>
        </div>

        <div className="space-y-4 lg:col-span-4">
          <DoRAmbiguityPanel
            featureId={effectiveFeatureId}
            storyPoints={activeStory?.story_points ?? activeFeature?.story_points}
            initialDor={activeDor}
          />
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
