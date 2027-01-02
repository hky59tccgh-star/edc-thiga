import { useMemo, useState } from 'react';
import { Filter, Plus, ShieldAlert, Upload, X } from 'lucide-react';
import {
  applyFeedbackPredicate,
  buildFeedbackPredicateChips,
  deriveProactiveFeedbackFilters,
  parseFeedbackFilterQuery,
  type FeedbackFilterPredicate,
} from '../../genui/filter_schema';
import type {
  CreateFeedbackRequest,
  CreateFeedbackResponse,
  ImportFileResponse,
} from '../../types/api';
import type {
  CustomerSegment,
  FeatureItem,
  FeedbackChannel,
  FeedbackItem,
  SegmentConflict,
  TrendItem,
} from '../../types/domain';
import { useI18n } from '../../i18n/I18nContext';
import { CHANNEL_I18N, SEGMENT_I18N } from '../../i18n/messages';
import { getFeedbackAuthor, isFeedbackQuarantined } from '../../utils/format';
import { EmptyState } from '../common/EmptyState';
import { SmartFilterBar } from '../ui/SmartFilterBar';
import { CsvImportModal } from './CsvImportModal';
import { FeedbackCard } from './FeedbackCard';
import { FeedbackComposer } from './FeedbackComposer';
import { TrendsConflictsPanel } from './TrendsConflictsPanel';

interface InboxViewProps {
  feedbacks: FeedbackItem[];
  features: FeatureItem[];
  trends: TrendItem[];
  conflicts: SegmentConflict[];
  highlightedFeedbackId: string | null;
  initialImportOpen?: boolean;
  onConsumeInitialImport?: () => void;
  onCreateFeedback: (payload: CreateFeedbackRequest) => Promise<CreateFeedbackResponse>;
  onImportedFile: (result: ImportFileResponse) => Promise<void>;
  onReleaseQuarantine: (feedbackId: string) => Promise<void>;
  onSelectFeature: (featureId: string) => void;
  onHighlightFeedback: (id: string) => void;
}

const CHANNELS: FeedbackChannel[] = ['email', 'support_ticket', 'in_app', 'community'];
const SEGMENTS: CustomerSegment[] = ['enterprise', 'mid_market', 'smb'];

