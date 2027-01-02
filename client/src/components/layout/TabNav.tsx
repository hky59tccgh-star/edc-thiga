import {
  BellDot,
  Bot,
  FileCode2,
  Inbox,
  ListOrdered,
  Plug,
  Terminal,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { WorkspaceTab } from '../../types/domain';

interface TabNavProps {
  activeTab: WorkspaceTab;
  onSelect: (tab: WorkspaceTab) => void;
  counts: {
    decisions: number;
    feedbacks: number;
    features: number;
    stories: number;
    pendingProposals: number;
  };
}

const TAB_ICONS: Array<{ id: WorkspaceTab; icon: typeof Inbox }> = [
  { id: 'decisions', icon: BellDot },
  { id: 'inbox', icon: Inbox },
  { id: 'backlog', icon: ListOrdered },
  { id: 'stories', icon: FileCode2 },
  { id: 'copilot', icon: Bot },
  { id: 'integrations', icon: Plug },
  { id: 'developer', icon: Terminal },
];

export function TabNav({ activeTab, onSelect, counts }: TabNavProps) {
  const { locale, t } = useI18n();
  const stageMeta = STAGE_LABELS[locale];

  return (
    <nav
      data-tour="sidebar-nav"
      aria-label={t('Navigation principale PulsePO', 'PulsePO primary navigation')}
      className="border-b border-[#E8E1DA] bg-white"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex gap-1 overflow-x-auto py-1.5 scrollbar-thin">
          {TAB_ICONS.map(({ id, icon: Icon }) => {
            const meta = stageMeta[id];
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

            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelect(id)}
                className={`group flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                  isActive
                    ? 'border-[#C50041]/30 bg-[#C50041]/8 text-[#C50041] shadow-xs'
                    : 'border-transparent text-[#615C6B] hover:border-[#E8E1DA] hover:bg-[#FFFCF9] hover:text-[#1A1A1A]'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-[#C50041]' : 'text-[#737373] group-hover:text-[#1A1A1A]'
                  }`}
                />
                <div className="leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[9px] font-semibold tracking-wider uppercase opacity-75">
                      {meta.step}
                    </span>
                    {badge !== null && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums ${
                          id === 'copilot' && counts.pendingProposals > 0
                            ? 'bg-[#5E0028] text-white'
                            : isActive
                              ? 'bg-[#C50041] text-white'
                              : 'bg-[#E8E1DA]/80 text-[#615C6B]'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <span className="block text-xs font-semibold">{meta.title}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
