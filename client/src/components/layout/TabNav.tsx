import {
  BarChart3,
  Bot,
  FileCode2,
  Inbox,
  ListOrdered,
  Plug,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { WorkspaceTab } from '../../types/domain';

interface TabNavProps {
  activeTab: WorkspaceTab;
  onSelect: (tab: WorkspaceTab) => void;
  counts: {
    feedbacks: number;
    features: number;
    stories: number;
    pendingProposals: number;
  };
}

const TAB_ICONS: Array<{ id: WorkspaceTab; icon: typeof Inbox }> = [
  { id: 'inbox', icon: Inbox },
  { id: 'backlog', icon: ListOrdered },
  { id: 'stories', icon: FileCode2 },
  { id: 'copilot', icon: Bot },
  { id: 'benchmarks', icon: BarChart3 },
  { id: 'mcp', icon: Plug },
];

export function TabNav({ activeTab, onSelect, counts }: TabNavProps) {
  const { locale, t } = useI18n();
  const stageMeta = STAGE_LABELS[locale];

  return (
    <nav
      aria-label={t('Navigation principale PulsePO', 'PulsePO primary navigation')}
      className="border-b border-[#E5E2DC] bg-white"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex gap-1 overflow-x-auto py-2 scrollbar-thin">
          {TAB_ICONS.map(({ id, icon: Icon }) => {
            const meta = stageMeta[id];
            const isActive = activeTab === id;
            const badge =
              id === 'inbox'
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
                className={`group flex shrink-0 items-center gap-2.5 rounded-lg border px-3.5 py-2 text-left transition ${
                  isActive
                    ? 'border-[#3730A3]/30 bg-[#3730A3]/8 text-[#3730A3] shadow-xs'
                    : 'border-transparent text-[#52525B] hover:border-[#E5E2DC] hover:bg-[#F8F7F4] hover:text-[#18181B]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-[#3730A3]' : 'text-[#71717A] group-hover:text-[#18181B]'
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
                            ? 'bg-[#9A5B32] text-white'
                            : isActive
                              ? 'bg-[#3730A3] text-white'
                              : 'bg-[#E5E2DC]/80 text-[#52525B]'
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
