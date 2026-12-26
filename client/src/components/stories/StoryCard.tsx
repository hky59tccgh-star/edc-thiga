import { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Gauge,
  Layers,
  Save,
  Shield,
} from 'lucide-react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import type { HarnessFeedbackResponse } from '../../types/api';
import type { FeatureItem, UserStory } from '../../types/domain';
import { getStoryTShirt } from '../../utils/format';
import { ConfidencePill, MoSCoWBadge } from '../common/Badges';
import { HarnessFeedbackBar } from '../common/HarnessFeedbackBar';

interface StoryCardProps {
  story: UserStory;
  feature?: FeatureItem;
  onJumpToFeedback: (feedbackId: string) => void;
  onHarnessSignal?: (response: HarnessFeedbackResponse) => void;
}

function buildStoryDraftSummary(story: UserStory): string {
  const firstAc = story.acceptance_criteria[0];
  const lines = [
    `En tant que ${story.as_a}`,
    `Je veux ${story.i_want}`,
    `Afin de ${story.so_that}`,
  ];
  if (firstAc) {
    lines.push(
      '',
      `Gherkin #1: Étant donné ${firstAc.given} | Quand ${firstAc.when} | Alors ${firstAc.then}`,
    );
  }
  return lines.join('\n');
}

export function StoryCard({
  story,
  feature,
  onJumpToFeedback,
  onHarnessSignal,
}: StoryCardProps) {
  const { t } = useI18n();
  const [editingDraft, setEditingDraft] = useState(false);
  const [draftText, setDraftText] = useState(() => buildStoryDraftSummary(story));
  const [savingEdit, setSavingEdit] = useState(false);
  const [savedEditDiff, setSavedEditDiff] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  async function handleSavePoEdit() {
    const initialDraft = buildStoryDraftSummary(story);
    const trimmed = draftText.trim();
    if (!trimmed || savingEdit) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      const res = await pulsepoApi.submitHarnessFeedback({
        target_type: 'story',
        target_id: story.id,
        signal_type: 'PO_EDIT_VERIFIED',
        rating: 'edited',
        reason_tag: 'PO_EDIT',
        draft_ai: initialDraft,
        accepted_po: trimmed,
      });
      setSavedEditDiff(trimmed);
      setEditingDraft(false);
      onHarnessSignal?.(res);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Erreur sauvegarde PO-Edit.');
    } finally {
      setSavingEdit(false);
    }
  }
  const points = story.story_points;
  const tshirt = getStoryTShirt(points);
  const needsSplit = Boolean(story.requires_split || points > 8);
  const breakdownItems = [
    {
      label: 'Frontend',
      value: story.complexity?.frontend_points ?? Math.max(1, Math.round(points * 0.3)),
      accent: 'bg-[#3730A3]',
    },
    {
      label: 'Backend',
      value: story.complexity?.backend_points ?? Math.max(1, Math.round(points * 0.45)),
      accent: 'bg-[#4338CA]',
    },
    {
      label: t('QA & Sécurité', 'QA & Security'),
      value: story.complexity?.qa_security_points ?? Math.max(1, Math.round(points * 0.25)),
      accent: 'bg-[#059669]',
    },
  ];
  const maxPart = Math.max(1, ...breakdownItems.map((b) => b.value));

  return (
    <article className="po-card space-y-5 p-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E2DC] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#F8F7F4] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#3730A3] border border-[#E5E2DC]">
              {story.id}
            </span>
            {feature && <MoSCoWBadge value={feature.moscow} />}
            <span className="font-mono text-[11px] text-[#71717A]">
              Feature {story.feature_id}
            </span>
            {typeof story.confidence === 'number' && (
              <ConfidencePill confidence={story.confidence} label="Calib." />
            )}
          </div>
          <h2 className="text-base font-bold tracking-tight text-[#18181B]">
            {story.title}
          </h2>
        </div>

        {/* Complexity Pill */}
        <div className="flex items-center gap-2">
          <div className="rounded-xl border border-[#3730A3]/25 bg-[#3730A3]/7 px-3 py-1.5 text-center">
            <span className="block text-[10px] font-medium text-[#52525B]">Fibonacci</span>
            <span className="font-mono text-sm font-bold text-[#3730A3] tabular-nums">
              {points} pts
            </span>
          </div>
          <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4] px-3 py-1.5 text-center">
            <span className="block text-[10px] font-medium text-[#52525B]">T-Shirt</span>
            <span className="font-mono text-sm font-bold text-[#18181B]">{tshirt}</span>
          </div>
        </div>
      </div>

      {/* PO-I05 Split Warning Banner */}
      {needsSplit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#D97706]/35 bg-[#D97706]/8 p-3.5 text-xs text-[#92400E]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
          <div className="space-y-1.5">
            <p className="font-semibold">
              {t(
                `Découpage obligatoire détecté (PO-I05) · Complexité ${points} points (> 8 pts)`,
                `Mandatory split required (PO-I05) · Complexity ${points} points (> 8 pts)`,
              )}
            </p>
            {story.split_proposals && story.split_proposals.length > 0 ? (
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {story.split_proposals.map((prop, idx) => (
                  <li key={idx}>{prop}</li>
                ))}
              </ul>
            ) : (
              <p className="text-[11px] leading-relaxed">
                {t(
                  'Cette story dépasse la capacité recommandée pour un seul sprint. Découpez-la en 2 incréments verticaux livrables.',
                  'This story exceeds recommended single-sprint capacity. Split it into 2 independently deliverable vertical slices.',
                )}
              </p>
            )}
          </div>
        </div>
      )}

      {/* INVEST Statement */}
      <section className="rounded-xl border border-[#3730A3]/20 bg-[#3730A3]/[0.03] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#3730A3]">
            {t('Format INVEST (PO-I01)', 'INVEST Format (PO-I01)')}
          </span>
          <div className="flex items-center gap-2">
            {savedEditDiff && !editingDraft && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[#059669]/25 bg-[#059669]/10 px-2 py-0.5 text-[10px] font-semibold text-[#065F46]">
                <CheckCircle2 className="h-3 w-3 text-[#059669]" />
                {t('PO-Edit Diff enregistré', 'PO-Edit Diff saved')}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                if (!editingDraft) setDraftText(savedEditDiff ?? buildStoryDraftSummary(story));
                setEditingDraft((v) => !v);
                setEditError(null);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#3730A3]/25 bg-white px-2 py-0.5 text-[11px] font-medium text-[#3730A3] transition hover:bg-[#3730A3]/8"
            >
              <Edit3 className="h-3 w-3" />
              {editingDraft ? t('Annuler', 'Cancel') : t('Modifier', 'Edit')}
            </button>
          </div>
        </div>

        {editingDraft ? (
          <div className="mt-2.5 space-y-2">
            <textarea
              rows={5}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              aria-label={t('Édition PO-Edit INVEST et Gherkin', 'PO-Edit INVEST and Gherkin')}
              className="w-full rounded-lg border border-[#3730A3]/30 bg-white p-2.5 font-mono text-[11px] leading-relaxed text-[#18181B] focus:border-[#3730A3] focus:outline-none"
            />
            {editError && <p className="text-[11px] text-[#DC2626]">{editError}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] text-[#52525B]">
                {t('Capture un diff vérifié', 'Captures a verified diff')}{' '}
                <code className="font-mono">PO_EDIT_VERIFIED</code>{' '}
                {t('pour l’Outer Loop.', 'for the Outer Loop.')}
              </span>
              <button
                type="button"
                disabled={savingEdit || !draftText.trim()}
                onClick={() => void handleSavePoEdit()}
                className="inline-flex items-center gap-1 rounded-lg bg-[#3730A3] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#4338CA] disabled:opacity-50"
              >
                <Save className="h-3 w-3" />
                {savingEdit ? t('Enregistrement…', 'Saving…') : t('Enregistrer PO-Edit', 'Save PO-Edit')}
              </button>
            </div>
          </div>
        ) : (
          <dl className="mt-2.5 space-y-2 text-xs">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
              <dt className="w-28 shrink-0 font-semibold text-[#3730A3]">{t('En tant que', 'As a')}</dt>
              <dd className="text-[#18181B]">{story.as_a}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
              <dt className="w-28 shrink-0 font-semibold text-[#3730A3]">{t('Je veux', 'I want')}</dt>
              <dd className="font-medium text-[#18181B]">{story.i_want}</dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
              <dt className="w-28 shrink-0 font-semibold text-[#3730A3]">{t('Afin de', 'So that')}</dt>
              <dd className="text-[#18181B]">{story.so_that}</dd>
            </div>
          </dl>
        )}
      </section>

      {/* Feature Business Context */}
      {feature?.description && (
        <section className="space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            {t('Contexte métier', 'Business context')}
          </h3>
          <p className="text-xs leading-relaxed text-[#27272A]">{feature.description}</p>
        </section>
      )}

      {/* Acceptance Criteria (Gherkin) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            <CheckSquare className="h-3.5 w-3.5 text-[#059669]" />
            {t(
              `Critères d’acceptation Gherkin (${story.acceptance_criteria.length})`,
              `Gherkin Acceptance Criteria (${story.acceptance_criteria.length})`,
            )}
          </h3>
          <span className="font-mono text-[10px] text-[#71717A]">PO-I02</span>
        </div>

        <div className="space-y-2.5">
          {story.acceptance_criteria.map((ac, idx) => (
            <div
              key={ac.id ?? idx}
              className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3.5"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold text-[#18181B]">
                  {ac.id ? `${ac.id} · ` : ''}{t('Scénario', 'Scenario')} {idx + 1}
                </span>
                {ac.kind && (
                  <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#52525B] border border-[#E5E2DC]">
                    {ac.kind}
                  </span>
                )}
              </div>
              <div className="space-y-1.5 font-mono text-[11px] leading-relaxed">
                <p>
                  <span className="font-semibold text-[#3730A3]">{t('Étant donné', 'Given')}</span>{' '}
                  <span className="text-[#27272A]">{ac.given}</span>
                </p>
                <p>
                  <span className="font-semibold text-[#9A5B32]">{t('Quand', 'When')}</span>{' '}
                  <span className="text-[#27272A]">{ac.when}</span>
                </p>
                <p>
                  <span className="font-semibold text-[#059669]">{t('Alors', 'Then')}</span>{' '}
                  <span className="text-[#27272A]">{ac.then}</span>
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Shift-Left QA Test Cases */}
      {story.test_cases && story.test_cases.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#52525B]">
              <Shield className="h-3.5 w-3.5 text-[#3730A3]" />
              {t(
                `Cas de tests QA intégrés (${story.test_cases.length})`,
                `Embedded QA Test Cases (${story.test_cases.length})`,
              )}
            </h3>
            <span className="font-mono text-[10px] text-[#71717A]">Shift-Left QA</span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {story.test_cases.map((tc) => (
              <div
                key={tc.id}
                className="rounded-xl border border-[#E5E2DC] bg-white p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[#18181B]">
                    {tc.id} · {tc.title}
                  </span>
                  <span className="shrink-0 rounded border border-[#E5E2DC] bg-[#F8F7F4] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#3730A3]">
                    {tc.category} · {tc.layer}
                  </span>
                </div>
                <p className="text-[11px] text-[#52525B]">
                  <span className="font-semibold text-[#27272A]">{t('Précondition :', 'Precondition:')}</span>{' '}
                  {tc.preconditions}
                </p>
                <p className="text-[11px] text-[#27272A]">
                  <span className="font-semibold text-[#059669]">{t('Attendu :', 'Expected:')}</span>{' '}
                  {tc.expected_result}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Edge Cases & NFRs Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-[#E5E2DC] bg-white p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            <Layers className="h-3.5 w-3.5 text-[#9A5B32]" />
            {t(`Cas limites (${story.edge_cases.length})`, `Edge cases (${story.edge_cases.length})`)}
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-[#27272A]">
            {story.edge_cases.map((ec, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#9A5B32]" />
                <span>{ec}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl border border-[#E5E2DC] bg-white p-3.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            <Shield className="h-3.5 w-3.5 text-[#3730A3]" />
            {t(
              `Exigences non-fonctionnelles (${story.non_functional_requirements.length})`,
              `Non-functional requirements (${story.non_functional_requirements.length})`,
            )}
          </h3>
          <ul className="mt-2.5 space-y-1.5 text-xs text-[#27272A]">
            {story.non_functional_requirements.length === 0 ? (
              <li className="text-[#71717A]">{t('Aucune NFR spécifique renseignée.', 'No specific NFR provided.')}</li>
            ) : (
              story.non_functional_requirements.map((nfr, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3730A3]" />
                  <span>{nfr}</span>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      {/* Complexity Breakdown Bars */}
      <section className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/70 p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#52525B]">
            <Gauge className="h-3.5 w-3.5 text-[#3730A3]" />
            {t('Estimation de complexité (PO-I04)', 'Complexity estimation (PO-I04)')}
          </h3>
          <span className="font-mono text-[11px] font-semibold text-[#18181B] tabular-nums">
            {t('Total Fibonacci :', 'Fibonacci Total:')} {points} pts ({tshirt})
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {breakdownItems.map((item) => {
            const pct = Math.round((item.value / maxPart) * 100);
            return (
              <div key={item.label} className="rounded-lg border border-[#E5E2DC] bg-white p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#52525B]">{item.label}</span>
                  <span className="font-mono font-bold text-[#18181B] tabular-nums">
                    {item.value} pts
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E2DC]">
                  <div
                    className={`h-full rounded-full ${item.accent}`}
                    style={{ width: `${Math.min(100, Math.max(15, pct))}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {story.complexity?.rationale && (
          <p className="mt-2.5 text-[11px] text-[#52525B]">{story.complexity.rationale}</p>
        )}
      </section>

      {/* Source Traceability */}
      {story.source_feedback_ids.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E5E2DC] pt-3">
          <span className="text-[11px] font-semibold text-[#52525B]">
            {t('Sources tracées (PO-I03) :', 'Cited sources (PO-I03):')}
          </span>
          {story.source_feedback_ids.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onJumpToFeedback(id)}
              className="inline-flex items-center gap-0.5 rounded-md border border-[#E5E2DC] bg-[#F8F7F4] px-2 py-0.5 font-mono text-[11px] font-medium text-[#3730A3] transition hover:border-[#3730A3]/40 hover:bg-white"
            >
              [{id}]
              <ArrowUpRight className="h-3 w-3" />
            </button>
          ))}
        </div>
      )}

      <HarnessFeedbackBar
        key={story.id}
        targetType="story"
        targetId={story.id}
        onSubmitted={onHarnessSignal}
      />
    </article>
  );
}
