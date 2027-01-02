import { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  Globe,
  Loader2,
  PlayCircle,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface HomeLandingProps {
  busyMode: 'demo' | 'live' | null;
  onEnterDemo: (startTour?: boolean) => Promise<void>;
  onEnterLive: (productName: string, sprintCapacity: number, openImport: boolean) => Promise<void>;
}

export function HomeLanding({
  busyMode,
  onEnterDemo,
  onEnterLive,
}: HomeLandingProps) {
  const { locale, setLocale, t } = useI18n();
  const [productName, setProductName] = useState('');
  const [sprintCapacity, setSprintCapacity] = useState(24);

  const effectiveName = productName.trim() || t('Mon Produit', 'My Product');

  return (
    <div className="min-h-screen bg-[#FFFCF9] text-[#1A1A1A] flex flex-col">
      {/* Top Thiga Brand Bar */}
      <header className="border-b-2 border-[#C50041] bg-[#5E0028] text-[#FFFCF9]">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="thiga-wordmark flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#C50041] text-sm text-[#FFFCF9]">
              T
            </div>
            <div className="flex items-center gap-1.5 text-sm">
              <span className="thiga-wordmark text-[13px]">THIGA</span>
              <span className="text-[#E381A2]">·</span>
              <span className="font-display font-semibold">PulsePO</span>
            </div>
          </div>

          <div
            role="group"
            aria-label={t('Langue de l’interface', 'Interface language')}
            className="inline-flex h-8 items-center rounded-md border border-white/20 bg-white/10 p-0.5 text-[11px]"
          >
            <Globe className="mx-1.5 h-3 w-3 text-white/75" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setLocale('fr')}
              aria-pressed={locale === 'fr'}
              className={`rounded px-2 py-0.5 font-mono font-semibold transition ${
                locale === 'fr' ? 'bg-[#C50041] text-white' : 'text-white/75 hover:text-white'
              }`}
            >
              FR
            </button>
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`rounded px-2 py-0.5 font-mono font-semibold transition ${
                locale === 'en' ? 'bg-[#C50041] text-white' : 'text-white/75 hover:text-white'
              }`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Main Hero & Dual-Mode Selector */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 lg:py-14">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C50041]/25 bg-[#FAE9F0] px-3 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#C50041]">
            <Sparkles className="h-3 w-3" />
            {t('Copilote Product Management', 'Product Management Copilot')}
          </span>
          <h1 className="font-display mt-4 text-3xl font-semibold tracking-tight text-[#1B0442] sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
            {t(
              'Passez des retours clients aux User Stories prêtes pour le sprint.',
              'Turn customer feedback into sprint-ready User Stories.',
            )}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#615C6B] sm:text-base">
            {t(
              'Choisissez comment démarrer : explorez le cas complet Kairo PM avec des données réalistes, ou créez votre propre espace produit pour travailler sur vos vrais retours clients.',
              'Choose how to start: explore the full Kairo PM showcase with realistic data, or launch your own product workspace with real customer feedback.',
            )}
          </p>
        </div>

        {/* Two Mode Cards */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: Mode Démo */}
          <section className="po-card flex flex-col justify-between p-6 sm:p-7 border-t-4 border-t-[#C50041]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FAE9F0] px-2.5 py-1 text-[11px] font-semibold text-[#C50041]">
                  <PlayCircle className="h-3.5 w-3.5" />
                  {t('Mode Démo · Données pré-chargées', 'Demo Mode · Pre-loaded data')}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#737373]">Kairo PM</span>
              </div>

              <div>
                <h2 className="font-display text-xl font-semibold text-[#1B0442]">
                  {t('Bac à sable Kairo PM', 'Kairo PM Sandbox')}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#615C6B] sm:text-sm">
                  {t(
                    'Parcourez immédiatement un cas SaaS B2B complet pour tester la synthèse des retours, l’arbitrage du backlog et la rédaction des User Stories.',
                    'Explore a complete B2B SaaS product case immediately to test feedback synthesis, backlog trade-offs, and User Story drafting.',
                  )}
                </p>
              </div>

              <ul className="space-y-2 rounded-xl border border-[#E8E1DA] bg-[#F7F3EF]/70 p-4 text-xs text-[#1A1A1A]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                  <span>
                    {t(
                      '48 retours clients multicanaux avec impact ARR et 3 tensions Enterprise vs SMB',
                      '48 multichannel customer feedback items with ARR impact & 3 Enterprise vs SMB tensions',
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                  <span>
                    {t(
                      '10 sujets priorisés avec scénarios What-If et vue Kanban capacité sprint (24 pts)',
                      '10 prioritized topics with What-If scenarios and 24-pt Sprint Kanban view',
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                  <span>
                    {t(
                      'Génération d’US (INVEST, Gherkin, 4 scénarios QA) + brouillons Jira & Linear',
                      'User Story drafting (INVEST, Gherkin, 4 QA scenarios) + Jira & Linear drafts',
                    )}
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 pt-2 sm:flex-row">
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void onEnterDemo(false)}
                className="font-display inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[6px] bg-[#C50041] px-4 text-sm font-medium text-[#FFFCF9] shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
              >
                {busyMode === 'demo' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlayCircle className="h-4 w-4" />
                )}
                <span>
                  {busyMode === 'demo'
                    ? t('Chargement de la démo…', 'Loading demo…')
                    : t('Explorer la démo Kairo PM', 'Explore Kairo PM Demo')}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void onEnterDemo(true)}
                className="font-display inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-[#C50041]/35 bg-[#FAE9F0]/60 px-4 text-xs font-semibold text-[#C50041] transition hover:border-[#C50041] hover:bg-[#FAE9F0] disabled:opacity-50"
              >
                <Compass className="h-4 w-4" />
                <span>{t('Visite guidée (8 étapes)', 'Guided tour (8 steps)')}</span>
              </button>
            </div>
          </section>

          {/* Card 2: Mode Fonctionnel (Mon espace produit) */}
          <section className="po-card flex flex-col justify-between p-6 sm:p-7 border-t-4 border-t-[#5E0028]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F7F3EF] px-2.5 py-1 text-[11px] font-semibold text-[#5E0028] border border-[#5E0028]/20">
                  <Briefcase className="h-3.5 w-3.5" />
                  {t('Mode Fonctionnel · Vos données', 'Live Workspace · Your data')}
                </span>
                <span className="font-mono text-[11px] font-semibold text-[#059669]">
                  {t('Prêt à l’emploi', 'Ready to use')}
                </span>
              </div>

              <div>
                <h2 className="font-display text-xl font-semibold text-[#1B0442]">
                  {t('Mon espace produit', 'My Product Workspace')}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#615C6B] sm:text-sm">
                  {t(
                    'Démarrez un espace vierge sans donnée fictive : importez un export CSV/JSON (Zendesk, Jira, Monday, tableur) ou saisissez vos propres retours clients.',
                    'Start a clean workspace with zero mock data: import a CSV/JSON export (Zendesk, Jira, Monday, spreadsheet) or log your own customer feedback.',
                  )}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E8E1DA] bg-[#F7F3EF]/70 p-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="home-product-name"
                    className="mb-1 block text-[11px] font-semibold text-[#615C6B]"
                  >
                    {t('Nom de votre produit', 'Your product name')}
                  </label>
                  <input
                    id="home-product-name"
                    type="text"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    placeholder={t('Ex. Mon SaaS B2B, Portail Client…', 'e.g. My B2B SaaS, Customer Portal…')}
                    className="w-full rounded-[6px] border border-[#E8E1DA] bg-white px-3 py-2 text-xs text-[#1A1A1A] placeholder:text-[#737373] focus:border-[#5E0028] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="home-sprint-cap"
                    className="mb-1 block text-[11px] font-semibold text-[#615C6B]"
                  >
                    {t('Capacité sprint', 'Sprint capacity')}
                  </label>
                  <input
                    id="home-sprint-cap"
                    type="number"
                    min={6}
                    max={80}
                    value={sprintCapacity}
                    onChange={(e) => setSprintCapacity(Number(e.target.value) || 24)}
                    className="w-full rounded-[6px] border border-[#E8E1DA] bg-white px-3 py-2 font-mono text-xs text-[#1A1A1A] focus:border-[#5E0028] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 pt-2 sm:flex-row">
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void onEnterLive(effectiveName, sprintCapacity, false)}
                className="font-display inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[6px] bg-[#5E0028] px-4 text-sm font-medium text-[#FFFCF9] shadow-xs transition hover:bg-[#1B0442] disabled:opacity-50"
              >
                {busyMode === 'live' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Briefcase className="h-4 w-4" />
                )}
                <span>{t('Démarrer mon espace', 'Launch workspace')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void onEnterLive(effectiveName, sprintCapacity, true)}
                className="font-display inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-[#5E0028]/30 bg-white px-4 text-xs font-semibold text-[#5E0028] transition hover:border-[#5E0028] hover:bg-[#FAE9F0]/60 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>{t('Importer CSV / JSON', 'Import CSV / JSON')}</span>
              </button>
            </div>
          </section>
        </div>

        <p className="mt-8 text-center text-xs text-[#737373]">
          {t(
            'Vous pourrez basculer à tout moment entre le bac à sable démo et votre espace produit depuis le menu latéral.',
            'You can switch between the demo sandbox and your live product workspace at any time from the sidebar.',
          )}
        </p>
      </main>
    </div>
  );
}
