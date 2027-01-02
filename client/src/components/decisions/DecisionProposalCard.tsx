import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileCode2,
  Scale,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import type { ActDecisionRequest, DecisionProposal } from '../../api/v2';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../utils/format';
import { AiSparkleBadge, ProactiveBadge, SectionBadge, SurfaceCard } from '../ui/primitives';

interface DecisionProposalCardProps {
  decision: DecisionProposal;
  busy: boolean;
  onAct: (id: string, payload: ActDecisionRequest) => Promise<unknown>;
  onOpenDevilsAdvocate: (featureId: string) => void;
  onOpenStoryStudio?: (featureId: string) => void;
  onJumpToFeedback: (feedbackId: string) => void;
}

export function DecisionProposalCard({
  decision,
  busy,
  onAct,
  onOpenDevilsAdvocate,
  onOpenStoryStudio,
  onJumpToFeedback,
}: DecisionProposalCardProps) {
  const { locale, t } = useI18n();
  const isResolved = decision.status !== 'pending';
  const isApproved = decision.status === 'approved';
  const kindLabel =
    decision.kind === 'promote_must'
      ? t('Passage en Must', 'Promote to Must')
      : decision.kind === 'merge_duplicates'
        ? t('Fusion doublons', 'Merge duplicates')
        : decision.kind === 'capacity_alert'
          ? t('Capacité Must > 60 %', 'Must Capacity > 60%')
          : t('Arbitrage segments', 'Segment trade-off');

  const triggerLabel =
    decision.kind === 'promote_must'
      ? t('Détecté auto · Risque churn', 'Auto-detected · Churn risk')
      : decision.kind === 'capacity_alert'
        ? t('Détecté auto · Cap 60 % Must', 'Auto-detected · 60% Must cap')
        : decision.kind === 'merge_duplicates'
          ? t('Détecté auto · Doublons', 'Auto-detected · Duplicates')
          : t('Détecté auto · Signal récurrent', 'Auto-detected · Recurring signal');
  const triggerTone =
    decision.kind === 'capacity_alert' || decision.priority_level === 'critical'
      ? 'danger'
      : 'emerald';

  return (
    <SurfaceCard
      interactive={!isResolved}
      className={`space-y-3 p-4 ${
        isApproved ? 'border-[#A7F3D0] bg-[#FFFCF9]' : isResolved ? 'opacity-75' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <ProactiveBadge label={triggerLabel} tone={triggerTone} />
          {decision.ai_generated && (
            <AiSparkleBadge label={t('Proposition IA', 'AI Proposal')} tone="rose" />
          )}
          <SectionBadge tone={decision.priority_level === 'critical' ? 'danger' : 'sand'}>
            {kindLabel}
          </SectionBadge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {decision.arr_impact_eur > 0 && (
            <SectionBadge tone="burgundy">
              <TrendingDown className="h-3 w-3" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {formatEur(decision.arr_impact_eur, locale)}
              </span>
            </SectionBadge>
          )}
          {decision.distinct_customers > 0 && (
            <SectionBadge tone="sand">
              <Users className="h-3 w-3" aria-hidden="true" />
              <span className="font-mono tabular-nums">
                {decision.distinct_customers}{' '}
                {t(
                  decision.distinct_customers > 1 ? 'clients distincts' : 'client distinct',
                  decision.distinct_customers > 1 ? 'distinct clients' : 'distinct client',
                )}
              </span>
            </SectionBadge>
          )}
        </div>
      </div>

      <div>
        <h4 className="font-display text-[15px] font-semibold text-[#1B0442]">{decision.title}</h4>
        <p className="mt-1 text-xs leading-relaxed text-[#57534E]">{decision.rationale}</p>
      </div>

      {decision.evidence_feedback_ids.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#737373]">
            {t('Preuves clients :', 'Customer proofs:')}
          </span>
          {decision.evidence_feedback_ids.slice(0, 4).map((fbId) => (
            <button
              key={fbId}
              type="button"
              onClick={() => onJumpToFeedback(fbId)}
              className="rounded-md border border-[#E8E1DA] bg-[#FFFCF9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5E0028] transition hover:border-[#C50041] hover:bg-[#FAE9F0]"
            >
              [{fbId}]
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E1DA]/80 pt-3">
        {isResolved ? (
          <>
            <SectionBadge
              tone={
                isApproved
                  ? 'emerald'
                  : decision.status === 'deferred'
                    ? 'amber'
                    : 'sand'
              }
            >
              <CheckCircle2 className="h-3 w-3" />
              {isApproved
                ? t('Décision approuvée', 'Decision approved')
                : decision.status === 'deferred'
                  ? t('Reportée au prochain digest', 'Deferred to next digest')
                  : t('Écartée', 'Dismissed')}
            </SectionBadge>

            {isApproved && decision.target_feature_id && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDevilsAdvocate(decision.target_feature_id!)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/40 hover:text-[#C50041]"
                >
                  <span>{t('Voir dans le Backlog', 'View in Backlog')}</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
                {onOpenStoryStudio && (
                  <button
                    type="button"
                    onClick={() => onOpenStoryStudio(decision.target_feature_id!)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#5E0028]"
                  >
                    <FileCode2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('Générer la Story', 'Generate Story')}</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onAct(decision.id, { action: 'approve' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#5E0028] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {t('Approuver', 'Approve')}
            </button>

            {decision.target_feature_id && (
              <button
                type="button"
                onClick={() => onOpenDevilsAdvocate(decision.target_feature_id!)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#5E0028]/25 bg-[#FAE9F0] px-3 py-1.5 text-xs font-semibold text-[#5E0028] transition hover:bg-[#5E0028] hover:text-white"
              >
                <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                {t('Avocat du diable', "Devil's Advocate")}
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void onAct(decision.id, { action: 'defer' })}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#615C6B] transition hover:bg-[#F7F3EF] hover:text-[#1A1A1A] disabled:opacity-50"
            >
              <Clock className="h-3.5 w-3.5" />
              {t('Reporter', 'Defer')}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void onAct(decision.id, { action: 'dismiss' })}
              title={t('Écarter cette proposition', 'Dismiss proposal')}
              aria-label={t('Écarter cette proposition', 'Dismiss proposal')}
              className="inline-flex items-center rounded-lg border border-transparent p-1.5 text-[#737373] transition hover:border-[#E8E1DA] hover:bg-[#F7F3EF] hover:text-[#1A1A1A] disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </SurfaceCard>
  );
}
