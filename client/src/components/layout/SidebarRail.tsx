import {
  BarChart3,
  Bot,
  FileCode2,
  Inbox,
  ListOrdered,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Shield,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { HealthResponse } from '../../types/api';
import type { WorkspaceSummary, WorkspaceTab } from '../../types/domain';

interface SidebarRailProps {
  productName: string;
  activeTab: WorkspaceTab;
  collapsed: boolean;
  mobileOpen: boolean;
  summary: WorkspaceSummary | null;
  health: HealthResponse | null;
  counts: { feedbacks: number; features: number; stories: number; pendingProposals: number };
  onSelectTab: (tab: WorkspaceTab) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

const STAGE_ICONS: Array<{ id: WorkspaceTab; icon: typeof Inbox }> = [
  { id: 'inbox', icon: Inbox },
  { id: 'backlog', icon: ListOrdered },
  { id: 'stories', icon: FileCode2 },
  { id: 'copilot', icon: Bot },
  { id: 'benchmarks', icon: BarChart3 },
  { id: 'mcp', icon: Plug },
];

const CONNECTORS: Array<{
  id: string;
  name: string;
  short: string;
  dot: string;
  badge: string;
  kind: 'inbound' | 'draft' | 'mcp';
  cls: string;
}> = [
  { id: 'zendesk', name: 'Zendesk', short: 'ZD', dot: '#0D9488', badge: 'Inbound · Layer 0', kind: 'inbound', cls: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]' },
  { id: 'intercom', name: 'Intercom', short: 'IC', dot: '#2563EB', badge: 'Inbound · Layer 0', kind: 'inbound', cls: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' },
  { id: 'slack', name: 'Slack', short: 'SL', dot: '#611F69', badge: 'Inbound · Layer 0', kind: 'inbound', cls: 'bg-[#FAF5FF] text-[#611F69] border-[#E9D5FF]' },
  { id: 'jira', name: 'Jira', short: 'JR', dot: '#0052CC', badge: 'Draft-Only', kind: 'draft', cls: 'bg-[#F2F0EB] text-[#52525B] border-[#E5E2DC]' },
  { id: 'linear', name: 'Linear', short: 'LN', dot: '#4F46E5', badge: 'Draft-Only', kind: 'draft', cls: 'bg-[#F2F0EB] text-[#52525B] border-[#E5E2DC]' },
  { id: 'mcp', name: 'MCP', short: 'MC', dot: '#059669', badge: '7 outils', kind: 'mcp', cls: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]' },
];

export function SidebarRail({
  productName,
  activeTab,
  collapsed,
  mobileOpen,
  summary,
  health,
  counts,
  onSelectTab,
  onToggleCollapse,
  onCloseMobile,
}: SidebarRailProps) {
  const { locale, t } = useI18n();
  const stageMeta = STAGE_LABELS[locale];
  const modeRaw = (health?.default_mode ?? health?.mode ?? summary?.mode ?? 'offline').toLowerCase();
  const modeLabel = health?.ollama_available
    ? 'Ollama ✓'
    : modeRaw.includes('hybrid')
      ? t('Hybride · Local-First', 'Hybrid · Local-First')
      : modeRaw.includes('ollama')
        ? 'Ollama ✓'
        : 'Offline';
  const modeDot = health?.ollama_available
    ? 'bg-[#059669]'
    : modeRaw.includes('hybrid')
      ? 'bg-[#3730A3]'
      : 'bg-[#9A5B32]';

  function handleSelect(tab: WorkspaceTab) {
    onSelectTab(tab);
    onCloseMobile();
  }

  function renderRailBody(isCompact: boolean, isMobile = false) {
    return (
      <div className="flex h-full flex-col border-r border-[#E5E2DC] bg-white">
        <div className={`border-b border-[#E5E2DC] ${isCompact ? 'px-2 py-3' : 'px-3.5 py-3'}`}>
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between gap-2'}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#3730A3] font-mono text-xs font-bold text-white shadow-xs">
                PO
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-[13px] font-bold tracking-tight text-[#18181B]">
                    <span>PulsePO</span>
                    <span className="text-[#D4CFC5]">·</span>
                    <span className="truncate font-semibold text-[#52525B]">{productName || 'Kairo PM'}</span>
                  </div>
                  <div
                    title={health?.ollama_available ? `Ollama (${health.ollama_models.length} ${t('modèles', 'models')})` : t('Fallback déterministe Tier 0/1', 'Deterministic Tier 0/1 fallback')}
                    className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[#E5E2DC] bg-[#F8F7F4] px-2 py-0.5 text-[10px] font-semibold text-[#52525B]"
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${modeDot}`} />
                    <span className="truncate">{modeLabel}</span>
                  </div>
                </div>
              )}
            </div>
            {isMobile ? (
              <button type="button" onClick={onCloseMobile} aria-label={t('Fermer la navigation', 'Close navigation')} className="rounded-md p-1.5 text-[#71717A] hover:bg-[#F8F7F4] hover:text-[#18181B]">
                <X className="h-4 w-4" />
              </button>
            ) : !isCompact && (
              <button type="button" onClick={onToggleCollapse} title={t('Réduire la barre latérale', 'Collapse sidebar')} aria-label={t('Réduire la barre latérale', 'Collapse sidebar')} className="rounded-md p-1 text-[#71717A] transition hover:bg-[#F8F7F4] hover:text-[#18181B]">
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>
          {!isMobile && isCompact && (
            <button type="button" onClick={onToggleCollapse} title={t('Déplier la barre latérale', 'Expand sidebar')} aria-label={t('Déplier la barre latérale', 'Expand sidebar')} className="mt-2.5 flex w-full items-center justify-center rounded-md border border-[#E5E2DC] bg-[#F8F7F4] py-1 text-[#52525B] transition hover:border-[#D4CFC5] hover:text-[#18181B]">
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <nav aria-label={t('Étapes Product Owner', 'Product Owner workflow')} className="flex-1 space-y-4 overflow-y-auto px-2 py-3 scrollbar-thin">
          <div>
            {!isCompact && (
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                {t('Cycle Product Owner', 'Product Owner Cycle')}
              </p>
            )}
            <ul className="space-y-1">
              {STAGE_ICONS.map(({ id, icon: Icon }) => {
                const stage = stageMeta[id];
                const isActive = activeTab === id;
                const badge =
                  id === 'inbox' ? counts.feedbacks
                    : id === 'backlog' ? counts.features
                      : id === 'stories' ? counts.stories
                        : id === 'copilot' && counts.pendingProposals > 0 ? counts.pendingProposals
                          : null;
                const isPending = id === 'copilot' && counts.pendingProposals > 0;

                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(id)}
                      title={isCompact ? `${stage.kicker} — ${stage.subtitle}` : undefined}
                      className={`group relative flex w-full items-center rounded-lg border transition ${
                        isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2 text-left'
                      } ${
                        isActive
                          ? 'border-[#3730A3]/25 bg-[#EFEEF8] text-[#3730A3]'
                          : 'border-transparent text-[#52525B] hover:border-[#E5E2DC] hover:bg-[#F8F7F4] hover:text-[#18181B]'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#3730A3]' : 'text-[#71717A] group-hover:text-[#18181B]'}`} />
                      {!isCompact && (
                        <div className="min-w-0 flex-1 leading-tight">
                          <span className="block truncate text-[12px] font-semibold">{stage.kicker}</span>
                          <span className="block truncate text-[10px] text-[#71717A]">{stage.subtitle}</span>
                        </div>
                      )}
                      {!isCompact && badge !== null && (
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${isPending ? 'bg-[#9A5B32] text-white' : isActive ? 'bg-[#3730A3] text-white' : 'bg-[#F2F0EB] text-[#52525B]'}`}>
                          {badge}
                        </span>
                      )}
                      {isCompact && isPending && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#9A5B32]" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="border-t border-[#E5E2DC] pt-3">
            {!isCompact ? (
              <div className="mb-2 flex items-center justify-between px-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#71717A]">
                  {t('Connecteurs Live', 'Live Connectors')}
                </p>
                <span className="font-mono text-[10px] font-semibold text-[#059669]">
                  {t('6 actifs', '6 active')}
                </span>
              </div>
            ) : (
              <p className="mb-1.5 text-center font-mono text-[9px] font-semibold uppercase text-[#71717A]">IO</p>
            )}

            <div className={isCompact ? 'flex flex-col items-center gap-1.5' : 'space-y-1.5'}>
              {CONNECTORS.map((c) => {
                const badgeLabel = c.kind === 'mcp' ? t('7 outils', '7 tools') : c.badge;
                return isCompact ? (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect('mcp')}
                    title={`${c.name} — ${badgeLabel}`}
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5E2DC] bg-white font-mono text-[10px] font-bold text-[#18181B] transition hover:border-[#D4CFC5] hover:bg-[#F8F7F4]"
                  >
                    <span className="mr-0.5 h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c.dot }} />
                    {c.short}
                  </button>
                ) : (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelect('mcp')}
                    className="flex w-full items-center justify-between gap-1.5 rounded-lg border border-[#E5E2DC] bg-white px-2 py-1.5 text-left transition hover:border-[#D4CFC5] hover:bg-[#F8F7F4]"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: c.dot }} />
                      <span className="truncate text-[11px] font-semibold text-[#18181B]">{c.name}</span>
                    </span>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${c.cls}`}>
                      {c.kind === 'inbound' && <Shield className="h-2.5 w-2.5" />}
                      {c.kind === 'draft' && <Lock className="h-2.5 w-2.5" />}
                      {badgeLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>
    );
  }

  return (
    <>
      <aside aria-label="Barre latérale PulsePO" className={`hidden shrink-0 transition-[width] duration-200 lg:flex ${collapsed ? 'w-[64px]' : 'w-[240px]'}`}>
        <div className="sticky top-0 h-screen w-full">{renderRailBody(collapsed, false)}</div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-[#18181B]/25 backdrop-blur-[1px]" onClick={onCloseMobile} aria-hidden="true" />
          <div className="relative z-10 h-full w-[264px] max-w-[85vw] shadow-xl">{renderRailBody(false, true)}</div>
        </div>
      )}
    </>
  );
}
