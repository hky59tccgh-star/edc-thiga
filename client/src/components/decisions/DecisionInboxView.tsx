import {
  ArrowRight,
  Bell,
  CheckCircle2,
  CopyPlus,
  Inbox,
  Lock,
  MailPlus,
  RefreshCw,
} from 'lucide-react';
import type {
  ActDecisionRequest,
  DecisionInboxResponse,
  IncomingSignalScenario,
  SimulateIncomingResponse,
} from '../../api/v2';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../utils/format';
import { CapacityGauge, SectionBadge, SurfaceCard } from '../ui/primitives';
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
  onRetry: () => void;
  onActDecision: (decisionId: string, payload: ActDecisionRequest) => Promise<unknown>;
  onSimulateIncoming: (scenario: IncomingSignalScenario) => Promise<unknown>;
  onOpenDevilsAdvocate: (featureId: string) => void;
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
  onRetry,
  onActDecision,
  onSimulateIncoming,
  onOpenDevilsAdvocate,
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

  return (
    <div className="space-y-5">
      {/* Executive Morning Briefing Header + Interrupt Budget + 1-Click Demo Trigger */}
      <div data-tour="decision-inbox-header">
        <SurfaceCard className="p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <SectionBadge tone="midnight">
                <Bell className="h-3 w-3 text-[#C50041]" aria-hidden="true" />
                <span>
                  {t(
                    `Max ${budget.max_critical_alerts_per_day} alerte critique / jour · Digest matin`,
                    `Max ${budget.max_critical_alerts_per_day} critical alert / day · Morning digest`,
                  )}
                </span>
              </SectionBadge>
              <SectionBadge tone="sand">
                <Lock className="h-3 w-3 text-[#5E0028]" aria-hidden="true" />
                <span>{t('Validation PO requise', 'PO approval required')}</span>
              </SectionBadge>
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={simulating}
              onClick={() => void onSimulateIncoming('enterprise_churn')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
            >
              <MailPlus className={`h-3.5 w-3.5 ${simulating ? 'animate-pulse' : ''}`} />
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs font-semibold text-[#5E0028] transition hover:border-[#C50041]/40 hover:bg-[#FAE9F0]/50 disabled:opacity-50"
            >
              <CopyPlus className="h-3.5 w-3.5" />
              <span>{t('Simuler doublon', 'Simulate duplicate')}</span>
            </button>
          </div>
        </div>

        {/* Live 1-Click Demo Simulation Feedback Banner */}
        {lastSimulation && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#5E0028]/20 bg-[#FAE9F0]/60 px-3.5 py-2.5 text-xs">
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

      {/* 4 Deterministic KPI Cards (ZERO AI sparkles) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          label={t('Décisions en attente', 'Pending decisions')}
          value={String(pendingDecisions.length)}
          sublabel={t(`${decisions.length} proposées au total`, `${decisions.length} total surfaced`)}
        />
        <KpiCard
          label={t('ARR menacé', 'ARR at risk')}
          value={formatEur(atRiskArrEur, locale)}
          sublabel={t('Comptes exposés au churn', 'Accounts exposed to churn')}
          tone="burgundy"
        />
        <KpiCard
          label={t('Capacité Must sprint', 'Sprint Must capacity')}
          value={`${Math.round(cap.must_ratio_pct)} %`}
          sublabel={
            cap.must_over_capacity
              ? t(`Au-dessus du seuil ${cap.must_cap_pct} %`, `Above ${cap.must_cap_pct}% threshold`)
              : t(`Sous le seuil ${cap.must_cap_pct} %`, `Within ${cap.must_cap_pct}% cap`)
          }
          tone={cap.must_over_capacity ? 'danger' : 'emerald'}
        />
        <KpiCard
          label={t('Signaux consolidés', 'Consolidated signals')}
          value={String(totalFeedbacks)}
          sublabel={t(
            `${budget.silent_dedup_count} doublon(s) regroupés`,
            `${budget.silent_dedup_count} duplicate(s) grouped`,
          )}
        />
      </div>

      {/* Deterministic MoSCoW 60% Must Health Strip */}
      <CapacityGauge
        mustPoints={cap.must_points}
        sprintCapacity={cap.sprint_capacity}
        mustRatioPct={cap.must_ratio_pct}
        mustCapPct={cap.must_cap_pct}
        proposedDropTitle={cap.proposed_drop_title}
        label={t('Équilibre MoSCoW · Règle 60 % Must', 'MoSCoW Balance · 60% Must Rule')}
      />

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

          {decisions.length === 0 ? (
            <SurfaceCard className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-[#047857]" />
              <p className="mt-2 font-display text-sm font-semibold text-[#1B0442]">
                {t('Aucune décision critique en attente', 'No pending critical decisions')}
              </p>
              <p className="mt-1 text-xs text-[#615C6B]">
                {t(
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
                {t('Budget d’interruption', 'Interrupt Budget')}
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
                <dd className="mt-0.5 font-semibold text-[#1B0442]">
                  {t('Chaque matin', 'Every morning')}
                </dd>
              </div>
              <div className="rounded-lg border border-[#E8E1DA] bg-white p-2.5">
                <dt className="text-[10px] text-[#615C6B]">{t('Délai de ré-alerte', 'Alert cooldown')}</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[#1B0442] tabular-nums">
                  {budget.cooldown_hours}h
                </dd>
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
                      tone={
                        entry.action === 'approve'
                          ? 'emerald'
                          : entry.action === 'defer'
                            ? 'amber'
                            : 'sand'
                      }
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

function KpiCard({
  label,
  value,
  sublabel,
  tone = 'default',
}: {
  label: string;
  value: string;
  sublabel: string;
  tone?: 'default' | 'burgundy' | 'emerald' | 'danger';
}) {
  const valueColor =
    tone === 'burgundy'
      ? 'text-[#5E0028]'
      : tone === 'emerald'
        ? 'text-[#047857]'
        : tone === 'danger'
          ? 'text-[#DC2626]'
          : 'text-[#1B0442]';

  return (
    <SurfaceCard className="p-3.5">
      <p className="text-[11px] font-medium text-[#615C6B]">{label}</p>
      <p className={`mt-1 font-display text-xl font-bold tabular-nums ${valueColor}`}>{value}</p>
      <p className="mt-0.5 text-[11px] text-[#737373]">{sublabel}</p>
    </SurfaceCard>
  );
}
