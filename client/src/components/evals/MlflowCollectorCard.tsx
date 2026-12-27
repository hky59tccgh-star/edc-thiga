import { Activity, Database, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';

interface MlflowStatus {
  configured: boolean;
  backend_mode: string;
  tracking_uri: string;
  experiment_name: string;
  total_interactions: number;
  total_eval_runs: number;
  finetune_dpo_pairs: number;
  last_logged_at: string | null;
}

export function MlflowCollectorCard() {
  const { t } = useI18n();
  const [status, setStatus] = useState<MlflowStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    pulsepoApi
      .getMlflowStatus<MlflowStatus>(controller.signal)
      .then((data) => setStatus(data))
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function handleSyncBenchmarks() {
    setSyncing(true);
    setSyncMsg(null);
    try {
      const data = await pulsepoApi.syncMlflowBenchmarks<{
        synced_runs: number;
        status: MlflowStatus;
      }>();
      setStatus(data.status);
      setSyncMsg(
        t(
          `${data.synced_runs} runs d'évaluation enregistrés dans MLflow.`,
          `${data.synced_runs} evaluation runs logged to MLflow.`,
        ),
      );
    } finally {
      setSyncing(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#E8E1DA] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-[#C50041]" />
            <h3 className="text-sm font-semibold text-[#1A1A1A]">
              {t(
                'Collecte MLflow & Fine-Tuning Modèles Propres Thiga',
                'MLflow Collector & Custom Thiga Model Fine-Tuning',
              )}
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                status?.configured
                  ? 'bg-[#059669]/10 text-[#059669]'
                  : 'bg-[#C50041]/10 text-[#C50041]'
              }`}
            >
              {status?.configured
                ? t('MLflow Connecté', 'MLflow Connected')
                : t('Buffer Local JSONL → MLflow', 'Local JSONL Buffer → MLflow')}
            </span>
          </div>
          <p className="text-xs text-[#615C6B]">
            {t(
              'Capture automatique des interactions live, évaluations et paires DPO (chosen / rejected) anonymisées (PO-I06) pour entraîner des modèles LoRA open-weights propres à Thiga (Qwen3.5 / Gemma 4).',
              'Automatic capture of live interactions, evaluations, and PII-redacted DPO pairs (chosen / rejected, PO-I06) to train custom Thiga open-weight LoRA models (Qwen3.5 / Gemma 4).',
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncBenchmarks()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#C50041]/25 bg-[#C50041]/8 px-3 py-1.5 text-xs font-semibold text-[#C50041] hover:bg-[#C50041]/15 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
            {t('Sync Benchmarks → MLflow', 'Sync Benchmarks → MLflow')}
          </button>
          <a
            href="/api/mlflow/export-finetune"
            download="thiga_finetune_dpo.jsonl"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-medium text-[#1A1A1A] hover:bg-[#FFFCF9]"
          >
            <Download className="h-3.5 w-3.5 text-[#059669]" />
            {t('Exporter DPO (.jsonl)', 'Export DPO (.jsonl)')}
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/70 p-3">
          <div className="text-[11px] font-medium text-[#615C6B]">
            {t('Interactions live tracées', 'Tracked live interactions')}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#1A1A1A] tabular-nums">
            {status?.total_interactions ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#737373]">
            {status?.experiment_name ?? '/Shared/pulsepo-thiga-agents'}
          </div>
        </div>

        <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/70 p-3">
          <div className="text-[11px] font-medium text-[#615C6B]">
            {t('Runs d’évaluation MLflow', 'MLflow evaluation runs')}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#C50041] tabular-nums">
            {status?.total_eval_runs ?? 0}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#737373]">
            {t('ECE · Joint Acc · ASR · Coût $/1k', 'ECE · Joint Acc · ASR · Cost $/1k')}
          </div>
        </div>

        <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/70 p-3">
          <div className="text-[11px] font-medium text-[#615C6B]">
            {t('Paires DPO Fine-Tuning Thiga', 'Thiga Fine-Tuning DPO Pairs')}
          </div>
          <div className="mt-1 font-mono text-xl font-bold text-[#059669] tabular-nums">
            {status?.finetune_dpo_pairs ?? 0}
          </div>
          <div className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#059669]">
            <ShieldCheck className="h-3 w-3" />
            {t('PII filtrées PO-I06 · Prêt LoRA', 'PII redacted PO-I06 · LoRA ready')}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#737373]">
        <span className="inline-flex items-center gap-1.5 font-mono">
          <Database className="h-3.5 w-3.5" />
          Tracking URI: {status?.tracking_uri ?? 'local://data/mlflow_traces'}
        </span>
        {syncMsg && <span className="font-medium text-[#059669]">{syncMsg}</span>}
      </div>
    </section>
  );
}
