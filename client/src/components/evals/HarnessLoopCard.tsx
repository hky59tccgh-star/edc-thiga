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
            <Activity className="h-4 w-4 text-[#C50041]" />
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#1A1A1A]">
              {t('Boucle HITL Harness (Outer Loop)', 'HITL Harness Loop (Outer Loop)')}
            </h3>
            {summary && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  summary.quorum_ready
                    ? 'bg-[#059669]/12 text-[#059669]'
                    : 'bg-[#C50041]/10 text-[#C50041]'
                }`}
              >
                {summary.quorum_ready && <CheckCircle2 className="h-3 w-3" />}
                {summary.quorum_ready
                  ? t('Quorum atteint · Prêt pour recalibration', 'Quorum reached · Ready to recalibrate')
                  : `Quorum ${total} / ${quorum}`}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#737373]">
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
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#FFFCF9] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {t('Actualiser', 'Refresh')}
        </button>
      </div>

      {error ? (
        <p className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-3 py-2 text-xs text-[#615C6B]">
          {error}
        </p>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#615C6B]">
                {t('Progression Quorum Outer Loop', 'Outer Loop Quorum Progress')}
              </span>
              <span className="font-mono font-semibold text-[#1A1A1A] tabular-nums">
                {total} / {quorum} {t('signaux', 'signals')} ({quorumPct}%)
              </span>
            </div>
            <div
              role="progressbar"
              aria-label={t('Progression Quorum Outer Loop', 'Outer Loop Quorum Progress')}
              aria-valuenow={Math.min(total, quorum)}
              aria-valuemin={0}
              aria-valuemax={quorum}
              className="h-2 w-full overflow-hidden rounded-full bg-[#E8E1DA]"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  summary?.quorum_ready ? 'bg-[#059669]' : 'bg-[#C50041]'
                }`}
                style={{ width: `${quorumPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3">
              <span className="text-[10px] font-medium uppercase text-[#737373]">
                {t('Accord PO', 'PO Agreement')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#059669] tabular-nums">
                {agreementPct}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase text-[#737373]">
                <Edit3 className="h-3 w-3 text-[#C50041]" />
                PO-Edit Diffs
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#C50041] tabular-nums">
                {summary?.po_edits_count ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase text-[#737373]">
                <ThumbsUp className="h-3 w-3 text-[#059669]" />
                {t('Utile / Corriger', 'Helpful / Correct')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#1A1A1A] tabular-nums">
                {summary?.thumbs_up ?? 0} / {summary?.thumbs_down ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3">
              <span className="text-[10px] font-medium uppercase text-[#737373]">
                {t('Total signaux', 'Total signals')}
              </span>
              <p className="mt-1 font-mono text-base font-bold text-[#5E0028] tabular-nums">
                {total}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
              {t('Signaux anonymisés récents', 'Recent redacted signals')}
            </h4>
            {!summary || summary.recent_events.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E8E1DA] bg-[#FFFCF9]/60 px-3 py-2.5 text-xs text-[#737373]">
                {t(
                  'Aucun signal HITL enregistré pour le moment. Utilisez 👍 / 👎 ou « Modifier » sur une User Story ou une réponse Copilote.',
                  'No HITL signals recorded yet. Use 👍 / 👎 or "Edit" on any User Story or Copilot answer.',
                )}
              </p>
            ) : (
              <ul className="divide-y divide-[#E8E1DA]/80 rounded-xl border border-[#E8E1DA] bg-white">
                {summary.recent_events.slice(0, 6).map((evt) => (
                  <li
                    key={evt.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          evt.signal_type === 'PO_EDIT_VERIFIED'
                            ? 'bg-[#C50041]/10 text-[#C50041]'
                            : evt.rating === 'up'
                              ? 'bg-[#059669]/10 text-[#059669]'
                              : 'bg-[#5E0028]/12 text-[#5E0028]'
                        }`}
                      >
                        {evt.signal_type}
                      </span>
                      <span className="font-mono text-[11px] text-[#1A1A1A]">
                        {evt.target_type}:{evt.target_id}
                      </span>
                      {evt.reason_tag && (
                        <span className="rounded border border-[#E8E1DA] bg-[#FFFCF9] px-1.5 py-0.5 text-[10px] text-[#615C6B]">
                          {evt.reason_tag}
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-[#737373]">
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