export function InboxView({
  feedbacks,
  features,
  trends,
  conflicts,
  highlightedFeedbackId,
  initialImportOpen = false,
  onConsumeInitialImport,
  onCreateFeedback,
  onImportedFile,
  onReleaseQuarantine,
  onSelectFeature,
  onHighlightFeedback,
}: InboxViewProps) {
  const { locale, t } = useI18n();
  const [channelFilter, setChannelFilter] = useState<FeedbackChannel | 'all'>('all');
  const [segmentFilter, setSegmentFilter] = useState<CustomerSegment | 'all'>('all');
  const [onlyQuarantined, setOnlyQuarantined] = useState(false);
  const [query, setQuery] = useState('');
  const [aiPredicate, setAiPredicate] = useState<FeedbackFilterPredicate>({});
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(initialImportOpen);

  const proactiveSuggestions = useMemo(
    () => deriveProactiveFeedbackFilters(feedbacks, conflicts, locale),
    [feedbacks, conflicts, locale],
  );
  const activeAiChips = useMemo(
    () => buildFeedbackPredicateChips(aiPredicate, locale),
    [aiPredicate, locale],
  );

  const feedbackToFeatureMap = useMemo(() => {
    const map = new Map<string, string>();
    features.forEach((feat) => {
      feat.feedback_ids.forEach((fbId) => {
        if (!map.has(fbId)) map.set(fbId, feat.id);
      });
    });
    return map;
  }, [features]);

  const filteredFeedbacks = useMemo(() => {
    let base =
      activeAiChips.length > 0
        ? applyFeedbackPredicate(feedbacks, conflicts, aiPredicate)
        : feedbacks;

    const trimmed = query.trim();
    let plainQuery = '';
    if (trimmed) {
      const liveCompiled = parseFeedbackFilterQuery(trimmed, locale);
      const p = liveCompiled.predicate;
      const hasStructuredCriteria = Boolean(
        p.segment ||
          p.channel ||
          p.churn_risk ||
          typeof p.min_arr_eur === 'number' ||
          p.only_quarantined ||
          p.only_conflicts ||
          p.theme,
      );
      const hasOperatorToken = /[<>€]|>=|<=|\d+\s*k\b/i.test(trimmed);
      if (liveCompiled.matched && (hasStructuredCriteria || hasOperatorToken)) {
        base = applyFeedbackPredicate(base, conflicts, p);
      } else {
        plainQuery = trimmed.replace(/[[\]]/g, '').toLowerCase();
      }
    }

    return base.filter((fb) => {
      if (channelFilter !== 'all' && fb.channel !== channelFilter) return false;
      if (segmentFilter !== 'all' && fb.segment !== segmentFilter) return false;
      if (onlyQuarantined && !isFeedbackQuarantined(fb)) return false;
      if (!plainQuery) return true;
      return (
        fb.id.toLowerCase().includes(plainQuery) ||
        getFeedbackAuthor(fb).toLowerCase().includes(plainQuery) ||
        fb.company.toLowerCase().includes(plainQuery) ||
        fb.text.toLowerCase().includes(plainQuery) ||
        (fb.theme ?? '').toLowerCase().includes(plainQuery)
      );
    });
  }, [
    feedbacks,
    conflicts,
    aiPredicate,
    activeAiChips.length,
    channelFilter,
    segmentFilter,
    onlyQuarantined,
    query,
    locale,
  ]);

  const quarantinedCount = useMemo(
    () => feedbacks.filter(isFeedbackQuarantined).length,
    [feedbacks],
  );

  const hasFilters =
    channelFilter !== 'all' ||
    segmentFilter !== 'all' ||
    onlyQuarantined ||
    query.trim() !== '' ||
    activeAiChips.length > 0;

  function clearFilters() {
    setChannelFilter('all');
    setSegmentFilter('all');
    setOnlyQuarantined(false);
    setQuery('');
    setAiPredicate({});
    setActiveSuggestionId(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#1B0442]">
            {t('Fil de preuves & signaux clients', 'Evidence Thread & Customer Signals')}
          </h2>
          <p className="text-xs text-[#615C6B]">
            {t(
              `${feedbacks.length} retours collectés · ${quarantinedCount} message(s) suspect(s) mis de côté`,
              `${feedbacks.length} feedback items · ${quarantinedCount} suspicious item(s) set aside`,
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setComposerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              composerOpen
                ? 'border-[#C50041] bg-[#FAE9F0] text-[#5E0028]'
                : 'border-[#E8E1DA] bg-white text-[#1B0442] shadow-2xs hover:border-[#C50041]/40 hover:bg-[#FFFCF9] hover:text-[#C50041]'
            }`}
          >
            {composerOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-[#C50041]" />}
            {composerOpen
              ? t('Masquer la saisie', 'Close form')
              : t('Nouveau retour', 'Add feedback')}
          </button>

          <button
            type="button"
            data-tour="inbox-import-btn"
            onClick={() => setImportModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B0442] shadow-2xs transition hover:border-[#C50041]/40 hover:bg-[#FFFCF9] hover:text-[#C50041]"
          >
            <Upload className="h-3.5 w-3.5 text-[#C50041]" />
            {t('Importer CSV/JSON', 'Import CSV/JSON')}
          </button>
        </div>
      </div>

      {composerOpen && <FeedbackComposer onSubmit={onCreateFeedback} />}

      {feedbacks.length === 0 ? (
        <EmptyState
          title={t('Aucun retour client pour le moment', 'No customer feedback yet')}
          description={t(
            'Importez un export CSV/JSON (Zendesk, Jira, Intercom…) ou ajoutez votre premier retour client pour lancer la détection des thèmes et conflits.',
            'Import a CSV/JSON export (Zendesk, Jira, Intercom…) or log your first customer feedback to start theme clustering and conflict detection.',
          )}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#C50041] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0028]"
              >
                <Upload className="h-3.5 w-3.5" />
                {t('Importer CSV/JSON', 'Import CSV/JSON')}
              </button>
              <button
                type="button"
                onClick={() => setComposerOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8E1DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/40 hover:text-[#C50041]"
              >
                <Plus className="h-3.5 w-3.5 text-[#C50041]" />
                {t('Ajouter un retour', 'Add feedback')}
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-8">
            <div data-tour="inbox-smart-filters">
              <SmartFilterBar
                placeholder={t(
                  'Rechercher un verbatim, entreprise, ID [FB-001] ou filtrer (ex. Enterprise churn > 50 k€)…',
                  'Search verbatim, company, ID [FB-001], or filter (e.g. Enterprise churn > €50k)…',
                )}
                suggestions={proactiveSuggestions}
                activeSuggestionId={activeSuggestionId}
                activeChips={activeAiChips}
                parseQuery={(nl) => parseFeedbackFilterQuery(nl, locale)}
                inputValue={query}
                onInputChange={setQuery}
                onSelectSuggestion={(suggestion) => {
                  setQuery('');
                  if (!suggestion) {
                    setActiveSuggestionId(null);
                    setAiPredicate({});
                  } else {
                    setActiveSuggestionId(suggestion.id);
                    setAiPredicate(suggestion.predicate);
                  }
                }}
                onApplyCompiled={(compiled) => {
                  setActiveSuggestionId(null);
                  setAiPredicate(compiled.predicate);
                  setQuery('');
                }}
                onClear={clearFilters}
                resultCountLabel={`${filteredFeedbacks.length} / ${feedbacks.length}`}
                footer={
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-medium text-[#737373]">
                      <Filter className="h-3 w-3" />
                      {t('Canal :', 'Channel:')}
                    </span>
                    <FilterChip
                      active={channelFilter === 'all'}
                      onClick={() => setChannelFilter('all')}
                      label={t('Tous', 'All')}
                    />
                    {CHANNELS.map((ch) => (
                      <FilterChip
                        key={ch}
                        active={channelFilter === ch}
                        onClick={() => setChannelFilter(channelFilter === ch ? 'all' : ch)}
                        label={CHANNEL_I18N[locale][ch]}
                      />
                    ))}

                    <span className="ml-1.5 font-medium text-[#737373]">
                      {t('Segment :', 'Segment:')}
                    </span>
                    <FilterChip
                      active={segmentFilter === 'all'}
                      onClick={() => setSegmentFilter('all')}
                      label={t('Tous', 'All')}
                    />
                    {SEGMENTS.map((seg) => (
                      <FilterChip
                        key={seg}
                        active={segmentFilter === seg}
                        onClick={() => setSegmentFilter(segmentFilter === seg ? 'all' : seg)}
                        label={SEGMENT_I18N[locale][seg]}
                      />
                    ))}

                    <button
                      type="button"
                      onClick={() => setOnlyQuarantined((v) => !v)}
                      className={`ml-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium transition ${
                        onlyQuarantined
                          ? 'border-[#DC2626] bg-[#DC2626] text-white'
                          : 'border-[#DC2626]/25 bg-[#DC2626]/6 text-[#DC2626] hover:bg-[#DC2626]/12'
                      }`}
                    >
                      <ShieldAlert className="h-3 w-3" />
                      {t('À vérifier', 'Needs review')} ({quarantinedCount})
                    </button>

                    {hasFilters && activeAiChips.length === 0 && (
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#615C6B] hover:bg-white hover:text-[#1A1A1A]"
                      >
                        <X className="h-3 w-3" />
                        {t('Effacer', 'Clear')}
                      </button>
                    )}
                  </div>
                }
              />
            </div>

            {filteredFeedbacks.length === 0 ? (
              <EmptyState
                title={t('Aucun feedback ne correspond aux filtres', 'No feedback matches these filters')}
                description={t(
                  'Modifiez votre recherche ou réinitialisez les filtres pour afficher l’ensemble des signaux clients.',
                  'Adjust your search or reset filters to view all customer signals.',
                )}
                action={
                  hasFilters ? (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="rounded-lg bg-[#C50041] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#5E0028]"
                    >
                      {t('Réinitialiser les filtres', 'Reset filters')}
                    </button>
                  ) : undefined
                }
              />
            ) : (
              <div className="space-y-2.5">
                {filteredFeedbacks.map((fb) => (
                  <FeedbackCard
                    key={fb.id}
                    feedback={fb}
                    linkedFeatureId={feedbackToFeatureMap.get(fb.id)}
                    highlighted={highlightedFeedbackId === fb.id}
                    onOpenFeature={onSelectFeature}
                    onReleaseQuarantine={onReleaseQuarantine}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4">
            <TrendsConflictsPanel
              trends={trends}
              conflicts={conflicts}
              onSelectFeedbackId={(id) => {
                clearFilters();
                onHighlightFeedback(id);
              }}
            />
          </div>
        </div>
      )}

      {importModalOpen && (
        <CsvImportModal
          open
          onClose={() => {
            setImportModalOpen(false);
            onConsumeInitialImport?.();
          }}
          onImported={onImportedFile}
        />
      )}
    </div>
  );
}

function FilterChip({
  active,
  label,
  onClick,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border px-2 py-0.5 font-medium transition ${
        active
          ? 'border-[#C50041] bg-[#C50041] text-white'
          : 'border-[#E8E1DA] bg-white text-[#615C6B] hover:border-[#D8CEC5] hover:text-[#1A1A1A]'
      }`}
    >
      {label}
    </button>
  );
}
