import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import { DEFAULT_INVARIANTS_I18N } from '../../i18n/messages';
import type { ConnectorExportResponse } from '../../types/api';
import type { InvariantReport, PipelineTrace } from '../../types/domain';
import {
  formatLatency,
  formatUsd,
  getTraceCost,
  getTraceIterations,
  getTraceModel,
  getTraceTier,
} from '../../utils/format';
import { RoutingTierPill } from '../common/Badges';

interface InvariantFirewallProps {
  featureId: string | null;
  qaTestCount?: number;
  report: InvariantReport | null | undefined;
  trace: PipelineTrace | null | undefined;
  onDraftExported?: (target: 'jira' | 'linear', storyId: string, qaCount: number) => void;
}

export function InvariantFirewall({
  featureId,
  qaTestCount = 4,
  report,
  trace,
  onDraftExported,
}: InvariantFirewallProps) {
  const { locale, t } = useI18n();
  const [exportingTarget, setExportingTarget] = useState<'jira' | 'linear' | null>(null);
  const [draftState, setDraftState] = useState<{
    featureId: string;
    target: 'jira' | 'linear';
    response: ConnectorExportResponse;
  } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const checks: Array<{
    code: string;
    name: string;
    passed: boolean;
    detail?: string;
    message?: string;
  }> =
    report?.checks && report.checks.length > 0
      ? report.checks
      : DEFAULT_INVARIANTS_I18N[locale].map((item) => ({
          code: item.code,
          name: item.name,
          passed: true,
          detail: t('En attente de génération live', 'Awaiting live generation'),
        }));

  const passedCount = report
    ? (report.total_passed ?? checks.filter((c) => c.passed).length)
    : 0;
  const totalCount = report ? (report.total_checks ?? checks.length) : checks.length;
  const allPassed = report ? report.passed && passedCount === totalCount : false;

  const activeDraft =
    draftState && featureId && draftState.featureId === featureId ? draftState : null;

  async function handleExportDraft(target: 'jira' | 'linear') {
    if (!featureId || exportingTarget) return;
    setExportingTarget(target);
    setExportError(null);
    setCopiedDraft(false);
    try {
      const response = await pulsepoApi.exportConnectorDraft({
        target,
        feature_id: featureId,
        confirm_human: true,
      });
      if (response.error) {
        setExportError(response.error);
        return;
      }
      setDraftState({ featureId, target, response });
      const storyId = response.payload?.pulsepo_metadata?.story_id ?? featureId;
      const count = response.payload?.pulsepo_metadata?.qa_test_case_count ?? qaTestCount;
      onDraftExported?.(target, storyId, count);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Échec de génération du Draft.');
    } finally {
      setExportingTarget(null);
    }
  }

  function handleCopyDraftJson() {
    if (!activeDraft) return;
    const raw = JSON.stringify(activeDraft.response.payload ?? activeDraft.response, null, 2);
    void navigator.clipboard.writeText(raw).then(() => {
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    });
  }

  const draftStoryId =
    activeDraft?.response.payload?.pulsepo_metadata?.story_id ?? featureId ?? 'US';
  const draftQaCount =
    activeDraft?.response.payload?.pulsepo_metadata?.qa_test_case_count ?? qaTestCount;
  const qaRangeLabel =
    draftQaCount > 0 ? `TC-01..TC-0${Math.min(draftQaCount, 9)}` : 'TC-01..TC-04';

  return (
    <aside className="po-card sticky top-[72px] flex max-h-[calc(100vh-92px)] flex-col overflow-hidden">
      {/* Scrollable Invariant Matrix & Pipeline Trace */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4 scrollbar-thin">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
                {t('Firewall Invariants', 'Invariant Firewall')}
              </h3>
            </div>
            {report ? (
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                  allPassed
                    ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                    : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                }`}
              >
                {passedCount}/{totalCount} {allPassed ? 'PASS' : 'CHECK'}
              </span>
            ) : (
              <span className="rounded-full border border-[#E8E1DA] bg-[#FFFCF9] px-2 py-0.5 font-mono text-[10px] text-[#737373]">
                PO-I01..I10
              </span>
            )}
          </div>

          <p className="mt-1 text-[11px] text-[#737373]">
            {t(
              'Layer A · Déterministe 0$ vérifié à chaque itération (régression monotone)',
              'Layer A · Deterministic $0 verified on every pass (monotonic guard)',
            )}
          </p>

          <ul className="mt-3 space-y-1.5">
            {checks.map((check) => (
              <li
                key={check.code}
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                  !report
                    ? 'border-[#E8E1DA] bg-[#FFFCF9]/60 text-[#615C6B]'
                    : check.passed
                      ? 'border-[#A7F3D0]/70 bg-[#ECFDF5]/60 text-[#1A1A1A]'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                }`}
              >
                {!report ? (
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#D8CEC5]" />
                ) : check.passed ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#059669]" />
                ) : (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold">{check.code}</span>
                    <span className="truncate text-[11px] font-medium">{check.name}</span>
                  </div>
                  {(check.detail || check.message) && report && (
                    <p className="mt-0.5 text-[10px] leading-snug text-[#615C6B]">
                      {check.detail ?? check.message}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-[#E8E1DA] pt-3.5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
            {t('Trace d’exécution Pipeline', 'Pipeline Execution Trace')}
          </h3>
          {!trace ? (
            <p className="mt-2 text-xs text-[#737373]">
              {t(
                'Générez ou régénérez une User Story pour inspecter la trace (tier, modèle, latence, coût et itérations de réflexion).',
                'Generate or regenerate a User Story to inspect the trace (tier, model, latency, cost, and reflection iterations).',
              )}
            </p>
          ) : (
            <dl className="mt-2.5 space-y-2 text-xs">
              <TraceRow
                label="Routing Tier"
                value={<RoutingTierPill tier={getTraceTier(trace) ?? 'tier2_llm_recursive'} />}
              />
              {trace.provider_used && (
                <TraceRow
                  label="Provider"
                  value={<span className="font-mono text-[11px]">{trace.provider_used}</span>}
                />
              )}
              <TraceRow
                label={t('Modèle', 'Model')}
                value={
                  <span className="font-mono text-[11px]">
                    {getTraceModel(trace) ?? t('Déterministe (Offline)', 'Deterministic (Offline)')}
                  </span>
                }
              />
              <TraceRow
                label={t('Latence', 'Latency')}
                value={
                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                    {formatLatency(trace.latency_ms)}
                  </span>
                }
              />
              <TraceRow
                label={t('Coût estimé', 'Estimated cost')}
                value={
                  <span className="font-mono text-[11px] font-semibold text-[#059669] tabular-nums">
                    {formatUsd(getTraceCost(trace))}
                  </span>
                }
              />
              <TraceRow
                label={t('Itérations réflexion', 'Reflection passes')}
                value={
                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                    {getTraceIterations(trace)} / 2 max
                  </span>
                }
              />
            </dl>
          )}
        </div>
      </div>

      {/* Sticky PO-I09 Draft-Only Confirmation Footer */}
      <div className="shrink-0 space-y-2.5 border-t border-[#E8E1DA] bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(24,24,27,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#615C6B]">
            <Lock className="h-3 w-3 text-[#C50041]" />
            {t('Zéro écriture silencieuse · PO-I09', 'Zero silent write · PO-I09')}
          </span>
          <span className="rounded-full border border-[#E8E1DA] bg-[#F7F3EF] px-2 py-0.5 font-mono text-[9px] font-semibold text-[#615C6B]">
            Draft-Only
          </span>
        </div>

        {activeDraft && (
          <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-[11px] text-[#047857]">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                {t(
                  `Draft ${activeDraft.target === 'jira' ? 'Jira' : 'Linear'} prêt`,
                  `${activeDraft.target === 'jira' ? 'Jira' : 'Linear'} Draft ready`,
                )}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyDraftJson}
                  className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-white px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[#047857] hover:bg-[#F0FDF4]"
                >
                  {copiedDraft ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                  {copiedDraft ? t('Copié', 'Copied') : 'JSON'}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftState(null)}
                  aria-label={t('Fermer l’aperçu Draft', 'Close Draft preview')}
                  className="rounded p-0.5 text-[#047857]/70 hover:text-[#047857]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
            <p className="mt-1 font-mono text-[10px] text-[#065F46]">
              {draftStoryId} · {qaRangeLabel} ({draftQaCount} {t('cas QA', 'QA cases')}) · {activeDraft.response.mode}
            </p>
            <p className="mt-0.5 text-[10px] text-[#047857]/90">
              {t('confirm_human: true · Aucune écriture distante silencieuse.', 'confirm_human: true · Zero silent remote write.')}
            </p>
          </div>
        )}

        {exportError && (
          <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-2 text-[11px] text-[#B91C1C]">
            {exportError}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!featureId || exportingTarget !== null}
            onClick={() => void handleExportDraft('jira')}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-[#C50041] px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            {exportingTarget === 'jira' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-[#60A5FA]" />
            )}
            <span>Draft Jira</span>
          </button>

          <button
            type="button"
            disabled={!featureId || exportingTarget !== null}
            onClick={() => void handleExportDraft('linear')}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-[#C50041]/30 bg-[#FAE9F0] px-3 text-xs font-semibold text-[#C50041] transition hover:bg-[#C50041]/15 disabled:opacity-50"
          >
            {exportingTarget === 'linear' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
            )}
            <span>Draft Linear</span>
          </button>
        </div>
      </div>
    </aside>
  );
}

function TraceRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 border-b border-[#E8E1DA]/70 pb-1.5 last:border-none last:pb-0">
      <dt className="text-[11px] text-[#737373]">{label}</dt>
      <dd className="text-right text-[#1A1A1A]">{value}</dd>
    </div>
  );
}
