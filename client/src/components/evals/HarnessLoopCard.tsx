import { useCallback, useEffect, useState } from 'react';
import { Activity, CheckCircle2, Edit3, RefreshCw, ThumbsUp } from 'lucide-react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import type { HarnessSummary } from '../../types/api';
import { formatDateTime, formatPercent } from '../../utils/format';

export function HarnessLoopCard() {
  const { locale, t } = useI18n();
  const [summary, setSummary] = useState<HarnessSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await pulsepoApi.getHarnessSummary(signal);
      setError(null);
      setSummary(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(err instanceof Error ? err.message : 'Endpoint /api/harness/summary indisponible.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    pulsepoApi
      .getHarnessSummary(controller.signal)
      .then((data) => {
        setError(null);
        setSummary(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Endpoint /api/harness/summary indisponible.');
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  function handleRefresh() {
    setLoading(true);
    setError(null);
    void loadSummary();
  }

  const total = summary?.total_events ?? 0;
  const quorum = summary?.outer_loop_quorum ?? 5;
  const quorumPct = Math.min(100, Math.round((total / Math.max(1, quorum)) * 100));
  const agreementPct = summary ? formatPercent(summary.agreement_rate, 0) : '—';

  return (
    <section className="po-card space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Activity className="h-4 w-4 text-[#3730A3]" />
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#18181B]">
              {t('Boucle HITL Harness (Outer Loop)', 'HITL Harness Loop (Outer Loop)')}
            </h3>
            {summary && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  summary.quorum_ready
                    ? 'bg-[#059669]/12 text-[#059669]'
                    : 'bg-[#3730A3]/10 text-[#3730A3]'
                }`}
              >
                {summary.quorum_ready && <CheckCircle2 className="h-3 w-3" />}
                {summary.quorum_ready
                  ? t('Quorum atteint · Prêt pour recalibration', 'Quorum reached · Ready to recalibrate')
                  : `Quorum ${total} / ${quorum}`}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#71717A]">
            {t(
              'Signaux Product Owner anonymisés (Thumbs & PO-Edit Diffs) alimentant l’amélioration continue System-1/System-2',
              'PII-redacted Product Owner signals (Thumbs & PO-Edit Diffs) driving continuous System-1/System-2 improvement',
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F8F7F4] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('Actualiser', 'Refresh')}
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-[#E5E2DC] bg-[#F8F7F4] px-3 py-2 text-xs text-[#52525B]">
          {error}
        </p>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#52525B]">
                {t('Progression Quorum Outer Loop', 'Outer Loop Quorum Progress')}
              </span>
              <span className="font-mono font-semibold text-[#18181B] tabular-nums">
                {total} / {quorum} {t('signaux', 'signals')} ({quorumPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={t('Progression Quorum Outer Loop', 'Outer Loop Quorum Progress')}
              aria-valuenow={Math.min(total, quorum)}
              aria-valuemin={0}
              aria-valuemax={quorum}
              className="h-2 w-full overflow-hidden rounded-full bg-[#E5E2DC]"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  summary?.quorum_ready ? 'bg-[#059669]' : 'bg-[#3730A3]'
                }`}
                style={{ width: `${quorumPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3">
              <span className="text-[10px] font-medium uppercase text-[#71717A]">
                {t('Accord PO', 'PO Agreement')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#059669] tabular-nums">
                {agreementPct}
              </p>
            </div>
            <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase text-[#71717A]">
                <Edit3 className="h-3 w-3 text-[#3730A3]" />
                PO-Edit Diffs
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#3730A3] tabular-nums">
                {summary?.po_edits_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase text-[#71717A]">
                <ThumbsUp className="h-3 w-3 text-[#059669]" />
                {t('Utile / Corriger', 'Helpful / Correct')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#18181B] tabular-nums">
                {summary?.thumbs_up ?? 0} / {summary?.thumbs_down ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3">
              <span className="text-[10px] font-medium uppercase text-[#71717A]">
                {t('Total signaux', 'Total signals')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#9A5B32] tabular-nums">
                {total}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#52525B]">
              {t('Signaux anonymisés récents', 'Recent redacted signals')}
            </h4>
            {!summary || summary.recent_events.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E5E2DC] bg-[#F8F7F4]/60 px-3 py-2.5 text-xs text-[#71717A]">
                {t(
                  'Aucun signal HITL enregistré pour le moment. Utilisez 👍 / 👎 ou « Modifier » sur une User Story ou une réponse Copilote.',
                  'No HITL signals recorded yet. Use 👍 / 👎 or "Edit" on any User Story or Copilot answer.',
                )}
              </p>
            ) : (
              <ul className="divide-y divide-[#E5E2DC]/80 rounded-xl border border-[#E5E2DC] bg-white">
                {summary.recent_events.slice(0, 6).map((evt) => (
                  <li
                    key={evt.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          evt.signal_type === 'PO_EDIT_VERIFIED'
                            ? 'bg-[#3730A3]/10 text-[#3730A3]'
                            : evt.rating === 'up'
                              ? 'bg-[#059669]/10 text-[#059669]'
                              : 'bg-[#9A5B32]/12 text-[#9A5B32]'
                        }`}
                      >
                        {evt.signal_type}
                      </span>
                      <span className="font-mono text-[11px] text-[#18181B]">
                        {evt.target_type}:{evt.target_id}
                      </span>
                      {evt.reason_tag && (
                        <span className="rounded border border-[#E5E2DC] bg-[#F8F7F4] px-1.5 py-0.5 text-[10px] text-[#52525B]">
                          {evt.reason_tag}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#71717A]">
                      {formatDateTime(evt.created_at, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
