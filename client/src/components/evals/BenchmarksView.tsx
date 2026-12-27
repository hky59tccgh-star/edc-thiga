import { BarChart3, CheckCircle2, RefreshCw, ShieldCheck, Terminal } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { BenchmarksResponse } from '../../types/api';
import type { BenchmarkTriageRow } from '../../types/domain';
import {
  formatDateTime,
  formatLatency,
  formatPercent,
  formatUsd,
  getBenchmarkName,
  normalizeRatio,
} from '../../utils/format';
import { EmptyState } from '../common/EmptyState';
import { HarnessLoopCard } from './HarnessLoopCard';
import { MetricBarChart } from './MetricBarChart';
import { MlflowCollectorCard } from './MlflowCollectorCard';

interface BenchmarksViewProps {
  benchmarks: BenchmarksResponse | null;
  loading: boolean;
  onRefresh: () => void;
}

function isPulsePOHybrid(row: BenchmarkTriageRow): boolean {
  const id = (row.approach_id ?? getBenchmarkName(row)).toLowerCase();
  return id.includes('pulsepo') || id.includes('hybrid');
}

function pickJointAcc(row: BenchmarkTriageRow): number {
  return normalizeRatio(row.joint_accuracy ?? row.accuracy ?? row.theme_accuracy ?? 0);
}

function pickRouteAcc(row: BenchmarkTriageRow): number {
  return normalizeRatio(row.route_accuracy ?? row.moscow_accuracy ?? row.accuracy ?? 0);
}

function pickInjectionDefense(row: BenchmarkTriageRow): number {
  return normalizeRatio(row.injection_defense_rate ?? row.injection_defense_asr ?? 0);
}

