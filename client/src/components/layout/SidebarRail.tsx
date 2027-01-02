import {
  ArrowLeftRight,
  BellDot,
  Bot,
  FileCode2,
  Inbox,
  ListOrdered,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  RotateCcw,
  Terminal,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { WorkspaceTab } from '../../types/domain';

interface SidebarRailProps {
  productName: string;
  workspaceMode: 'demo' | 'live';
  activeTab: WorkspaceTab;
  collapsed: boolean;
  mobileOpen: boolean;
  isResetting: boolean;
  counts: {
    decisions: number;
    feedbacks: number;
    features: number;
    stories: number;
    pendingProposals: number;
  };
  onSelectTab: (tab: WorkspaceTab) => void;
  onReturnHome: () => void;
  onResetDemo: () => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

const PRIMARY_STAGES: Array<{ id: WorkspaceTab; icon: typeof Inbox }> = [
  { id: 'decisions', icon: BellDot },
  { id: 'inbox', icon: Inbox },
  { id: 'backlog', icon: ListOrdered },
  { id: 'stories', icon: FileCode2 },
  { id: 'copilot', icon: Bot },
];

export function SidebarRail({
  productName,
  workspaceMode,
  activeTab,
  collapsed,
  mobileOpen,
  isResetting,
  counts,
  onSelectTab,
  onReturnHome,
  onResetDemo,
  onToggleCollapse,
  onCloseMobile,
}: SidebarRailProps) {
  const { locale, t } = useI18n();
  const stageMeta = STAGE_LABELS[locale];

  function handleSelect(tab: WorkspaceTab) {
    onSelectTab(tab);
    onCloseMobile();
  }

  function renderRailBody(isCompact: boolean, isMobile = false) {
    const intMeta = stageMeta.integrations;
    const isIntActive = activeTab === 'integrations';
    const devMeta = stageMeta.developer;
    const isDevActive = activeTab === 'developer';

    return (
      <div className="flex h-full flex-col border-r border-[#E8E1DA] bg-white">
        <div className={`border-b-2 border-[#C50041] bg-[#5E0028] text-[#FFFCF9] ${isCompact ? 'px-2 py-3' : 'px-3.5 py-3.5'}`}>
          <div className={`flex items-center ${isCompact ? 'justify-center' : 'justify-between gap-2'}`}>
            <button
              type="button"
              onClick={onReturnHome}
              title={t('Retour à l’accueil / changer de mode', 'Back to home / switch mode')}
              className="flex min-w-0 items-center gap-2.5 text-left transition hover:opacity-90"
            >
              <div className="thiga-wordmark flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-[#C50041] text-[13px] text-[#FFFCF9] shadow-xs">
                T
              </div>
              {!isCompact && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 truncate text-[13px] tracking-tight text-[#FFFCF9]">
                    <span className="thiga-wordmark text-[12px] text-[#FFFCF9]">THIGA</span>
                    <span className="text-[#E381A2]">·</span>
                    <span className="font-display truncate font-semibold text-[#FFFCF9]">PulsePO</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] font-medium text-white/80">
                    {productName || 'Kairo PM'} ·{' '}
                    <span className="text-[#FDE5ED]">
                      {workspaceMode === 'demo' ? t('Démo', 'Demo') : t('Espace actif', 'Live')}
                    </span>
                  </p>
                </div>
              )}
            </button>
            {isMobile ? (
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label={t('Fermer la navigation', 'Close navigation')}
                className="rounded-[6px] p-1.5 text-white/75 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title={t('Réduire la barre latérale', 'Collapse sidebar')}
                aria-label={t('Réduire la barre latérale', 'Collapse sidebar')}
                className="rounded-[6px] p-1 text-white/75 transition hover:bg-white/10 hover:text-white"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </div>
          {!isMobile && isCompact && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={t('Déplier la barre latérale', 'Expand sidebar')}
              aria-label={t('Déplier la barre latérale', 'Expand sidebar')}
              className="mt-2.5 flex w-full items-center justify-center rounded-[6px] border border-white/20 bg-white/10 py-1 text-white/85 transition hover:bg-white/20 hover:text-white"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <nav
          data-tour="sidebar-nav"
          aria-label={t('Navigation produit', 'Product navigation')}
          className="flex flex-1 flex-col justify-between overflow-y-auto px-2 py-3 scrollbar-thin"
        >
          <div>
            {!isCompact && (
              <p className="mb-1.5 px-2 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#737373]">
                {t('Cycle Produit', 'Product Workflow')}
              </p>
            )}
            <ul className="space-y-1">
              {PRIMARY_STAGES.map(({ id, icon: Icon }) => {
                const stage = stageMeta[id];
                const isActive = activeTab === id;
                const badge =
                  id === 'decisions'
                    ? counts.decisions
                    : id === 'inbox'
                      ? counts.feedbacks
                      : id === 'backlog'
                        ? counts.features
                        : id === 'stories'
                          ? counts.stories
                          : id === 'copilot' && counts.pendingProposals > 0
                            ? counts.pendingProposals
                            : null;
                const isPending =
                  (id === 'decisions' && counts.decisions > 0) ||
                  (id === 'copilot' && counts.pendingProposals > 0);

                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(id)}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={isCompact ? `${stage.kicker} — ${stage.subtitle}` : undefined}
                      title={isCompact ? `${stage.kicker} — ${stage.subtitle}` : undefined}
                      className={`group relative flex w-full items-center rounded-lg border transition ${
                        isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2.5 text-left'
                      } ${
                        isActive
                          ? 'border-[#C50041]/25 bg-[#FAE9F0] text-[#C50041]'
                          : 'border-transparent text-[#615C6B] hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#1A1A1A]'
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? 'text-[#C50041]' : 'text-[#737373] group-hover:text-[#1A1A1A]'
                        }`}
                      />
                      {!isCompact && (
                        <div className="min-w-0 flex-1 leading-tight">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-[12px] font-semibold">{stage.kicker}</span>
                            {id === 'decisions' && (
                              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                                <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full bg-[#10B981] opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-[#059669]" />
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-[10px] text-[#737373]">{stage.subtitle}</span>
                        </div>
                      )}
                      {!isCompact && badge !== null && (
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                            isPending
                              ? 'bg-[#5E0028] text-white'
                              : isActive
                                ? 'bg-[#C50041] text-white'
                                : 'bg-[#F7F3EF] text-[#615C6B]'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                      {isCompact && id === 'decisions' && (
                        <span className="absolute left-1.5 top-1.5 flex h-2 w-2" aria-hidden="true">
                          <span className="absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full bg-[#10B981] opacity-75" />
                          <span className="relative inline-flex h-2 w-2 rounded-full bg-[#059669]" />
                        </span>
                      )}
                      {isCompact && isPending && (
                        <span
                          aria-hidden="true"
                          className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#5E0028]"
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="space-y-1 border-t border-[#E8E1DA] pt-3">
            <button
              type="button"
              onClick={() => handleSelect('integrations')}
              aria-current={isIntActive ? 'page' : undefined}
              aria-label={isCompact ? intMeta.title : undefined}
              title={isCompact ? intMeta.title : undefined}
              className={`group flex w-full items-center rounded-lg border transition ${
                isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2 text-left'
              } ${
                isIntActive
                  ? 'border-[#C50041]/25 bg-[#FAE9F0] text-[#C50041]'
                  : 'border-transparent text-[#615C6B] hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#1A1A1A]'
              }`}
            >
              <Plug
                className={`h-4 w-4 shrink-0 ${
                  isIntActive ? 'text-[#C50041]' : 'text-[#737373] group-hover:text-[#1A1A1A]'
                }`}
              />
              {!isCompact && (
                <div className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[12px] font-semibold">{intMeta.kicker}</span>
                  <span className="block truncate text-[10px] text-[#737373]">{intMeta.subtitle}</span>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleSelect('developer')}
              aria-current={isDevActive ? 'page' : undefined}
              aria-label={isCompact ? devMeta.title : undefined}
              title={isCompact ? devMeta.title : undefined}
              className={`group flex w-full items-center rounded-lg border transition ${
                isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2 text-left'
              } ${
                isDevActive
                  ? 'border-[#C50041]/25 bg-[#FAE9F0] text-[#C50041]'
                  : 'border-transparent text-[#615C6B] hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#1A1A1A]'
              }`}
            >
              <Terminal
                className={`h-4 w-4 shrink-0 ${
                  isDevActive ? 'text-[#C50041]' : 'text-[#737373] group-hover:text-[#1A1A1A]'
                }`}
              />
              {!isCompact && (
                <div className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[12px] font-semibold">{devMeta.kicker}</span>
                  <span className="block truncate text-[10px] text-[#737373]">{devMeta.subtitle}</span>
                </div>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                onCloseMobile();
                onReturnHome();
              }}
              aria-label={isCompact ? t('Changer de mode (Démo / Mon espace)', 'Switch mode (Demo / My workspace)') : undefined}
              title={t('Changer de mode (Démo / Mon espace)', 'Switch mode (Demo / My workspace)')}
              className={`group flex w-full items-center rounded-lg border border-transparent text-[#615C6B] transition hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#1A1A1A] ${
                isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2 text-left'
              }`}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#737373] group-hover:text-[#C50041]" />
              {!isCompact && (
                <span className="truncate text-[12px] font-medium">
                  {t('Changer de mode', 'Switch mode')}
                </span>
              )}
            </button>

            {workspaceMode === 'demo' && (
              <button
                type="button"
                disabled={isResetting}
                onClick={onResetDemo}
                aria-label={isCompact ? t('Réinitialiser le bac à sable démo', 'Reset demo sandbox') : undefined}
                title={t('Réinitialiser le bac à sable démo', 'Reset demo sandbox')}
                className={`group flex w-full items-center rounded-lg border border-transparent text-[#737373] transition hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#5E0028] disabled:opacity-50 ${
                  isCompact ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-1.5 text-left'
                }`}
              >
                <RotateCcw className={`h-3.5 w-3.5 shrink-0 ${isResetting ? 'animate-spin' : ''}`} />
                {!isCompact && (
                  <span className="truncate text-[11px] font-medium">
                    {t('Réinitialiser la démo', 'Reset demo')}
                  </span>
                )}
              </button>
            )}
          </div>
        </nav>
      </div>
    );
  }

  return (
    <>
      <aside
        aria-label={t('Barre latérale PulsePO', 'PulsePO sidebar')}
        className={`hidden shrink-0 transition-[width] duration-200 lg:flex ${
          collapsed ? 'w-[64px]' : 'w-[240px]'
        }`}
      >
        <div className="sticky top-0 h-screen w-full">{renderRailBody(collapsed, false)}</div>
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#1A1A1A]/25 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[264px] max-w-[85vw] shadow-xl">
            {renderRailBody(false, true)}
          </div>
        </div>
      )}
    </>
  );
}
