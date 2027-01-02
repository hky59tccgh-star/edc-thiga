import { AlertTriangle, ArrowDownLeft, ArrowUpRight, CheckCircle2, Download, Plug, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { pulsepoApi } from '../../api/pulsepo';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem } from '../../types/domain';

interface ConnectorsPanelProps {
  features?: FeatureItem[];
  onMutatedWorkspace: () => void;
}

interface ConnectorInfo {
  id: string;
  name: string;
  direction: 'inbound' | 'outbound' | 'bidirectional';
  category: string;
  configured: boolean;
  mode: string;
}

export function ConnectorsPanel({ features, onMutatedWorkspace }: ConnectorsPanelProps) {
  const { t } = useI18n();
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([]);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const primaryFeature = features?.[0] ?? null;
  const targetFeatureId = features ? (primaryFeature?.id ?? null) : 'FEAT-01';
  const draftDisabled = busyAction !== null || targetFeatureId === null;

  useEffect(() => {
    const controller = new AbortController();
    pulsepoApi
      .getConnectors<{ connectors?: ConnectorInfo[] }>(controller.signal)
      .then((data) => {
        if (data?.connectors) setConnectors(data.connectors);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  async function runQuickAction(id: string, endpoint: string, body: Record<string, unknown>, okMessage: string, mutates = false) {
    setBusyAction(id);
    setActionFeedback(null);
    try {
      await pulsepoApi.callConnectorEndpoint<unknown>(endpoint, body);
      setActionFeedback({ text: okMessage });
      if (mutates) onMutatedWorkspace();
    } catch (err) {
      setActionFeedback({
        text: err instanceof Error ? err.message : t('Action impossible pour le moment.', 'Action failed.'),
        isError: true,
      });
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="po-card space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Plug className="h-4 w-4 text-[#C50041]" />
              <h2 className="text-base font-semibold text-[#1B0442]">
                {t('Outils connectés à votre espace produit', 'Tools connected to your product workspace')}
              </h2>
            </div>
            <p className="text-xs text-[#615C6B]">
              {t(
                'Centralisez automatiquement vos retours clients et préparez vos tickets en brouillon dans vos outils de suivi.',
                'Automatically collect customer feedback and draft tickets in your delivery tools without double entry.',
              )}
            </p>
          </div>

          <a
            href={pulsepoApi.exportBacklogCsvUrl()}
            download="pulsepo-backlog.csv"
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1A1A1A] transition hover:border-[#C50041]/40 hover:text-[#C50041]"
          >
            <Download className="h-3.5 w-3.5 text-[#C50041]" />
            {t('Exporter le backlog (CSV)', 'Export backlog (CSV)')}
          </a>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {connectors.map((c) => {
            const directionLabel =
              c.direction === 'inbound'
                ? t('Collecte entrante', 'Inbound sync')
                : c.direction === 'bidirectional'
                  ? t('Entrant & digest', 'Inbound & digest')
                  : t('Export brouillon', 'Draft export');

            return (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-xl border border-[#E8E1DA] bg-[#FFFCF9] p-3.5 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-semibold text-[#1A1A1A]">{c.name}</span>
                    {c.direction === 'inbound' ? (
                      <ArrowDownLeft className="h-3.5 w-3.5 text-[#C50041]" />
                    ) : (
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#059669]" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#615C6B]">{c.category}</p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1.5 self-start rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-semibold text-[#047857]">
                  <CheckCircle2 className="h-3 w-3 text-[#059669]" />
                  {directionLabel}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="po-card space-y-3 p-5">
        <div>
          <h3 className="text-sm font-semibold text-[#1B0442]">
            {t('Actions rapides d’équipe', 'Quick team actions')}
          </h3>
          <p className="text-xs text-[#615C6B]">
            {t(
              'Partagez un résumé des priorités sur Slack ou préparez un brouillon de ticket prêt à relire.',
              'Share a priority digest on Slack or prepare a draft ticket ready for review.',
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void runQuickAction(
                'slack_digest',
                '/api/connectors/export',
                { target: 'slack_digest', confirm_human: true },
                t('Résumé Slack préparé pour #product-triage (mode brouillon).', 'Slack digest drafted for #product-triage.'),
              )
            }
            className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E1DA] bg-white p-3.5 text-left text-xs transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9] disabled:opacity-50"
          >
            <div>
              <p className="font-semibold text-[#1A1A1A]">{t('Préparer un digest Slack', 'Draft Slack digest')}</p>
              <p className="mt-0.5 text-[11px] text-[#615C6B]">
                {t('Top 3 priorités + revenu menacé', 'Top 3 priorities + revenue at risk')}
              </p>
            </div>
            <Send className="h-4 w-4 shrink-0 text-[#C50041]" />
          </button>

          <button
            type="button"
            disabled={draftDisabled}
            onClick={() => {
              if (!targetFeatureId) return;
              void runQuickAction(
                'jira_draft',
                '/api/connectors/export',
                { target: 'jira', feature_id: targetFeatureId, confirm_human: true },
                t(
                  `Brouillon Jira préparé pour ${primaryFeature?.title ?? targetFeatureId} avec ses critères QA.`,
                  `Jira draft prepared for ${primaryFeature?.title ?? targetFeatureId} with QA criteria.`,
                ),
              );
            }}
            className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E1DA] bg-white p-3.5 text-left text-xs transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9] disabled:opacity-50"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#1A1A1A]">{t('Préparer un brouillon Jira', 'Prepare Jira draft')}</p>
              <p className="mt-0.5 truncate text-[11px] text-[#615C6B]">
                {targetFeatureId
                  ? t(
                      `${primaryFeature?.title ?? targetFeatureId} · User Story + QA`,
                      `${primaryFeature?.title ?? targetFeatureId} · User Story + QA`,
                    )
                  : t('Importez un retour pour activer l’export', 'Import feedback to enable draft export')}
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#C50041]" />
          </button>

          <button
            type="button"
            disabled={draftDisabled}
            onClick={() => {
              if (!targetFeatureId) return;
              void runQuickAction(
                'linear_draft',
                '/api/connectors/export',
                { target: 'linear', feature_id: targetFeatureId, confirm_human: true },
                t(
                  `Brouillon Linear préparé pour ${primaryFeature?.title ?? targetFeatureId} avec estimation et sources clients.`,
                  `Linear draft prepared for ${primaryFeature?.title ?? targetFeatureId} with estimate and customer sources.`,
                ),
              );
            }}
            className="flex items-center justify-between gap-2 rounded-xl border border-[#E8E1DA] bg-white p-3.5 text-left text-xs transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9] disabled:opacity-50"
          >
            <div className="min-w-0">
              <p className="font-semibold text-[#1A1A1A]">{t('Préparer un brouillon Linear', 'Prepare Linear draft')}</p>
              <p className="mt-0.5 truncate text-[11px] text-[#615C6B]">
                {targetFeatureId
                  ? t(
                      `${primaryFeature?.title ?? targetFeatureId} · Ticket brouillon`,
                      `${primaryFeature?.title ?? targetFeatureId} · Draft issue`,
                    )
                  : t('Importez un retour pour activer l’export', 'Import feedback to enable draft export')}
              </p>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#C50041]" />
          </button>
        </div>

        {actionFeedback && (
          <div
            role={actionFeedback.isError ? 'alert' : 'status'}
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              actionFeedback.isError
                ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
            }`}
          >
            {actionFeedback.isError ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#DC2626]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
            )}
            <span>{actionFeedback.text}</span>
          </div>
        )}
      </section>
    </div>
  );
}
