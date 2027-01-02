import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowRight,
  ArrowUpDown,
  CheckCircle2,
  FileText,
  Scale,
  Sparkles,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem, FeedbackItem } from '../../types/domain';
import { formatEur, getFeatureArr, isFeatureSecurityVeto } from '../../utils/format';
import { MoSCoWBadge, SecurityVetoPill } from '../common/Badges';
import { AiSparkleBadge, SectionBadge } from '../ui/primitives';

interface BacklogTableProps {
  features: FeatureItem[];
  feedbackMap: Map<string, FeedbackItem>;
  selectedFeatureId: string | null;
  storyFeatureIds: Set<string>;
  recommendedSet: Set<string>;
  onSelectFeature: (featureId: string) => void;
  onOpenStory: (featureId: string) => void;
}

interface TableRowData {
  feature: FeatureItem;
  displayRank: number;
  arr: number;
  distinctCustomers: number;
  reach: number;
  impact: number;
  effort: number;
}

const featuresConfig = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});
const columnHelper = createColumnHelper<typeof featuresConfig, TableRowData>();

export function BacklogTable({
  features,
  feedbackMap,
  selectedFeatureId,
  storyFeatureIds,
  recommendedSet,
  onSelectFeature,
  onOpenStory,
}: BacklogTableProps) {
  const { locale, t } = useI18n();
  const [sorting, setSorting] = useState<SortingState>([]);

  const rows = useMemo<TableRowData[]>(() => {
    return features.map((feature, idx) => {
      const companies = new Set<string>();
      for (const fbId of feature.feedback_ids ?? []) {
        const fb = feedbackMap.get(fbId);
        if (fb?.company) companies.add(fb.company);
      }
      return {
        feature,
        displayRank: idx + 1,
        arr: getFeatureArr(feature),
        distinctCustomers: companies.size,
        reach: feature.reach ?? Math.max(10, (feature.feedback_ids?.length ?? 1) * 25),
        impact: feature.impact ?? 2,
        effort: feature.effort ?? Math.max(1, Math.round((feature.story_points ?? 5) / 2)),
      };
    });
  }, [features, feedbackMap]);

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor('displayRank', {
          id: 'rank',
          header: () => <span>#</span>,
          cell: (info) => {
            const rank = info.getValue();
            return (
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg font-mono text-xs font-bold tabular-nums ${
                  rank === 1
                    ? 'bg-[#C50041] text-white'
                    : rank <= 3
                      ? 'bg-[#FAE9F0] text-[#5E0028]'
                      : 'border border-[#E8E1DA] bg-[#FFFCF9] text-[#615C6B]'
                }`}
              >
                {rank}
              </span>
            );
          },
        }),
        columnHelper.accessor((row) => row.feature.title, {
          id: 'title',
          header: () => <span>{t('Sujet & Priorité MoSCoW', 'Opportunity & MoSCoW')}</span>,
          cell: (info) => {
            const { feature, distinctCustomers } = info.row.original;
            const securityVeto = isFeatureSecurityVeto(feature);
            const hasStory = storyFeatureIds.has(feature.id);
            const inSprint = recommendedSet.has(feature.id);

            return (
              <div className="min-w-[210px] space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <MoSCoWBadge value={feature.moscow} />
                  {typeof feature.story_points === 'number' && (
                    <span className="rounded border border-[#E8E1DA] bg-[#FFFCF9] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#57534E] tabular-nums">
                      {feature.story_points} pts
                    </span>
                  )}
                  {securityVeto && <SecurityVetoPill reason={feature.guardrail_applied} />}
                  {inSprint && (
                    <SectionBadge tone="burgundy">{t('Sprint actif', 'Active sprint')}</SectionBadge>
                  )}
                  {hasStory && (
                    <SectionBadge tone="emerald">
                      <CheckCircle2 className="h-3 w-3" />
                      {t('Story prête', 'Story ready')}
                    </SectionBadge>
                  )}
                </div>
                <p className="font-display text-xs font-semibold text-[#1B0442]">{feature.title}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#615C6B]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3 text-[#737373]" />
                    {distinctCustomers}{' '}
                    {t(
                      distinctCustomers > 1 ? 'clients distincts' : 'client distinct',
                      distinctCustomers > 1 ? 'distinct clients' : 'distinct client',
                    )}
                  </span>
                  {distinctCustomers === 1 && (
                    <span className="rounded bg-[#FFFBEB] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309]">
                      {t('Signal 1 client', 'Single-client signal')}
                    </span>
                  )}
                </div>
              </div>
            );
          },
        }),
        columnHelper.accessor('reach', {
          id: 'reach',
          header: () => <span>{t('Reach (/trim.)', 'Reach (/qtr)')}</span>,
          cell: (info) => (
            <div className="text-right">
              <span className="font-mono text-xs font-semibold text-[#1A1A1A] tabular-nums">
                {info.getValue()}
              </span>
              <span className="block text-[10px] text-[#737373]">{t('/trim.', '/qtr')}</span>
            </div>
          ),
        }),
        columnHelper.accessor('impact', {
          id: 'impact',
          header: () => <span>Impact</span>,
          cell: (info) => (
            <span className="block text-right font-mono text-xs font-semibold text-[#1A1A1A] tabular-nums">
              {info.getValue()}
            </span>
          ),
        }),
        columnHelper.accessor('effort', {
          id: 'effort',
          header: () => <span>Effort</span>,
          cell: (info) => (
            <div className="space-y-1">
              <span className="font-mono text-xs font-bold text-[#1A1A1A] tabular-nums">
                {info.getValue()} {locale === 'en' ? 'd' : 'j'}
              </span>
              <div>
                <AiSparkleBadge
                  label={t('Hypothèse IA · À valider par Dev', 'AI Estimate · Dev to confirm')}
                  tone="amber"
                />
              </div>
            </div>
          ),
        }),
        columnHelper.accessor((row) => row.feature.rice_score, {
          id: 'rice',
          header: () => <span>RICE</span>,
          cell: (info) => (
            <span className="block text-right font-mono text-xs font-bold text-[#1B0442] tabular-nums">
              {info.getValue().toFixed(1)}
            </span>
          ),
        }),
        columnHelper.accessor('arr', {
          id: 'arr',
          header: () => <span>{t('ARR à risque', 'ARR at risk')}</span>,
          cell: (info) => (
            <span className="block text-right font-mono text-xs font-bold text-[#5E0028] tabular-nums">
              {formatEur(info.getValue(), locale)}
            </span>
          ),
        }),
        columnHelper.display({
          id: 'actions',
          header: () => <span className="sr-only">{t('Actions', 'Actions')}</span>,
          cell: (info) => {
            const { feature } = info.row.original;
            const hasStory = storyFeatureIds.has(feature.id);
            return (
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectFeature(feature.id);
                  }}
                  title={t('Ouvrir l’Avocat du diable What-If', "Open What-If Devil's Advocate")}
                  className="inline-flex items-center gap-1 rounded-md border border-[#5E0028]/25 bg-[#FAE9F0] px-2 py-1 text-[11px] font-semibold text-[#5E0028] transition hover:bg-[#5E0028] hover:text-white"
                >
                  <Sparkles className="h-3 w-3 text-[#C50041]" aria-hidden="true" />
                  <Scale className="h-3 w-3" aria-hidden="true" />
                  <span className="hidden xl:inline">{t('Avocat du diable', "Devil's Advocate")}</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStory(feature.id);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E8E1DA] bg-white px-2 py-1 text-[11px] font-semibold text-[#1B0442] transition hover:border-[#C50041] hover:text-[#C50041]"
                >
                  <FileText className="h-3 w-3" />
                  <span>{hasStory ? t('Story', 'Story') : t('Rédiger', 'Draft')}</span>
                  <ArrowRight className="h-2.5 w-2.5" />
                </button>
              </div>
            );
          },
        }),
      ]),
    [locale, onOpenStory, onSelectFeature, recommendedSet, storyFeatureIds, t],
  );

  const table = useTable<typeof featuresConfig, TableRowData>({
    features: featuresConfig,
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
  });

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E8E1DA] bg-white shadow-[0_1px_3px_rgba(27,4,66,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-[#E8E1DA] bg-[#F7F3EF]">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const canSort = header.column.getCanSort();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-[#57534E]"
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 hover:text-[#1B0442]"
                        >
                          <table.FlexRender header={header} />
                          <ArrowUpDown className="h-3 w-3 opacity-60" aria-hidden="true" />
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-[#E8E1DA]/80">
            {table.getRowModel().rows.map((row) => {
              const feat = row.original.feature;
              const isSelected = feat.id === selectedFeatureId;
              return (
                <tr
                  key={row.id}
                  onClick={() => onSelectFeature(feat.id)}
                  className={`cursor-pointer transition ${
                    isSelected
                      ? 'bg-[#FAE9F0]/45 ring-1 ring-inset ring-[#C50041]/30'
                      : 'hover:bg-[#FFFCF9]'
                  }`}
                >
                  {row.getAllCells().map((cell) => (
                    <td key={cell.id} className="px-3 py-3 align-top">
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
