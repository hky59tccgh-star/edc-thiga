import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
  Scissors,
  Users,
} from 'lucide-react';
import { useMemo } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { formatEur } from '../utils/format';
import { AiSparkleBadge, SectionBadge } from '../components/ui/primitives';
import {
  applyUIPatches,
  EMPTY_GENUI_STATE,
  UIActionSchema,
  type UIAction,
  type UINode,
} from './schemas';

interface DynamicPatchRendererProps {
  patches: unknown[];
  onAction?: (action: UIAction) => void;
  className?: string;
}

/**
 * Safe Zod-validated Generative UI Renderer.
 * Zero arbitrary JSX/HTML execution — renders strictly from the closed 5-component allow-list.
 */
export function DynamicPatchRenderer({
  patches,
  onAction,
  className = 'space-y-3',
}: DynamicPatchRendererProps) {
  const { locale, t } = useI18n();

  const state = useMemo(
    () => applyUIPatches(EMPTY_GENUI_STATE, patches),
    [patches],
  );

  function dispatchAction(rawAction: UIAction) {
    const parsed = UIActionSchema.safeParse(rawAction);
    if (parsed.success) {
      onAction?.(parsed.data);
    }
  }

  return (
    <div data-slot="genui-renderer" className={className}>
      {state.order.map((nodeId) => {
        const node = state.nodes[nodeId];
        if (!node) return null;
        return (
          <RenderedNode
            key={node.node_id}
            node={node}
            locale={locale}
            t={t}
            onAction={dispatchAction}
          />
        );
      })}

      {state.rejectedCount > 0 && state.order.length === 0 && (
        <div
          role="status"
          className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#B45309]"
        >
          {t(
            'Certains éléments interactifs n’ont pas pu être affichés dans le format attendu.',
            'Some interactive cards could not be displayed in the expected format.',
          )}
        </div>
      )}
    </div>
  );
}

