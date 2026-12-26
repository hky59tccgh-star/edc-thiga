import { Check, Lock, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { MEMORY_SCOPE_I18N, MEMORY_TIER_I18N } from '../../i18n/messages';
import type { MemoryProposal } from '../../types/domain';
import { SegmentBadge } from '../common/Badges';

interface MemoryProposalCardProps {
  proposal: MemoryProposal;
  busy?: boolean;
  onDecide: (proposalId: string, decision: 'accept' | 'reject') => void;
}

export function MemoryProposalCard({
  proposal,
  busy = false,
  onDecide,
}: MemoryProposalCardProps) {
  const { locale, t } = useI18n();
  const tierLabel =
    MEMORY_TIER_I18N[locale][proposal.tier as keyof (typeof MEMORY_TIER_I18N)['fr']] ?? proposal.tier;
  const scopeLabel =
    MEMORY_SCOPE_I18N[locale][proposal.scope as keyof (typeof MEMORY_SCOPE_I18N)['fr']] ?? proposal.scope;
  const resolved = proposal.status === 'accepted' || proposal.status === 'rejected';

  return (
    <div className="rounded-xl border border-[#9A5B32]/35 bg-[#9A5B32]/[0.05] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A5B32]">
          <Lock className="h-3.5 w-3.5" />
          <span>
            {t(
              'Proposition mémoire · Validation PO requise (PO-I09)',
              'Memory proposal · PO approval required (PO-I09)',
            )}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#18181B] border border-[#E5E2DC]">
            {tierLabel}
          </span>
          {proposal.scope !== 'global' ? (
            <SegmentBadge segment={proposal.scope} />
          ) : (
            <span className="rounded bg-white px-2 py-0.5 text-[10px] font-medium text-[#52525B] border border-[#E5E2DC]">
              {scopeLabel}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 rounded-lg border border-[#E5E2DC] bg-white p-2.5 text-xs">
        <p className="font-semibold text-[#3730A3]">{proposal.title}</p>
        <p className="mt-0.5 font-medium text-[#18181B]">{proposal.rule}</p>
        {proposal.rationale && (
          <p className="mt-1 text-[11px] text-[#52525B]">{proposal.rationale}</p>
        )}
      </div>

      {resolved ? (
        <p
          className={`mt-2.5 text-[11px] font-semibold ${
            proposal.status === 'accepted' ? 'text-[#059669]' : 'text-[#71717A]'
          }`}
        >
          {proposal.status === 'accepted'
            ? t('✓ Contrainte enregistrée dans la mémoire produit.', '✓ Constraint saved to product memory.')
            : t('✗ Proposition rejetée — aucune écriture effectuée.', '✗ Proposal rejected — no write performed.')}
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-[#52525B]">
            {t(
              'Zéro écriture silencieuse : confirmez pour ancrer cette règle.',
              'Zero silent write: confirm to anchor this rule.',
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide(proposal.id, 'reject')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E2DC] bg-white px-3 py-1.5 text-xs font-medium text-[#52525B] transition hover:bg-[#F8F7F4] hover:text-[#18181B] disabled:opacity-50"
            >
              <X className="h-3.5 w-3.5" />
              {t('Rejeter', 'Reject')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onDecide(proposal.id, 'accept')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#059669] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#047857] disabled:opacity-50"
            >
              <Check className="h-3.5 w-3.5" />
              {t('Confirmer l’écriture', 'Confirm write')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
