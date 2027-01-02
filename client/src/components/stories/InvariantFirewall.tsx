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

interface InvariantFirewallProps {
  featureId: string | null;
  qaTestCount?: number;
  report: InvariantReport | null | undefined;
  trace?: PipelineTrace | null;
  embedded?: boolean;
  onDraftExported?: (target: 'jira' | 'linear', storyId: string, qaCount: number) => void;
}

export function InvariantFirewall({
  featureId,
  qaTestCount = 4,
  report,
  embedded = false,
  onDraftExported,
}: InvariantFirewallProps) {
  const { locale, t } = useI18n();
  const [exportingTarget, setExportingTarget] = useState<'jira' | 'linear' | null>(null);
  const [draftState, setDraftState] = useState<{
    featureId: string;
    target: 'jira' | 'linear';
    response: ConnectorExportResponse;
  } | null>(null);
  const [exportErrorState, setExportErrorState] = useState<{
    featureId: string;
    message: string;
  } | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  const labelByCode = new Map(DEFAULT_INVARIANTS_I18N[locale].map((i) => [i.code, i.name]));
  const checks =
    report?.checks && report.checks.length > 0
      ? report.checks.map((c) => ({
          code: c.code,
          name: labelByCode.get(c.code) ?? c.name,
          passed: c.passed,
        }))
      : DEFAULT_INVARIANTS_I18N[locale].map((item) => ({
          code: item.code,
          name: item.name,
          passed: true,
        }));

  const passedCount = report
    ? (report.total_passed ?? checks.filter((c) => c.passed).length)
    : 0;
  const totalCount = report ? (report.total_checks ?? checks.length) : checks.length;
  const allPassed = report ? report.passed && passedCount === totalCount : false;

  const activeDraft =
    draftState && featureId && draftState.featureId === featureId ? draftState : null;
  const exportError =
    exportErrorState && featureId && exportErrorState.featureId === featureId
      ? exportErrorState.message
      : null;

  async function handleExportDraft(target: 'jira' | 'linear') {
    if (!featureId || exportingTarget) return;
    setExportingTarget(target);
    setExportErrorState(null);
    setCopiedDraft(false);
    try {
      const response = await pulsepoApi.exportConnectorDraft({
        target,
        feature_id: featureId,
        confirm_human: true,
      });
      if (response.error) {
        setExportErrorState({ featureId, message: response.error });
        return;
      }
      setDraftState({ featureId, target, response });
      const storyId = response.payload?.pulsepo_metadata?.story_id ?? featureId;
      const count = response.payload?.pulsepo_metadata?.qa_test_case_count ?? qaTestCount;
      onDraftExported?.(target, storyId, count);
    } catch (err) {
      setExportErrorState({
        featureId,
        message:
          err instanceof Error
            ? err.message
            : t('Échec de préparation du brouillon.', 'Failed to prepare draft.'),
      });
    } finally {
      setExportingTarget(null);
    }
  }

  function handleCopyDraftJson() {
    if (!activeDraft) return;
    const raw = JSON.stringify(activeDraft.response.payload ?? activeDraft.response, null, 2);
    const markCopied = () => {
      setCopiedDraft(true);
      window.setTimeout(() => setCopiedDraft(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(raw).then(markCopied).catch(() => {
        try {
          const el = document.createElement('textarea');
          el.value = raw;
          document.body.appendChild(el);
          el.select();
          document.execCommand('copy');
          document.body.removeChild(el);
          markCopied();
        } catch {
          // Ignore clipboard fallback failures
        }
      });
      return;
    }
    try {
      const el = document.createElement('textarea');
      el.value = raw;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      markCopied();
    } catch {
      // Ignore clipboard fallback failures
    }
  }

  const draftStoryId =
    activeDraft?.response.payload?.pulsepo_metadata?.story_id ?? featureId ?? 'US';
  const draftQaCount =
    activeDraft?.response.payload?.pulsepo_metadata?.qa_test_case_count ?? qaTestCount;

  const body = (
    <>
      <div className="flex-1 space-y-3 overflow-y-auto p-4 scrollbar-thin">
        <div>
          {!embedded && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[#1A1A1A]">
                  {t('Prêt pour le sprint (DoR)', 'Definition of Ready')}
                </h3>
              </div>
              {report ? (
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                    allPassed
                      ? 'border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
                      : 'border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
                  }`}
                >
                  {passedCount}/{totalCount} {allPassed ? t('Prêt', 'Ready') : t('À revoir', 'Review')}
                </span>
              ) : (
                <span className="rounded-full border border-[#E8E1DA] bg-[#FFFCF9] px-2 py-0.5 text-[10px] text-[#737373]">
                  {t('En attente', 'Pending')}
                </span>
              )}
            </div>
          )}

          <p className={`${embedded ? '' : 'mt-1'} text-[11px] text-[#737373]`}>
            {t(
              'Vérification automatique de la complétude avant passage en développement.',
              'Automatic completeness check before handing off to engineering.',
            )}
          </p>

          <ul className="mt-3 space-y-1.5">
            {checks.map((check) => (
              <li
                key={check.code}
                className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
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
                <span className="text-[11px] font-medium leading-snug">{check.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="shrink-0 space-y-2.5 border-t border-[#E8E1DA] bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(24,24,27,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#615C6B]">
            <Lock className="h-3 w-3 text-[#C50041]" />
            {t('Export en brouillon uniquement', 'Draft-only export')}
          </span>
        </div>

        {activeDraft && (
          <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] p-2.5 text-[11px] text-[#047857]">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1 font-semibold">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" />
                {t(
                  `Brouillon ${activeDraft.target === 'jira' ? 'Jira' : 'Linear'} prêt`,
                  `${activeDraft.target === 'jira' ? 'Jira' : 'Linear'} draft ready`,
                )}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyDraftJson}
                  className="inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] hover:bg-[#F0FDF4]"
                >
                  {copiedDraft ? <Check className="h-2.5 w-2.5" /> : <Copy className="h-2.5 w-2.5" />}
                  {copiedDraft ? t('Copié', 'Copied') : t('Copier', 'Copy')}
                </button>
                <button
                  type="button"
                  onClick={() => setDraftState(null)}
                  aria-label={t('Fermer l’aperçu', 'Close preview')}
                  className="rounded p-0.5 text-[#047857]/70 hover:text-[#047857]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            </div>
            <p className="mt-1 text-[10px] text-[#065F46]">
              {draftStoryId} · {draftQaCount} {t('scénarios QA inclus · aucune publication automatique.', 'QA scenarios included · nothing published automatically.')}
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
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] bg-[#C50041] px-3 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5E0028] disabled:opacity-50"
          >
            {exportingTarget === 'jira' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-[#60A5FA]" />
            )}
            <span>{t('Brouillon Jira', 'Jira Draft')}</span>
          </button>

          <button
            type="button"
            disabled={!featureId || exportingTarget !== null}
            onClick={() => void handleExportDraft('linear')}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border border-[#C50041]/30 bg-[#FAE9F0] px-3 text-xs font-semibold text-[#C50041] transition hover:bg-[#C50041]/15 disabled:opacity-50"
          >
            {exportingTarget === 'linear' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <span className="h-2 w-2 rounded-full bg-[#4F46E5]" />
            )}
            <span>{t('Brouillon Linear', 'Linear Draft')}</span>
          </button>
        </div>
      </div>
    </>
  );

  if (embedded) {
    return <div className="flex flex-1 flex-col overflow-hidden">{body}</div>;
  }

  return (
    <aside className="po-card flex flex-col overflow-hidden lg:sticky lg:top-[72px] lg:max-h-[calc(100vh-92px)]">
      {body}
    </aside>
  );
}