function RenderedNode({
  node,
  locale,
  t,
  onAction,
}: {
  node: UINode;
  locale: 'fr' | 'en';
  t: (fr: string, en: string) => string;
  onAction: (action: UIAction) => void;
}) {
  if (node.status === 'streaming') {
    return (
      <div className="animate-pulse rounded-xl border border-[#E8E1DA] bg-[#F7F3EF] p-4">
        <div className="h-3 w-1/3 rounded bg-[#E8E1DA]" />
        <div className="mt-2 h-2.5 w-2/3 rounded bg-[#E8E1DA]" />
      </div>
    );
  }

  switch (node.component) {
    case 'DevilsAdvocateDrawer': {
      const p = node.props;
      const rankChanged = p.simulated_rank !== p.current_rank;
      return (
        <section
          data-genui-component="DevilsAdvocateDrawer"
          className="space-y-3 rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#5E0028]">
              {t('Impact simulé', 'Simulated impact')}
            </span>
            <SectionBadge tone="amber">{p.effort_confidence_label}</SectionBadge>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[#E8E1DA] bg-white p-2.5">
              <span className="block text-[10px] font-medium text-[#615C6B]">
                {t('Score RICE simulé', 'Simulated RICE')}
              </span>
              <div className="mt-0.5 flex items-baseline gap-1.5 font-mono text-xs font-bold tabular-nums">
                <span className="text-[#737373]">{p.current_rice.toFixed(1)}</span>
                <ArrowRight className="h-3 w-3 text-[#C50041]" />
                <span className="text-[#1B0442]">{p.simulated_rice.toFixed(1)}</span>
              </div>
            </div>
            <div className="rounded-lg border border-[#E8E1DA] bg-white p-2.5">
              <span className="block text-[10px] font-medium text-[#615C6B]">
                {t('Rang backlog', 'Backlog rank')}
              </span>
              <div className="mt-0.5 flex items-baseline gap-1.5 font-mono text-xs font-bold tabular-nums">
                <span className="text-[#737373]">#{p.current_rank}</span>
                <ArrowRight className="h-3 w-3 text-[#C50041]" />
                <span className={rankChanged ? 'text-[#C50041]' : 'text-[#047857]'}>
                  #{p.simulated_rank}
                </span>
              </div>
            </div>
          </div>

          {p.sensitivity_summary && (
            <div className="flex items-start gap-2 rounded-lg border border-[#5E0028]/15 bg-[#FAE9F0]/60 p-2.5 text-xs text-[#5E0028]">
              <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C50041]" />
              <p className="leading-relaxed">{p.sensitivity_summary}</p>
            </div>
          )}

          {p.single_customer_warning && (
            <div className="flex items-start gap-2 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-xs text-[#B45309]">
              <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p className="leading-relaxed">{p.single_customer_warning}</p>
            </div>
          )}

          {p.rice_bias_note && (
            <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-xs text-[#047857]">
              <p className="leading-relaxed">{p.rice_bias_note}</p>
            </div>
          )}
        </section>
      );
    }

    case 'OpportunityCostBanner': {
      const p = node.props;
      const isOver = p.would_exceed_must_cap || p.projected_must_pct > p.must_cap_pct;
      return (
        <section
          data-genui-component="OpportunityCostBanner"
          className={`space-y-2.5 rounded-xl border p-3.5 ${
            isOver
              ? 'border-[#FECACA] bg-[#FEF2F2]'
              : 'border-[#A7F3D0] bg-[#ECFDF5]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {isOver ? (
                <AlertTriangle className="h-4 w-4 text-[#DC2626]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#047857]" />
              )}
              <h4
                className={`font-display text-xs font-semibold ${
                  isOver ? 'text-[#DC2626]' : 'text-[#047857]'
                }`}
              >
                {t('Coût d’opportunité sprint', 'Sprint opportunity cost')}
              </h4>
            </div>
            <span className="font-mono text-[11px] font-bold text-[#1B0442] tabular-nums">
              Must {Math.round(p.current_must_pct)}% → {Math.round(p.projected_must_pct)}%
            </span>
          </div>

          {p.summary && (
            <p className="text-xs leading-relaxed text-[#1A1A1A]">{p.summary}</p>
          )}

          {p.displaced_features.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#5E0028]">
                {t(
                  'Sujet(s) à sortir de Must pour rester sous 60 % :',
                  'Item(s) displaced from Must to stay within 60%:',
                )}
              </p>
              <ul className="space-y-1">
                {p.displaced_features.map((feat) => (
                  <li
                    key={feat.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-[#1A1A1A]">{feat.title}</span>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-[#615C6B] tabular-nums">
                      {feat.story_points ?? feat.points ?? 5} pts
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      );
    }

    case 'ComparisonSplitCard': {
      const p = node.props;
      return (
        <section
          data-genui-component="ComparisonSplitCard"
          className="space-y-3 rounded-2xl border border-[#E8E1DA] bg-white p-4 shadow-xs"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="font-display text-sm font-semibold text-[#1B0442]">{p.title}</h4>
              {p.subtitle && <p className="text-xs text-[#615C6B]">{p.subtitle}</p>}
            </div>
            <AiSparkleBadge label={t('Synthèse Copilote IA', 'AI Copilot Synthesis')} tone="rose" />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {p.columns.map((col) => {
              const count = col.accounts_count ?? col.feedback_count ?? 0;
              const countLabel =
                typeof col.accounts_count === 'number'
                  ? t('comptes', 'accounts')
                  : t('retours', 'signals');
              return (
                <div
                  key={col.segment_label}
                  className="space-y-2 rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[#5E0028]">
                      {col.segment_label}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[#1B0442] tabular-nums">
                      {formatEur(col.arr_eur, locale)} · {count} {countLabel}
                    </span>
                  </div>
                  {col.top_requests.length > 0 && (
                    <ul className="space-y-1 text-xs text-[#1A1A1A]">
                      {col.top_requests.map((req, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C50041]" />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {col.key_quote && (
                    <p className="rounded-lg bg-[#FAE9F0]/60 px-2.5 py-1.5 text-[11px] italic text-[#5E0028]">
                      “{col.key_quote}”
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {p.recommendation_summary && (
            <div className="rounded-xl border border-[#5E0028]/15 bg-[#F7F3EF] px-3 py-2 text-xs text-[#1A1A1A]">
              <strong className="font-semibold text-[#5E0028]">
                {t('Arbitrage recommandé : ', 'Recommended trade-off: ')}
              </strong>
              {p.recommendation_summary}
            </div>
          )}
        </section>
      );
    }

    case 'DecisionCard': {
      const p = node.props;
      return (
        <section
          data-genui-component="DecisionCard"
          className="space-y-2.5 rounded-2xl border border-[#E8E1DA] bg-white p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {p.ai_generated && (
              <AiSparkleBadge label={t('Proposition IA', 'AI Proposal')} tone="rose" />
            )}
            <div className="flex items-center gap-1.5">
              <SectionBadge tone="burgundy">
                <span className="font-mono tabular-nums">{formatEur(p.arr_impact_eur, locale)}</span>
              </SectionBadge>
              <SectionBadge tone="sand">
                {p.distinct_customers} {t('clients distincts', 'distinct clients')}
              </SectionBadge>
            </div>
          </div>
          <h4 className="font-display text-sm font-semibold text-[#1B0442]">{p.title}</h4>
          <p className="text-xs leading-relaxed text-[#57534E]">{p.rationale}</p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() =>
                onAction({ action_type: 'approve_decision', decision_id: p.decision_id, node_id: node.node_id })
              }
              className="rounded-lg bg-[#C50041] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5E0028]"
            >
              {t('Approuver', 'Approve')}
            </button>
            <button
              type="button"
              onClick={() =>
                onAction({ action_type: 'defer_decision', decision_id: p.decision_id, node_id: node.node_id })
              }
              className="rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#615C6B] hover:bg-[#F7F3EF]"
            >
              {t('Reporter', 'Defer')}
            </button>
          </div>
        </section>
      );
    }

    case 'StoryDoRCard': {
      const p = node.props;
      return (
        <section
          data-genui-component="StoryDoRCard"
          className="space-y-3 rounded-2xl border border-[#E8E1DA] bg-white p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
              Definition of Ready
            </h4>
            <SectionBadge tone={p.ready_score_pct >= 80 ? 'emerald' : 'amber'}>
              <span className="font-mono tabular-nums">{p.ready_score_pct}%</span>
            </SectionBadge>
          </div>
          {p.mvp_split?.required && (
            <div className="space-y-2 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3">
              <div className="flex items-center justify-between gap-2">
                <AiSparkleBadge label={t('Découpage MVP', 'MVP Split')} tone="amber" />
                <span className="font-mono text-[11px] font-semibold text-[#B45309] tabular-nums">
                  {p.mvp_split.total_points} pts
                </span>
              </div>
              <ul className="space-y-1 text-xs text-[#1A1A1A]">
                {p.mvp_split.proposed_slices.map((s, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Scissors className="h-3 w-3 text-[#B45309]" />
                      {s.title}
                    </span>
                    <span className="font-mono text-[11px] font-semibold tabular-nums">
                      {s.points} pts
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      );
    }
  }
}
