import {
  Compass,
  Globe,
  Menu,
  RefreshCw,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { STAGE_LABELS } from '../../i18n/messages';
import type { WorkspaceSummary, WorkspaceTab } from '../../types/domain';

interface TopBarProps {
  activeTab: WorkspaceTab;
  productName: string;
  summary?: WorkspaceSummary | null;
  isAnalyzing: boolean;
  onAnalyze: () => void;
  onStartTour?: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({
  activeTab,
  productName,
  isAnalyzing,
  onAnalyze,
  onStartTour,
  onOpenMobileNav,
}: TopBarProps) {
  const { locale, setLocale, t } = useI18n();
  const stage = STAGE_LABELS[locale][activeTab];

  const numberedMatch = stage.kicker.match(/^(\d+)\.\s*(.*)$/);
  const kickerBase = (numberedMatch ? numberedMatch[2] : stage.kicker).trim().toLowerCase();
  const titleNorm = stage.title.trim().toLowerCase();
  const isDuplicateKicker =
    kickerBase === titleNorm ||
    titleNorm.includes(kickerBase) ||
    kickerBase.includes(titleNorm);
  const stepBadge = numberedMatch ? numberedMatch[1].padStart(2, '0') : stage.step;

  return (
    <header className="sticky top-0 z-30 border-b border-[#E8E1DA] bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] flex-nowrap items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label={t('Ouvrir la navigation', 'Open navigation')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#E8E1DA] bg-[#FFFCF9] text-[#1A1A1A] hover:border-[#D8CEC5] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="flex min-w-0 items-center gap-2">
            {isDuplicateKicker ? (
              <span className="shrink-0 rounded bg-[#FAE9F0] px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#C50041]">
                {stepBadge}
              </span>
            ) : (
              <>
                <span className="hidden shrink-0 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#C50041] sm:inline">
                  {stage.kicker}
                </span>
                <span className="hidden text-[#D8CEC5] sm:inline">/</span>
              </>
            )}
            <h1 className="font-display truncate text-[15px] font-semibold tracking-[-0.01em] text-[#1B0442] sm:text-[16px]">
              {stage.title}
            </h1>
            <span className="hidden shrink-0 rounded-full border border-[#E8E1DA] bg-[#F7F3EF] px-2 py-0.5 font-mono text-[10px] font-medium text-[#615C6B] md:inline-flex">
              {productName || 'Kairo PM'}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onStartTour && (
            <button
              type="button"
              onClick={onStartTour}
              aria-label={t('Lancer la visite guidée', 'Start guided tour')}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#C50041]/30 bg-[#FAE9F0]/65 px-2.5 text-xs font-semibold text-[#C50041] transition hover:border-[#C50041] hover:bg-[#FAE9F0]"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t('Visite guidée', 'Guided tour')}</span>
            </button>
          )}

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
            className="font-display inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-[#D8CEC5] bg-white px-2.5 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/50 hover:bg-[#FFFCF9] hover:text-[#C50041] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>{isAnalyzing ? t('Analyse…', 'Analyzing…') : t('Analyser', 'Analyze')}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