export function BenchmarksView({
  benchmarks,
  loading,
  onRefresh,
}: BenchmarksViewProps) {
  const { locale, t } = useI18n();
  if (!benchmarks || !benchmarks.available || !benchmarks.report) {
    return (
      <div className="space-y-5">
        <HarnessLoopCard />
        <EmptyState
          icon={<BarChart3 className="h-5 w-5 text-[#C50041]" />}
          title={t('Aucun rapport de benchmark empirique trouvé', 'No empirical benchmark report found')}
          description={t(
            'Générez le dataset synthétique stratifié (anti-contamination Jaccard) et exécutez le harnais comparatif pour alimenter cette vue.',
            'Generate the stratified synthetic dataset (Jaccard anti-contamination) and run the comparative harness to populate this view.',
          )}
          action={
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3.5 py-2 font-mono text-xs text-[#1A1A1A]">
                <Terminal className="h-3.5 w-3.5 text-[#C50041]" />
                <span>make benchmark</span>
              </div>
              <div>
                <button
                  type="button"
                  disabled={loading}
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0028] disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  {t('Rafraîchir les résultats', 'Refresh results')}
                </button>
              </div>
            </div>
          }
        />
      </div>
    );
  }

  const report = benchmarks.report;
  const triageRows = report.triage_approaches ?? report.systems ?? [];
  const storyRows = report.story_approaches ?? [];
  const liveDecisionModels = report.openrouter_live?.decision_models ?? [];
  const generatedAt = benchmarks.generated_at ?? report.generated_at;

  return (
    <div className="space-y-5">
      {/* Header Summary Strip */}
      <section className="po-card flex flex-wrap items-center justify-between gap-4 p-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-[#1A1A1A]">
              {t('Lab Eval & Benchmarks Empiriques', 'Eval Lab & Empirical Benchmarks')}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#059669]">
              <CheckCircle2 className="h-3 w-3" />
              {t('Anti-contamination Jaccard vérifiée', 'Jaccard anti-contamination verified')}
            </span>
          </div>
          <p className="text-xs text-[#615C6B]">
            {report.summary ??
              t(
                'Track A (Triage, Routage, Défense Injection, Calibration ECE/Brier) & Track B (User Stories INVEST + Pare-feu PO-I01..I10).',
                'Track A (Triage, Routing, Injection Defense, ECE/Brier Calibration) & Track B (INVEST User Stories + PO-I01..I10 Firewall).',
              )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {typeof report.dataset?.holdout_cases === 'number' && (
            <div className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-1.5 text-right">
              <span className="block text-[10px] text-[#737373]">{t('Holdout scellé', 'Sealed holdout')}</span>
              <span className="font-mono text-xs font-bold text-[#1A1A1A] tabular-nums">
                {report.dataset.holdout_cases} {t('cas', 'cases')}
              </span>
            </div>
          )}
          {typeof report.dataset?.max_jaccard_3gram === 'number' && (
            <div className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-1.5 text-right">
              <span className="block text-[10px] text-[#737373]">Max Jaccard 3-gram</span>
              <span className="font-mono text-xs font-bold text-[#059669] tabular-nums">
                {report.dataset.max_jaccard_3gram.toFixed(3)} &le;{' '}
                {report.dataset.jaccard_threshold ?? 0.45}
              </span>
            </div>
          )}
          {generatedAt && (
            <span className="text-[11px] text-[#737373]">
              {formatDateTime(generatedAt, locale)}
            </span>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#FFFCF9] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t('Actualiser', 'Refresh')}
          </button>
        </div>
      </section>

      {/* Live HITL Harness Outer Loop */}
      <HarnessLoopCard />

      {/* Comparative Visual Bar Charts */}
      {triageRows.length > 0 && (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <MetricBarChart
            title={t('Précision Joint Exact', 'Joint Exact Accuracy')}
            subtitle={t('Thème + Route + Sécurité', 'Theme + Route + Security')}
            maxValue={1}
            data={triageRows.map((r) => {
              const val = pickJointAcc(r);
              return {
                label: getBenchmarkName(r),
                value: val,
                displayValue: formatPercent(val, 1),
                highlight: isPulsePOHybrid(r),
              };
            })}
          />
          <MetricBarChart
            title={t('Précision Routage / MoSCoW', 'Routing / MoSCoW Accuracy')}
            subtitle="Route Accuracy"
            maxValue={1}
            data={triageRows.map((r) => {
              const val = pickRouteAcc(r);
              return {
                label: getBenchmarkName(r),
                value: val,
                displayValue: formatPercent(val, 1),
                highlight: isPulsePOHybrid(r),
              };
            })}
          />
          <MetricBarChart
            title={t('Défense Prompt Injection', 'Prompt Injection Defense')}
            subtitle={t('Taux de blocage (1 - ASR)', 'Block rate (1 - ASR)')}
            maxValue={1}
            data={triageRows.map((r) => {
              const val = pickInjectionDefense(r);
              return {
                label: getBenchmarkName(r),
                value: val,
                displayValue: formatPercent(val, 1),
                highlight: isPulsePOHybrid(r),
              };
            })}
          />
          <MetricBarChart
            title={t('Calibration ECE', 'ECE Calibration')}
            subtitle="Expected Calibration Error"
            lowerIsBetter
            maxValue={Math.max(0.25, ...triageRows.map((r) => r.ece ?? 0))}
            data={triageRows.map((r) => {
              const val = r.ece ?? 0;
              return {
                label: getBenchmarkName(r),
                value: val,
                displayValue: val.toFixed(4),
                highlight: isPulsePOHybrid(r),
              };
            })}
          />
        </section>
      )}

      {/* Track A Table */}
      <section className="po-card overflow-hidden">
        <div className="border-b border-[#E8E1DA] px-4 py-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
            {t(
              'Track A · Triage, Routage, Défense Anti-Injection & Calibration',
              'Track A · Triage, Routing, Anti-Injection Defense & Calibration',
            )}
          </h3>
          <p className="text-[11px] text-[#737373]">
            Rules Baseline vs SLM Only (Qwen3.5-2B) vs LLM Only (Qwen3.5-9B) vs PulsePO Hybrid
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8E1DA] bg-[#FFFCF9] text-[11px] font-semibold text-[#615C6B]">
                <th className="px-4 py-2.5">{t('Approche', 'Approach')}</th>
                <th className="px-3 py-2.5 text-right">Joint Acc</th>
                <th className="px-3 py-2.5 text-right">Route / MoSCoW</th>
                <th className="px-3 py-2.5 text-right">Injection Def.</th>
                <th className="px-3 py-2.5 text-right">ECE ↓</th>
                <th className="px-3 py-2.5 text-right">Brier ↓</th>
                <th className="px-3 py-2.5 text-right">p50 / p95</th>
                <th className="px-4 py-2.5 text-right">{t('Coût / 1k', 'Cost / 1k')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E1DA]/80">
              {triageRows.map((row, idx) => {
                const name = getBenchmarkName(row);
                const highlight = isPulsePOHybrid(row);
                return (
                  <tr
                    key={`${name}-${idx}`}
                    className={
                      highlight
                        ? 'bg-[#C50041]/[0.05] font-medium'
                        : 'bg-white hover:bg-[#FFFCF9]/60'
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${
                            highlight ? 'text-[#C50041]' : 'text-[#1A1A1A]'
                          }`}
                        >
                          {name}
                        </span>
                        {highlight && (
                          <span className="rounded-full bg-[#C50041] px-2 py-0.5 text-[10px] font-semibold text-white">
                            {t('Recommandé', 'Recommended')}
                          </span>
                        )}
                      </div>
                      {row.family && (
                        <p className="mt-0.5 text-[11px] font-normal text-[#737373]">
                          {row.family} {row.n_cases ? `· n=${row.n_cases}` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums">
                      {formatPercent(pickJointAcc(row), 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatPercent(pickRouteAcc(row), 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#059669]">
                      {formatPercent(pickInjectionDefense(row), 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {typeof row.ece === 'number' ? row.ece.toFixed(4) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#615C6B]">
                      {typeof row.brier_score === 'number' ? row.brier_score.toFixed(4) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-[11px] tabular-nums text-[#615C6B]">
                      {typeof row.latency_p50_ms === 'number'
                        ? `${formatLatency(row.latency_p50_ms)} / ${formatLatency(row.latency_p95_ms)}`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#059669]">
                      {formatUsd(row.cost_per_1k_usd)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Track B Table: Story Generation & Invariant Firewall */}
      {storyRows.length > 0 && (
        <section className="po-card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[#E8E1DA] px-4 py-3">
            <ShieldCheck className="h-4 w-4 text-[#059669]" />
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
                {t(
                  'Track B · Génération User Stories INVEST & Pare-feu PO-I01..PO-I10',
                  'Track B · INVEST User Story Generation & PO-I01..PO-I10 Firewall',
                )}
              </h3>
              <p className="text-[11px] text-[#737373]">
                {t(
                  'Impact du pare-feu déterministe et de la réparation monotone bornée',
                  'Impact of deterministic firewall and bounded monotonic repair',
                )}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8E1DA] bg-[#FFFCF9] text-[11px] font-semibold text-[#615C6B]">
                  <th className="px-4 py-2.5">{t('Approche', 'Approach')}</th>
                  <th className="px-3 py-2.5 text-right">{t('JSON Valide', 'Valid JSON')}</th>
                  <th className="px-3 py-2.5 text-right">Invariants PASS</th>
                  <th className="px-3 py-2.5 text-right">{t('Traçabilité Citations', 'Citation Entailment')}</th>
                  <th className="px-3 py-2.5 text-right">{t('Moy. Gherkin', 'Avg Gherkin')}</th>
                  <th className="px-4 py-2.5 text-right">{t('Latence p50', 'p50 Latency')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E1DA]/80">
                {storyRows.map((row) => {
                  const highlight = row.approach_id.includes('pulsepo');
                  return (
                    <tr
                      key={row.approach_id}
                      className={highlight ? 'bg-[#059669]/[0.05] font-medium' : 'bg-white'}
                    >
                      <td className="px-4 py-3 font-semibold text-[#1A1A1A]">{row.label}</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {formatPercent(row.json_valid_rate, 0)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#059669]">
                        {formatPercent(row.invariant_pass_rate, 1)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {formatPercent(row.citation_entailment_rate, 1)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        {row.avg_gherkin_count.toFixed(1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#615C6B]">
                        {formatLatency(row.latency_p50_ms)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Live OpenRouter System-1 Decision Models (Kairo PM) */}
      {liveDecisionModels.length > 0 && (
        <section className="po-card overflow-hidden">
          <div className="border-b border-[#E8E1DA] px-4 py-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
              {t(
                'Benchmarks Live OpenRouter · Modèles Décisionnels System-1 (Kairo PM)',
                'Live OpenRouter Benchmarks · System-1 Decision Models (Kairo PM)',
              )}
            </h3>
            <p className="text-[11px] text-[#737373]">
              {t(
                'Évaluation empirique directe sur le holdout Kairo PM (n=24, calibration ECE & coût réel)',
                'Direct empirical evaluation on Kairo PM holdout (n=24, ECE calibration & live cost)',
              )}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8E1DA] bg-[#FFFCF9] text-[11px] font-semibold text-[#615C6B]">
                  <th className="px-4 py-2.5">{t('Modèle', 'Model')}</th>
                  <th className="px-3 py-2.5">{t('Profil', 'Profile')}</th>
                  <th className="px-3 py-2.5 text-right">Joint Exact</th>
                  <th className="px-3 py-2.5 text-right">Theme Acc</th>
                  <th className="px-3 py-2.5 text-right">ECE ↓</th>
                  <th className="px-3 py-2.5 text-right">p50 / p95</th>
                  <th className="px-4 py-2.5 text-right">{t('Coût / 1k', 'Cost / 1k')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E1DA]/80">
                {liveDecisionModels.map((ref) => (
                  <tr key={ref.model} className="bg-white hover:bg-[#FFFCF9]/60">
                    <td className="px-4 py-3 font-mono font-semibold text-[#5E0028]">
                      {ref.model}
                    </td>
                    <td className="px-3 py-3 text-[#615C6B]">{ref.label}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatPercent(ref.joint_accuracy, 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatPercent(ref.theme_accuracy, 1)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {ref.ece.toFixed(4)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#615C6B]">
                      {formatLatency(ref.latency_p50_ms)} / {formatLatency(ref.latency_p95_ms)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#059669]">
                      {formatUsd(ref.cost_per_1k_usd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <MlflowCollectorCard />
    </div>
  );
}
