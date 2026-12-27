import { ArrowRight, Gauge, ShieldCheck, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import type { FeatureItem } from '../../types/domain';
import { formatEur } from '../../utils/format';

interface BacklogKanbanProps {
  features: FeatureItem[];
  selectedFeatureId: string | null;
  storyFeatureIds: Set<string>;
  recommendedSet: Set<string>;
  recommendedSprintPoints: number | null;
  sprintCapacity: number | null;
  onSelect: (featureId: string) => void;
  onOpenStory: (featureId: string) => void;
}

type KanbanAxis = 'moscow' | 'sprint';

const MOSCOW_COLUMNS: Array<{
  key: string;
  label: string;
  accent: string;
  bg: string;
}> = [
  { key: 'must', label: 'Must-Have', accent: 'text-[#5E0028]', bg: 'bg-[#5E0028]/8 border-[#5E0028]/25' },
  { key: 'should', label: 'Should-Have', accent: 'text-[#C50041]', bg: 'bg-[#C50041]/8 border-[#C50041]/25' },
  { key: 'could', label: 'Could-Have', accent: 'text-[#059669]', bg: 'bg-[#059669]/8 border-[#059669]/25' },
  { key: 'wont', label: "Won't-Have", accent: 'text-[#615C6B]', bg: 'bg-[#E8E1DA]/50 border-[#E8E1DA]' },
];

const SPRINT_COLUMNS: Array<{
  key: string;
  fr: string;
  en: string;
  accent: string;
  bg: string;
}> = [
  { key: 'sprint_ready', fr: 'Sprint · US Prête', en: 'Sprint · Story Ready', accent: 'text-[#059669]', bg: 'bg-[#059669]/10 border-[#059669]/25' },
  { key: 'sprint_todo', fr: 'Sprint · À formaliser', en: 'Sprint · To Formalize', accent: 'text-[#C50041]', bg: 'bg-[#C50041]/8 border-[#C50041]/25' },
  { key: 'next_sprint', fr: 'Prochain Sprint', en: 'Next Sprint', accent: 'text-[#5E0028]', bg: 'bg-[#5E0028]/8 border-[#5E0028]/25' },
  { key: 'icebox', fr: 'Backlog / Reporté', en: 'Backlog / Deferred', accent: 'text-[#615C6B]', bg: 'bg-[#E8E1DA]/50 border-[#E8E1DA]' },
];

function normalizeMoscow(raw: string): string {
  const low = raw.toLowerCase().replace("'", '');
  if (low.startsWith('must')) return 'must';
  if (low.startsWith('should')) return 'should';
  if (low.startsWith('could')) return 'could';
  return 'wont';
}

export function BacklogKanban({
  features,
  selectedFeatureId,
  storyFeatureIds,
  recommendedSet,
  recommendedSprintPoints,
  sprintCapacity,
  onSelect,
  onOpenStory,
}: BacklogKanbanProps) {
  const { locale, t } = useI18n();
  const [axis, setAxis] = useState<KanbanAxis>('moscow');

  const capacity = sprintCapacity ?? 24;
  const allocated =
    recommendedSprintPoints ??
    features
      .filter((f) => recommendedSet.has(f.id))
      .reduce((acc, f) => acc + (f.story_points ?? 0), 0);
  const ratioPct = Math.min(100, Math.round((allocated / Math.max(1, capacity)) * 100));
  const overCapacity = allocated > capacity;

  const columns =
    axis === 'moscow'
      ? MOSCOW_COLUMNS
      : SPRINT_COLUMNS.map((c) => ({ ...c, label: locale === 'en' ? c.en : c.fr }));

  function bucketFor(feat: FeatureItem): string {
    if (axis === 'moscow') return normalizeMoscow(feat.moscow);
    const inSprint = recommendedSet.has(feat.id);
    const hasStory = storyFeatureIds.has(feat.id);
    if (inSprint && hasStory) return 'sprint_ready';
    if (inSprint) return 'sprint_todo';
    const m = normalizeMoscow(feat.moscow);
    if (m === 'must' || m === 'should') return 'next_sprint';
    return 'icebox';
  }

  return (
    <div className="space-y-3">
      {/* Sprint Capacity Bar + Axis Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8E1DA] bg-white px-4 py-3">
        <div className="flex flex-1 min-w-[240px] items-center gap-3">
          <Gauge className={`h-4 w-4 shrink-0 ${overCapacity ? 'text-[#DC2626]' : 'text-[#059669]'}`} />
          <div className="flex-1 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#1A1A1A]">
                {t(
                  `Jauge Capacité Sprint (${recommendedSet.size} features sélectionnées)`,
                  `Sprint Capacity Gauge (${recommendedSet.size} selected features)`,
                )}
              </span>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                    overCapacity
                      ? 'border border-[#DC2626]/30 bg-[#DC2626]/10 text-[#DC2626]'
                      : 'border border-[#059669]/25 bg-[#059669]/8 text-[#065F46]'
                  }`}
                >
                  {overCapacity
                    ? t(`+${allocated - capacity} pts dépassement`, `+${allocated - capacity} pts over`)
                    : t(`${capacity - allocated} pts disponibles`, `${capacity - allocated} pts remaining`)}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    overCapacity ? 'text-[#DC2626]' : 'text-[#059669]'
                  }`}
                >
                  {allocated} / {capacity} pts ({ratioPct}%)
                </span>
              </div>
            </div>
            <div
              role="progressbar"
              aria-label={t('Capacité Sprint allouée', 'Allocated Sprint Capacity')}
              aria-valuenow={allocated}
              aria-valuemin={0}
              aria-valuemax={capacity}
              className="h-2 w-full overflow-hidden rounded-full bg-[#E8E1DA]"
            >
              <div
                className={`h-full rounded-full transition-all ${
                  overCapacity ? 'bg-[#DC2626]' : 'bg-[#059669]'
                }`}
                style={{ width: `${ratioPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="inline-flex rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setAxis('moscow')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              axis === 'moscow' ? 'bg-white text-[#C50041] shadow-xs' : 'text-[#615C6B]'
            }`}
          >
            {t('Colonnes MoSCoW', 'MoSCoW Columns')}
          </button>
          <button
            type="button"
            onClick={() => setAxis('sprint')}
            className={`rounded-md px-2.5 py-1 font-medium transition ${
              axis === 'sprint' ? 'bg-white text-[#C50041] shadow-xs' : 'text-[#615C6B]'
            }`}
          >
            {t('Colonnes Capacité Sprint', 'Sprint Capacity Columns')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((col) => {
          const items = features.filter((f) => bucketFor(f) === col.key);
          const totalPts = items.reduce((acc, f) => acc + (f.story_points ?? 0), 0);
          return (
            <section
              key={col.key}
              className="flex flex-col rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/80 p-3"
            >
              <header className={`mb-3 flex items-center justify-between rounded-lg border px-2.5 py-1.5 ${col.bg}`}>
                <span className={`text-xs font-semibold ${col.accent}`}>{col.label}</span>
                <span className="font-mono text-[10px] font-semibold text-[#615C6B] tabular-nums">
                  {items.length} · {totalPts} pts
                </span>
              </header>

              <div className="space-y-2.5">
                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E8E1DA] bg-white/60 p-3 text-center text-[11px] text-[#737373]">
                    {t('Aucun item', 'No items')}
                  </p>
                ) : (
                  items.map((feat) => {
                    const isSelected = feat.id === selectedFeatureId;
                    const inSprint = recommendedSet.has(feat.id);
                    const hasStory = storyFeatureIds.has(feat.id);
                    return (
                      <div
                        key={feat.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelect(feat.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelect(feat.id);
                          }
                        }}
                        className={`cursor-pointer rounded-xl border bg-white p-3 transition ${
                          isSelected
                            ? 'border-[#C50041] ring-2 ring-[#C50041]/15'
                            : 'border-[#E8E1DA] hover:border-[#C50041]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-mono text-[10px] font-semibold text-[#737373]">
                            #{feat.rank || '—'} · {feat.id}
                          </span>
                          <span className="font-mono text-[11px] font-bold text-[#C50041] tabular-nums">
                            {feat.composite_score.toFixed(1)}
                          </span>
                        </div>

                        <h4 className="mt-1.5 text-xs font-semibold leading-snug text-[#1A1A1A]">
                          {feat.title}
                        </h4>

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                          <span className="rounded bg-[#FFFCF9] px-1.5 py-0.5 font-mono text-[#27272A]">
                            {feat.story_points ?? 5} pts
                          </span>
                          {(feat.arr_at_risk_eur ?? 0) > 0 && (
                            <span className="rounded bg-[#5E0028]/10 px-1.5 py-0.5 font-mono font-medium text-[#5E0028]">
                              {formatEur(feat.arr_at_risk_eur ?? 0, locale)} ARR
                            </span>
                          )}
                          {feat.is_security_compliance && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#059669]/10 px-1.5 py-0.5 text-[#059669]">
                              <ShieldCheck className="h-3 w-3" />
                              {t('Sécurité', 'Security')}
                            </span>
                          )}
                          {inSprint && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-[#C50041]/10 px-1.5 py-0.5 font-mono text-[#C50041]">
                              <Sparkles className="h-2.5 w-2.5" />
                              Sprint
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenStory(feat.id);
                          }}
                          className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#C50041] hover:underline"
                        >
                          {hasStory ? t('Voir la US', 'View Story') : t('Générer US', 'Generate Story')}
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
