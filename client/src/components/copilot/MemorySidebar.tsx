import { useState } from 'react';
import { Brain, Plus, Trash2, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { MEMORY_SCOPE_I18N, MEMORY_TIER_I18N } from '../../i18n/messages';
import type { CreateMemoryRequest } from '../../types/api';
import type {
  MemoryConstraint,
  MemoryProposal,
  MemoryScope,
  MemoryTier,
} from '../../types/domain';
import { SegmentBadge } from '../common/Badges';
import { MemoryProposalCard } from './MemoryProposalCard';

interface MemorySidebarProps {
  memory: MemoryConstraint[];
  pendingProposals: MemoryProposal[];
  busyProposalId: string | null;
  onDecideProposal: (proposalId: string, decision: 'accept' | 'reject') => void;
  onCreateMemory: (payload: CreateMemoryRequest) => Promise<void>;
  onDeleteMemory: (constraintId: string) => Promise<void>;
}

const TIERS: MemoryTier[] = ['sprint', 'evergreen', 'inferred'];
const SCOPES: MemoryScope[] = ['global', 'enterprise', 'mid_market', 'smb'];

export function MemorySidebar({
  memory,
  pendingProposals,
  busyProposalId,
  onDecideProposal,
  onCreateMemory,
  onDeleteMemory,
}: MemorySidebarProps) {
  const { locale, t } = useI18n();
  const [viewFilter, setViewFilter] = useState<'all' | 'sprint' | 'evergreen' | 'segment'>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CreateMemoryRequest>({
    tier: 'evergreen',
    scope: 'global',
    title: '',
    rule: '',
    source: 'Product Owner (manuel)',
  });

  const activeConstraints = memory.filter((m) => m.active !== false);
  const visibleConstraints = activeConstraints.filter((m) => {
    if (viewFilter === 'all') return true;
    if (viewFilter === 'segment') return m.scope !== 'global';
    return m.tier === viewFilter;
  });

  async function handleAddSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.rule.trim()) return;
    setSaving(true);
    try {
      await onCreateMemory(form);
      setForm({
        tier: 'evergreen',
        scope: 'global',
        title: '',
        rule: '',
        source: 'Product Owner (manuel)',
      });
      setShowAdd(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleTombstone(id: string) {
    setDeletingId(id);
    try {
      await onDeleteMemory(id);
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <aside className="space-y-4">
      {pendingProposals.length > 0 && (
        <div className="space-y-2.5">
          {pendingProposals.map((proposal) => (
            <MemoryProposalCard
              key={proposal.id}
              proposal={proposal}
              busy={busyProposalId === proposal.id}
              onDecide={onDecideProposal}
            />
          ))}
        </div>
      )}

      <div className="po-card space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-[#C50041]" />
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
                {t('Règles produit actives', 'Active Product Rules')}
              </h3>
              <p className="text-[10px] text-[#737373]">
                {t('OKR, capacité sprint et garde-fous stratégiques', 'OKRs, sprint capacity & strategic guardrails')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#C50041]/25 bg-[#C50041]/8 px-2.5 py-1 text-[11px] font-semibold text-[#C50041] hover:bg-[#C50041]/15"
          >
            {showAdd ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {showAdd ? t('Fermer', 'Close') : t('Ajouter', 'Add')}
          </button>
        </div>

        {showAdd && (
          <form
            onSubmit={handleAddSubmit}
            className="space-y-2 rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <select
                value={form.tier}
                onChange={(e) => setForm((f) => ({ ...f, tier: e.target.value as MemoryTier }))}
                className="rounded-lg border border-[#E8E1DA] bg-white px-2 py-1.5 text-xs focus:border-[#C50041] focus:outline-none"
              >
                {TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {MEMORY_TIER_I18N[locale][tier]}
                  </option>
                ))}
              </select>

              <select
                value={form.scope}
                onChange={(e) =>
                  setForm((f) => ({ ...f, scope: e.target.value as MemoryScope }))
                }
                className="rounded-lg border border-[#E8E1DA] bg-white px-2 py-1.5 text-xs focus:border-[#C50041] focus:outline-none"
              >
                {SCOPES.map((s) => (
                  <option key={s} value={s}>
                    {MEMORY_SCOPE_I18N[locale][s]}
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              required
              minLength={3}
              placeholder={t('Titre (ex. Cap rétention Enterprise Q2)', 'Title (e.g. Q2 Enterprise retention focus)')}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs focus:border-[#C50041] focus:outline-none"
            />
            <textarea
              rows={2}
              required
              minLength={5}
              placeholder={t(
                'Règle produit (ex. Prioriser SSO SAML et conformité SOC2 pour comptes >50k€)',
                'Product rule (e.g. Prioritize SAML SSO and SOC2 compliance for accounts >€50k)',
              )}
              value={form.rule}
              onChange={(e) => setForm((f) => ({ ...f, rule: e.target.value }))}
              className="w-full rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs focus:border-[#C50041] focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-[#C50041] py-1.5 text-xs font-semibold text-white hover:bg-[#5E0028] disabled:opacity-50"
            >
              {saving ? t('Enregistrement…', 'Saving…') : t('Enregistrer la contrainte', 'Save constraint')}
            </button>
          </form>
        )}

        <div className="flex flex-wrap gap-1">
          <ScopeChip
            active={viewFilter === 'all'}
            label={`${t('Toutes', 'All')} (${activeConstraints.length})`}
            onClick={() => setViewFilter('all')}
          />
          <ScopeChip
            active={viewFilter === 'sprint'}
            label={`${t('Sprint actif', 'Active sprint')} (${activeConstraints.filter((m) => m.tier === 'sprint').length})`}
            onClick={() => setViewFilter('sprint')}
          />
          <ScopeChip
            active={viewFilter === 'evergreen'}
            label={`${t('Durables', 'Durable')} (${activeConstraints.filter((m) => m.tier === 'evergreen').length})`}
            onClick={() => setViewFilter('evergreen')}
          />
          <ScopeChip
            active={viewFilter === 'segment'}
            label={`${t('Par segment', 'By segment')} (${activeConstraints.filter((m) => m.scope !== 'global').length})`}
            onClick={() => setViewFilter('segment')}
          />
        </div>

        {visibleConstraints.length === 0 ? (
          <p className="py-4 text-center text-xs text-[#737373]">
            {t('Aucune contrainte active dans cette vue mémoire.', 'No active constraint in this memory view.')}
          </p>
        ) : (
          <div className="space-y-2">
            {visibleConstraints.map((item) => (
              <div
                key={item.id}
                className="group rounded-lg border border-[#E8E1DA] bg-[#FFFCF9]/70 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded border border-[#E8E1DA] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#C50041]">
                        {MEMORY_TIER_I18N[locale][item.tier as MemoryTier] ?? item.tier}
                      </span>
                      {item.scope !== 'global' ? (
                        <SegmentBadge segment={item.scope} />
                      ) : (
                        <span className="text-[10px] text-[#737373]">Global</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-semibold text-[#1A1A1A]">{item.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#27272A]">
                      {item.rule}
                    </p>
                    {item.source && (
                      <p className="mt-1 text-[10px] text-[#737373]">Source : {item.source}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={deletingId === item.id}
                    onClick={() => void handleTombstone(item.id)}
                    title={t('Archiver cette règle', 'Archive this rule')}
                    aria-label={`Supprimer la contrainte ${item.title}`}
                    className="rounded p-1 text-[#737373] transition hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

function ScopeChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
        active
          ? 'border-[#C50041] bg-[#C50041] text-white'
          : 'border-[#E8E1DA] bg-white text-[#615C6B] hover:border-[#D8CEC5]'
      }`}
    >
      {label}
    </button>
  );
}
