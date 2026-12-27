import {
  AlertTriangle,
  FileCheck2,
  Globe,
  Inbox,
  Menu,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  TrendingDown,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { WorkspaceSummary, WorkspaceTab } from '../../types/domain';
import { formatEur } from '../../utils/format';

interface TopBarProps {
  activeTab: WorkspaceTab;
  productName: string;
  summary: WorkspaceSummary | null;
  isAnalyzing: boolean;
  isResetting: boolean;
  onAnalyze: () => void;
  onResetDemo: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  activeTab,
  productName,
  summary,
  isAnalyzing,
  isResetting,
  onAnalyze,
  onResetDemo,
  onOpenMobileNav,
}: TopBarProps) {
  const { locale, setLocale, t } = useI18n();
  const stage = STAGE_LABELS[locale][activeTab];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E8E1DA] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex min-h-[56px] max-w-[1440px] flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-4 py-2 sm:px-6 2xl:flex-nowrap 2xl:py-0">
        {/* Left: Mobile Drawer Trigger + Active Stage Title */}
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label={t('Ouvrir la navigation et les connecteurs', 'Open navigation and connectors')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E8E1DA] bg-[#FFFCF9] text-[#1A1A1A] hover:border-[#D8CEC5] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-baseline gap-2">
            <span className="shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#C50041]">
              {stage.kicker}
            </span>
            <span className="text-[#D8CEC5]">/</span>
            <h1 className="font-display truncate text-[16px] font-semibold tracking-[-0.01em] text-[#1B0442]">
              {stage.title}
            </h1>
            <span className="hidden text-xs text-[#737373] lg:hidden sm:inline">
              · {productName || 'Kairo PM'}
            </span>
          </div>
        </div>

        {/* Center: Compact KPI Strip Pills */}
        {summary && (
          <div className="order-3 flex w-full items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-thin 2xl:order-2 2xl:w-auto 2xl:pb-0">
            <KpiPill
              icon={<Inbox className="h-3 w-3 text-[#C50041]" />}
              label={t('Feedbacks', 'Feedback')}
              value={String(summary.total_feedbacks)}
            />
            <KpiPill
              icon={<ShieldAlert className="h-3 w-3 text-[#DC2626]" />}
              label={t('Injections PO-I07', 'PO-I07 Injections')}
              value={String(summary.blocked_injections)}
              tone={summary.blocked_injections > 0 ? 'crimson' : 'default'}
            />
            <KpiPill
              icon={<TrendingDown className="h-3 w-3 text-[#5E0028]" />}
              label={t('ARR à risque', 'ARR at risk')}
              value={formatEur(summary.at_risk_arr_eur, locale)}
              tone="copper"
            />
            <KpiPill
              icon={<AlertTriangle className="h-3 w-3 text-[#D97706]" />}
              label={t('Conflits', 'Conflicts')}
              value={String(summary.conflicts_detected)}
              tone={summary.conflicts_detected > 0 ? 'amber' : 'default'}
            />
            <KpiPill
              icon={<FileCheck2 className="h-3 w-3 text-[#059669]" />}
              label="Stories"
              value={`${summary.total_stories}/${summary.total_features}`}
              tone="emerald"
            />
          </div>
        )}

        {/* Right: Language Switcher & Primary Workspace Actions */}
        <div className="order-2 flex shrink-0 items-center gap-2 2xl:order-3">
          <div
            role="group"
            aria-label={t('Langue de l’interface', 'Interface language')}
            className="inline-flex h-8 items-center rounded-md border border-[#E8E1DA] bg-[#FFFCF9] p-0.5 text-[11px]"
          >
            <Globe className="mx-1.5 h-3 w-3 text-[#737373]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setLocale('fr')}
              aria-pressed={locale === 'fr'}
              className={`rounded px-1.5 py-0.5 font-mono font-semibold transition ${
                locale === 'fr'
                  ? 'bg-white text-[#C50041] shadow-2xs'
                  : 'text-[#737373] hover:text-[#1A1A1A]'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`rounded px-1.5 py-0.5 font-mono font-semibold transition ${
                locale === 'en'
                  ? 'bg-white text-[#C50041] shadow-2xs'
                  : 'text-[#737373] hover:text-[#1A1A1A]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing}
            className="font-display inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#C50041] px-3 text-xs font-medium text-[#FFFCF9] shadow-2xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? t('Analyse…', 'Analyzing…') : t('Analyser', 'Analyze')}</span>
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            disabled={isResetting}
            title={t('Réinitialiser les données de démonstration', 'Reset demo workspace data')}
            className="font-display inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#5E0028]/30 bg-white px-2.5 text-xs font-medium text-[#5E0028] transition hover:border-[#5E0028] hover:bg-[#FAE9F0]/60 disabled:opacity-50"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${isResetting ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{t('Réinitialiser démo', 'Reset demo')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

function KpiPill({
  icon,
  label,
  value,
  tone = 'default',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: 'default' | 'crimson' | 'copper' | 'amber' | 'emerald';
}) {
  const toneClasses =
    tone === 'crimson'
      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
      : tone === 'copper'
        ? 'border-[#5E0028]/25 bg-[#FDE5ED] text-[#5E0028]'
        : tone === 'amber'
          ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
          : tone === 'emerald'
            ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
            : 'border-[#E8E1DA] bg-[#FFFCF9] text-[#1A1A1A]';

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] ${toneClasses}`}
    >
      {icon}
      <span className="font-medium text-[#615C6B]">{label}</span>
      <span className="font-mono font-bold tabular-nums">{value}</span>
    </div>
  );
}
