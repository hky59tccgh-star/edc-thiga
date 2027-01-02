import {
  ArrowRight,
  CheckCircle2,
  CopyPlus,
  FileCode2,
  Inbox,
  ListOrdered,
  Lock,
  MailPlus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type {
  ActDecisionRequest,
  DecisionInboxResponse,
  IncomingSignalScenario,
  SimulateIncomingResponse,
} from '../../api/v2';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../utils/format';
import { SectionBadge, SurfaceCard } from '../ui/primitives';
import { DecisionProposalCard } from './DecisionProposalCard';

interface DecisionInboxViewProps {
  inbox: DecisionInboxResponse | null;
  loading: boolean;
  error: string | null;
  actingId: string | null;
  simulating: boolean;
  lastSimulation: SimulateIncomingResponse | null;
  totalFeedbacks: number;
  atRiskArrEur: number;
  workspaceMode?: 'demo' | 'live';
  onRetry: () => void;
  onActDecision: (decisionId: string, payload: ActDecisionRequest) => Promise<unknown>;
  onSimulateIncoming: (scenario: IncomingSignalScenario) => Promise<unknown>;
  onOpenDevilsAdvocate: (featureId: string) => void;
  onOpenStoryStudio?: (featureId: string) => void;
  onOpenImport?: () => void;
  onJumpToFeedback: (feedbackId: string) => void;
  onJumpToEvidence: () => void;
}

export function DecisionInboxView({
  inbox,
  loading,
  error,
  actingId,
  simulating,
  lastSimulation,
  totalFeedbacks,
  atRiskArrEur,
  workspaceMode = 'demo',
  onRetry,
  onActDecision,
  onSimulateIncoming,
  onOpenDevilsAdvocate,
  onOpenStoryStudio,
  onOpenImport,
  onJumpToFeedback,
  onJumpToEvidence,
}: DecisionInboxViewProps) {
  const { locale, t } = useI18n();

  if (loading && !inbox) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl border border-[#E8E1DA] bg-white" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-2xl border border-[#E8E1DA] bg-white lg:col-span-8" />
          <div className="h-64 animate-pulse rounded-2xl border border-[#E8E1DA] bg-white lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (error && !inbox) {
    return (
      <SurfaceCard className="flex flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="font-display text-sm font-semibold text-[#1B0442]">
          {t('Boîte de décisions indisponible', 'Decision Inbox unavailable')}
        </p>
        <p className="max-w-md text-xs text-[#615C6B]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5E0028]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {t('Réessayer', 'Retry')}
        </button>
      </SurfaceCard>
    );
  }

  const budget = inbox?.interrupt_budget ?? {
    max_critical_alerts_per_day: 1,
    critical_alerts_sent_today: 0,
    silent_dedup_count: 0,
    digest_cadence: 'daily_morning',
    cooldown_hours: 72,
  };
  const cap = inbox?.moscow_capacity ?? {
    sprint_capacity: 24,
    must_points: 0,
    must_ratio_pct: 0,
    must_cap_pct: 60,
    must_over_capacity: false,
  };
  const decisions = inbox?.decisions ?? [];
  const pendingDecisions = decisions.filter((d) => d.status === 'pending');
  const actedLog = inbox?.acted_log ?? [];
  const isLiveMode = workspaceMode === 'live';
  const isLiveColdStart = isLiveMode && totalFeedbacks === 0;

  const safeCap = Math.max(1, cap.sprint_capacity);
  const clampedMust = Math.min(100, Math.max(0, Math.round(cap.must_ratio_pct)));
  const withinCapWidth = Math.min(clampedMust, cap.must_cap_pct);
  const excessWidth = Math.max(0, clampedMust - cap.must_cap_pct);

  const onboardingSteps = [
    { icon: Upload, tone: 'text-[#C50041]', title: t('1. Importer CSV/JSON', '1. Import CSV/JSON'), desc: t('Exports Zendesk, Jira, Monday ou tableur vérifiés avant lecture.', 'Zendesk, Jira, Monday, or spreadsheet exports checked before parsing.') },
    { icon: ListOrdered, tone: 'text-[#5E0028]', title: t('2. Analyser & Prioriser', '2. Analyze & Prioritize'), desc: t('Regroupez les signaux et arbitrez votre sprint (RICE × MoSCoW ≤ 60 %).', 'Cluster signals and balance your sprint (RICE × MoSCoW ≤ 60%).') },
    { icon: FileCode2, tone: 'text-[#059669]', title: t('3. Rédiger la 1re Story', '3. Draft 1st Story'), desc: t('Générez une User Story INVEST avec Gherkin et 4 scénarios QA.', 'Generate an INVEST User Story with Gherkin and 4 QA scenarios.') },
  ];

  return (
    <div className="space-y-4">
      {/* Executive Morning Briefing Header + Secondary Demo Triggers */}
      <div data-tour="decision-inbox-header">
        <SurfaceCard className="p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <SectionBadge tone="sand">
                  <Lock className="h-3 w-3 text-[#5E0028]" aria-hidden="true" />
                  <span>{t('Validation PO requise', 'PO approval required')}</span>
                </SectionBadge>
                <span className="text-[11px] font-medium text-[#615C6B]">
                  {t(
                    `Anti-bruit · ${budget.max_critical_alerts_per_day} alerte critique / jour`,
                    `Noise guard · ${budget.max_critical_alerts_per_day} critical alert / day`,
                  )}
                </span>
              </div>
              <h2 className="font-display text-lg font-semibold text-[#1B0442]">
                {t('Briefing matinal — Décisions prêtes à trancher', 'Morning Briefing — Ready Decisions')}
              </h2>
              <p className="text-xs text-[#615C6B]">
                {t(
                  'Seuls les arbitrages à fort impact métier remontent ici. Aucune modification du backlog n’est appliquée sans votre clic.',
                  'Only high-impact product trade-offs surface here. No backlog change is applied without your explicit click.',
                )}
              </p>
            </div>

            {!isLiveMode && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={simulating}
                  onClick={() => void onSimulateIncoming('enterprise_churn')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C50041]/40 bg-[#FFFCF9] px-3 py-1.5 text-xs font-semibold text-[#5E0028] transition hover:border-[#C50041] hover:bg-[#FAE9F0]/60 disabled:opacity-50"
                >
                  <MailPlus className={`h-3.5 w-3.5 text-[#C50041] ${simulating ? 'animate-pulse' : ''}`} />
                  <span>
                    {simulating
                      ? t('Traitement du signal…', 'Processing signal…')
                      : t('Simuler email client entrant', 'Simulate incoming customer email')}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={simulating}
                  onClick={() => void onSimulateIncoming('duplicate_cluster')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#57534E] transition hover:border-[#D8CEC5] hover:bg-[#F7F3EF] hover:text-[#1A1A1A] disabled:opacity-50"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                  <span>{t('Simuler doublon', 'Simulate duplicate')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Live 1-Click Demo Simulation Feedback Banner */}
          {!isLiveMode && lastSimulation && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5E0028]/20 bg-[#FAE9F0]/60 px-3.5 py-2.5 text-xs">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-[#5E0028]">
                    {t('Nouveau signal entrant traité :', 'New incoming signal processed:')}
                  </span>
                  <span className="font-mono font-bold text-[#1B0442]">
                    {lastSimulation.feedback.company} · {formatEur(lastSimulation.feedback.arr_eur, locale)}
                  </span>
                  {typeof lastSimulation.before_rank === 'number' &&
                    typeof lastSimulation.after_rank === 'number' && (
                      <SectionBadge tone="burgundy">
                        <span className="font-mono tabular-nums">
                          {t('Rang', 'Rank')} #{lastSimulation.before_rank} → #{lastSimulation.after_rank}
                        </span>
                      </SectionBadge>
                    )}
                </div>
                <p className="line-clamp-1 text-[11px] text-[#57534E]">
                  “{lastSimulation.feedback.text}”
                </p>
              </div>
              <button
                type="button"
                onClick={() => onJumpToFeedback(lastSimulation.feedback.id)}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#5E0028]/25 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#5E0028] hover:bg-[#5E0028] hover:text-white"
              >
                {t('Voir la preuve', 'Inspect proof')}
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          )}
        </SurfaceCard>
      </div>

      {/* Unified Compact KPI + Deterministic 60% Must Capacity Strip (ZERO AI sparkles) */}
      <SurfaceCard className={`p-3.5 sm:px-4 sm:py-3 ${cap.must_over_capacity ? 'border-[#FECACA]' : ''}`}>
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
          <div className="grid grid-cols-3 divide-x divide-[#E8E1DA] lg:col-span-7">
            <div className="pr-3">
              <p className="text-[11px] font-medium text-[#615C6B]">{t('À arbitrer', 'Pending')}</p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-display text-lg font-bold tabular-nums text-[#1B0442]">{pendingDecisions.length}</span>
                <span className="text-[11px] text-[#737373]">/ {decisions.length} {t('total', 'total')}</span>
              </div>
            </div>
            <div className="px-3">
              <p className="text-[11px] font-medium text-[#615C6B]">{t('ARR menacé', 'ARR at risk')}</p>
              <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-[#5E0028]">
                {formatEur(atRiskArrEur, locale)}
              </p>
            </div>
            <div className="pl-3">
              <p className="text-[11px] font-medium text-[#615C6B]">{t('Signaux consolidés', 'Consolidated signals')}</p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-display text-lg font-bold tabular-nums text-[#1B0442]">{totalFeedbacks}</span>
                {budget.silent_dedup_count > 0 && (
                  <span className="hidden text-[11px] text-[#737373] sm:inline">
                    ({budget.silent_dedup_count} {t('doublons', 'dups')})
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[#E8E1DA] pt-3 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-display font-semibold text-[#1B0442]">
                {t('Capacité Must · Règle 60 %', 'Must Capacity · 60% Rule')}
              </span>
              <span className={`font-mono font-bold tabular-nums ${cap.must_over_capacity ? 'text-[#DC2626]' : 'text-[#047857]'}`}>
                {Math.round(cap.must_ratio_pct)}% ({cap.must_points}/{safeCap} pts)
              </span>
            </div>
            <div className="relative">
              <div
                role="progressbar"
                aria-label={t('Équilibre MoSCoW · Règle 60 % Must', 'MoSCoW Balance · 60% Must Rule')}
                aria-valuenow={Math.round(cap.must_ratio_pct)}
                aria-valuemin={0}
                aria-valuemax={100}
                className="flex h-2 w-full overflow-hidden rounded-full bg-[#F7F3EF] ring-1 ring-inset ring-[#E8E1DA]"
              >
                <div className="h-full bg-[#5E0028] transition-all duration-300" style={{ width: `${withinCapWidth}%` }} />
                {excessWidth > 0 && (
                  <div className="h-full bg-[#DC2626] transition-all duration-300" style={{ width: `${excessWidth}%` }} />
                )}
              </div>
              <div
                aria-hidden="true"
                style={{ left: `${cap.must_cap_pct}%` }}
                className="pointer-events-none absolute -top-0.5 bottom-[-2px] w-0.5 bg-[#1B0442]"
              />
            </div>
            {cap.must_over_capacity && cap.proposed_drop_title ? (
              <p className="truncate text-[11px] font-medium text-[#5E0028]">
                {t('Sortie suggérée :', 'Suggested drop:')} <strong className="font-semibold">{cap.proposed_drop_title}</strong>
              </p>
            ) : (
              <p className="text-[11px] text-[#737373]">
                {cap.must_over_capacity
                  ? t(`Au-dessus du seuil ${cap.must_cap_pct} %`, `Above ${cap.must_cap_pct}% cap`)
                  : t(`Dans la limite ${cap.must_cap_pct} % Must`, `Within ${cap.must_cap_pct}% Must cap`)}
              </p>
            )}
          </div>
        </div>
      </SurfaceCard>

      {/* Main Grid: Decision Cards + Calm Right Rail */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#1B0442]">
              {t('Propositions à arbitrer', 'Proposals to decide')} ({pendingDecisions.length})
            </h3>
            <button
              type="button"
              onClick={onJumpToEvidence}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#5E0028] hover:text-[#C50041]"
            >
              <Inbox className="h-3.5 w-3.5" />
              {t('Explorer le fil de preuves', 'Explore evidence thread')}
            </button>
          </div>

          {isLiveColdStart ? (
            <SurfaceCard className="space-y-4 p-6">
              <div className="space-y-1">
                <h4 className="font-display text-base font-semibold text-[#1B0442]">
                  {t('Démarrez votre espace produit en 3 étapes', 'Launch your product workspace in 3 steps')}
                </h4>
                <p className="text-xs text-[#615C6B]">
                  {t(
                    'Aucun retour client n’est encore chargé. Importez vos données pour activer le tri proactif et la priorisation.',
                    'No customer feedback is loaded yet. Import your data to activate proactive triage and prioritization.',
                  )}
                </p>
              </div>

              <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {onboardingSteps.map(({ icon: StepIcon, tone, title, desc }) => (
                  <li key={title} className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#1B0442]">
                      <StepIcon className={`h-3.5 w-3.5 ${tone}`} aria-hidden="true" />
                      <span>{title}</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[#615C6B]">{desc}</p>
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => (onOpenImport ? onOpenImport() : onJumpToEvidence())}
                  className="font-display inline-flex items-center gap-2 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Importer CSV / JSON', 'Import CSV / JSON')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={onJumpToEvidence}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/40 hover:text-[#C50041]"
                >
                  {t('Ajouter un retour manuellement', 'Log feedback manually')}
                </button>
              </div>
            </SurfaceCard>
          ) : decisions.length === 0 ? (
            <SurfaceCard className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#047857]" />
              <p className="mt-2 font-display text-sm font-semibold text-[#1B0442]">
                {t('Aucune décision critique en attente', 'No pending critical decisions')}
              </p>
              <p className="mt-1 text-xs text-[#615C6B]">
                {isLiveMode
                  ? t(
                      'Votre backlog est équilibré. Ajoutez de nouveaux retours ou lancez une analyse pour détecter de nouveaux arbitrages.',
                      'Your backlog is balanced. Add new customer feedback or run an analysis to surface new trade-offs.',
                    )
                  : t(
                      'Votre backlog est équilibré. Simulez un email client entrant pour tester une remontée proactive.',
                      'Your backlog is balanced. Simulate an incoming customer email to test proactive triage.',
                    )}
              </p>
            </SurfaceCard>
          ) : (
            decisions.map((decision) => (
              <DecisionProposalCard
                key={decision.id}
                decision={decision}
                busy={actingId === decision.id}
                onAct={onActDecision}
                onOpenDevilsAdvocate={onOpenDevilsAdvocate}
                onOpenStoryStudio={onOpenStoryStudio}
                onJumpToFeedback={onJumpToFeedback}
              />
            ))
          )}
        </div>

        {/* Contextual Right Rail */}
        <aside className="space-y-4 lg:col-span-4">
          <SurfaceCard tone="sand" className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
                {t('Anti-bruit · Cadence PO', 'Noise Guard · PO Cadence')}
              </h3>
              <span className="font-mono text-xs font-bold text-[#5E0028] tabular-nums">
                {budget.critical_alerts_sent_today}/{budget.max_critical_alerts_per_day}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-[#57534E]">
              {t(
                'Les signaux mineurs sont fusionnés silencieusement. Une alerte critique n’interrompt votre journée qu’en cas de risque churn ou dépassement de capacité.',
                'Minor signals are silently grouped. A critical alert only interrupts your day for churn risk or capacity overflow.',
              )}
            </p>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg border border-[#E8E1DA] bg-white p-2.5">
                <dt className="text-[10px] text-[#615C6B]">{t('Cadence digest', 'Digest cadence')}</dt>
                <dd className="mt-0.5 font-semibold text-[#1B0442]">{t('Chaque matin', 'Every morning')}</dd>
              </div>
              <div className="rounded-lg border border-[#E8E1DA] bg-white p-2.5">
                <dt className="text-[10px] text-[#615C6B]">{t('Délai de ré-alerte', 'Alert cooldown')}</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1B0442] tabular-nums">{budget.cooldown_hours}h</dd>
              </div>
            </dl>
          </SurfaceCard>

          <SurfaceCard className="space-y-3 p-4">
            <h3 className="font-display text-xs font-semibold uppercase tracking-wide text-[#1B0442]">
              {t('Journal des arbitrages PO', 'PO Decision Log')}
            </h3>
            {actedLog.length === 0 ? (
              <p className="text-xs text-[#615C6B]">
                {t(
                  'Vos approbations et reports apparaîtront ici avec traçabilité complète.',
                  'Your approvals and deferrals will appear here with full auditability.',
                )}
              </p>
            ) : (
              <ul className="space-y-2">
                {actedLog.slice(0, 5).map((entry, idx) => (
                  <li
                    key={`${entry.decision_id}-${idx}`}
                    className="flex items-start justify-between gap-2 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2.5 py-2 text-xs"
                  >
                    <span className="font-medium text-[#1A1A1A]">
                      {entry.title ?? entry.decision_id}
                    </span>
                    <SectionBadge
                      tone={entry.action === 'approve' ? 'emerald' : entry.action === 'defer' ? 'amber' : 'sand'}
                    >
                      {entry.action === 'approve'
                        ? t('Approuvé', 'Approved')
                        : entry.action === 'defer'
                          ? t('Reporté', 'Deferred')
                          : t('Écarté', 'Dismissed')}
                    </SectionBadge>
                  </li>
                ))}
              </ul>
            )}
          </SurfaceCard>
        </aside>
      </div>
    </div>
  );
}
