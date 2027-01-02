import { useMemo, useState } from 'react';
import { ArrowRight, Filter, Search, ShieldAlert, ShieldCheck, Upload, X } from 'lucide-react';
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
    const aiFiltered =
      activeAiChips.length > 0
        ? applyFeedbackPredicate(feedbacks, conflicts, aiPredicate)
        : feedbacks;
    const q = query.trim().toLowerCase();
    return aiFiltered.filter((fb) => {
      if (channelFilter !== 'all' && fb.channel !== channelFilter) return false;
      if (segmentFilter !== 'all' && fb.segment !== segmentFilter) return false;
      if (onlyQuarantined && !isFeedbackQuarantined(fb)) return false;
      if (!q) return true;
      return (
        fb.id.toLowerCase().includes(q) ||
        getFeedbackAuthor(fb).toLowerCase().includes(q) ||
        fb.company.toLowerCase().includes(q) ||
        fb.text.toLowerCase().includes(q) ||
        (fb.theme ?? '').toLowerCase().includes(q)
      );
    });
  }, [feedbacks, conflicts, aiPredicate, activeAiChips.length, channelFilter, segmentFilter, onlyQuarantined, query]);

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
    <div className="space-y-5">
      {/* Horizontal 4-Step Proof Chain Banner */}
      <div
        aria-label={t('Chaîne de preuves produit', 'Product proof chain')}
        className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#E8E1DA] bg-[#F7F3EF] px-4 py-2.5 text-xs"
      >
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <ProofStep num="1" label={t('Verbatim client', 'Customer verbatim')} active />
          <ArrowRight className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
          <ProofStep num="2" label={t('Thème', 'Theme')} count={trends.length} />
          <ArrowRight className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
          <ProofStep num="3" label={t('Opportunité', 'Opportunity')} count={features.length} />
          <ArrowRight className="h-3.5 w-3.5 text-[#737373]" aria-hidden="true" />
          <ProofStep num="4" label={t('User Story', 'User Story')} />
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-semibold text-[#047857]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
          {t('Scan sécurité actif', 'Security scan active')}
        </span>
      </div>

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

      <FeedbackComposer onSubmit={onCreateFeedback} />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          <div data-tour="inbox-smart-filters">
            <SmartFilterBar
            placeholder={t(
              'Ex. Enterprise churn > 50 k€ sur SSO, clients PME, tickets à vérifier…',
              'E.g. Enterprise churn > €50k on SSO, SMB clients, tickets to review…',
            )}
            suggestions={proactiveSuggestions}
            activeSuggestionId={activeSuggestionId}
            activeChips={activeAiChips}
            parseQuery={(nl) => parseFeedbackFilterQuery(nl, locale)}
            onSelectSuggestion={(suggestion) => {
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
            }}
            onClear={() => {
              setActiveSuggestionId(null);
              setAiPredicate({});
            }}
            resultCountLabel={`${filteredFeedbacks.length} / ${feedbacks.length}`}
          />
          </div>

          <div className="po-card space-y-3 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t(
                    'Rechercher un verbatim, entreprise, thème, ID [FB-001]…',
                    'Search verbatim, company, theme, ID [FB-001]…',
                  )}
                  className="w-full rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] py-1.5 pl-8 pr-3 text-xs text-[#1A1A1A] placeholder:text-[#737373] focus:border-[#C50041] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setOnlyQuarantined((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  onlyQuarantined
                    ? 'border-[#DC2626] bg-[#DC2626] text-white'
                    : 'border-[#DC2626]/25 bg-[#DC2626]/6 text-[#DC2626] hover:bg-[#DC2626]/12'
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {t('À vérifier', 'Needs review')} ({quarantinedCount})
              </button>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-[#615C6B] hover:bg-[#FFFCF9] hover:text-[#1A1A1A]"
                >
                  <X className="h-3.5 w-3.5" />
                  {t('Effacer', 'Clear')}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px]">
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

              <span className="ml-2 font-medium text-[#737373]">{t('Segment :', 'Segment:')}</span>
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

              <span className="ml-auto font-mono text-[#737373] tabular-nums">
                {filteredFeedbacks.length} / {feedbacks.length}
              </span>
            </div>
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

      <CsvImportModal
        open={importModalOpen}
        onClose={() => {
          setImportModalOpen(false);
          onConsumeInitialImport?.();
        }}
        onImported={onImportedFile}
      />
    </div>
  );
}

function ProofStep({
  num,
  label,
  count,
  active = false,
}: {
  num: string;
  label: string;
  count?: number;
  active?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
        active
          ? 'border-[#5E0028]/25 bg-[#FAE9F0] text-[#5E0028]'
          : 'border-[#E8E1DA] bg-white text-[#57534E]'
      }`}
    >
      <span className="font-mono text-[10px] font-bold">{num}.</span>
      <span>{label}</span>
      {typeof count === 'number' && (
        <span className="font-mono text-[10px] opacity-75 tabular-nums">({count})</span>
      )}
    </span>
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
