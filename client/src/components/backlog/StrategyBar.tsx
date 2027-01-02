import { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { FRAMEWORK_I18N, STRATEGY_I18N } from '../../i18n/messages';
import type { StrategyWeights } from '../../types/api';
import type {
  PrioritizationFramework,
  StrategyPreset,
} from '../../types/domain';
import { FRAMEWORKS, STRATEGY_PRESETS } from '../../utils/ui';

interface StrategyBarProps {
  activePreset: StrategyPreset;
  activeFramework: PrioritizationFramework;
  weights: StrategyWeights;
  isPrioritizing: boolean;
  explanationSummary: string | null;
  recommendedSprintPoints: number | null;
  sprintCapacity: number | null;
  onSelectPreset: (preset: StrategyPreset) => void;
  onSelectFramework: (framework: PrioritizationFramework) => void;
  onApplyWeights: (weights: StrategyWeights) => void;
}

const WEIGHT_FIELDS: Array<{ key: keyof StrategyWeights; fr: string; en: string }> = [
  { key: 'rice', fr: 'Portée & impact (RICE)', en: 'Reach & impact (RICE)' },
  { key: 'wsjf', fr: 'Coût du délai (WSJF)', en: 'Cost of Delay (WSJF)' },
  { key: 'decision_model', fr: 'Signal client récurrent', en: 'Recurring customer signal' },
  { key: 'arr_risk', fr: 'Revenu menacé (ARR)', en: 'Revenue at risk (ARR)' },
];

export function StrategyBar({
  activePreset,
  activeFramework,
  weights,
  isPrioritizing,
  explanationSummary,
  recommendedSprintPoints,
  sprintCapacity,
  onSelectPreset,
  onSelectFramework,
  onApplyWeights,
}: StrategyBarProps) {
  const { locale, t } = useI18n();
  const [showSliders, setShowSliders] = useState(false);
  const [draftWeights, setDraftWeights] = useState<StrategyWeights>(weights);

  function handlePresetClick(presetId: StrategyPreset) {
    const found = STRATEGY_PRESETS.find((p) => p.id === presetId);
    if (found) setDraftWeights(found.weights);
    onSelectPreset(presetId);
  }

  function handleSliderChange(key: keyof StrategyWeights, rawValue: number) {
    setDraftWeights((prev) => ({ ...prev, [key]: rawValue }));
  }

  return (
    <section className="po-card space-y-2.5 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-wide text-[#615C6B]">
            {t('Stratégie', 'Strategy')}
          </span>
          {STRATEGY_PRESETS.map((preset) => {
            const active = activePreset === preset.id;
            const localized = STRATEGY_I18N[locale][preset.id];
            return (
              <button
                key={preset.id}
                type="button"
                disabled={isPrioritizing}
                title={localized.subtitle}
                aria-pressed={active}
                onClick={() => handlePresetClick(preset.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-[#C50041] bg-[#FAE9F0] text-[#5E0028]'
                    : 'border-[#E8E1DA] bg-white text-[#1A1A1A] hover:border-[#D8CEC5] hover:bg-[#FFFCF9]'
                }`}
              >
                {active && <span className="h-1.5 w-1.5 rounded-full bg-[#C50041]" />}
                <span>{localized.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isPrioritizing && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#C50041]">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />
              {t('Recalcul en cours…', 'Recomputing…')}
            </span>
          )}

          <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#615C6B]">
            <span className="hidden sm:inline">{t('Tri :', 'Sort:')}</span>
            <select
              aria-label={t('Méthode de tri du backlog', 'Backlog prioritization framework')}
              value={activeFramework}
              onChange={(e) => onSelectFramework(e.target.value as PrioritizationFramework)}
              className="rounded-lg border border-[#E8E1DA] bg-[#FFFCF9] px-2.5 py-1 text-xs font-semibold text-[#1B0442] focus:border-[#C50041] focus:bg-white focus:outline-none"
            >
              {FRAMEWORKS.map((fw) => (
                <option key={fw.id} value={fw.id}>
                  {FRAMEWORK_I18N[locale][fw.id].label}
                </option>
              ))}
            </select>
          </label>

          {typeof recommendedSprintPoints === 'number' && typeof sprintCapacity === 'number' && (
            <span className="rounded-lg border border-[#059669]/25 bg-[#059669]/8 px-2 py-1 font-mono text-[11px] font-semibold text-[#059669] tabular-nums">
              Sprint {recommendedSprintPoints}/{sprintCapacity} pts
            </span>
          )}

          <button
            type="button"
            aria-expanded={showSliders}
            onClick={() => {
              setDraftWeights(weights);
              setShowSliders((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              showSliders
                ? 'border-[#C50041] bg-[#FAE9F0] text-[#5E0028]'
                : 'border-[#E8E1DA] bg-[#FFFCF9] text-[#1A1A1A] hover:border-[#D8CEC5]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#C50041]" />
            <span>{t('Pondérations', 'Weights')}</span>
            {showSliders ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {showSliders && (
        <div className="rounded-xl border border-[#E8E1DA] bg-[#FFFCF9]/90 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WEIGHT_FIELDS.map(({ key, fr, en }) => {
              const sliderId = `weight-slider-${key}`;
              const labelText = locale === 'en' ? en : fr;
              return (
                <div key={key} className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <label htmlFor={sliderId} className="font-medium text-[#1A1A1A]">
                      {labelText}
                    </label>
                    <span className="font-mono font-semibold text-[#C50041] tabular-nums">
                      {Math.round(draftWeights[key] * 100)}%
                    </span>
                  </div>
                  <input
                    id={sliderId}
                    type="range"
                    min={0}
                    max={0.7}
                    step={0.05}
                    aria-label={labelText}
                    value={draftWeights[key]}
                    onChange={(e) => handleSliderChange(key, Number(e.target.value))}
                    className="h-1.5 w-full accent-[#C50041]"
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2.5 flex justify-end">
            <button
              type="button"
              disabled={isPrioritizing}
              onClick={() => onApplyWeights(draftWeights)}
              className="rounded-lg bg-[#C50041] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#5E0028] disabled:opacity-50"
            >
              {t('Appliquer la pondération', 'Apply custom weights')}
            </button>
          </div>
        </div>
      )}

      {explanationSummary && (
        <div className="rounded-lg border border-[#C50041]/20 bg-[#C50041]/[0.04] px-3 py-1.5 text-[11px] text-[#1A1A1A]">
          <span className="font-semibold text-[#C50041]">
            {t('Synthèse d’arbitrage : ', 'Prioritization summary: ')}
          </span>
          {explanationSummary}
        </div>
      )}
    </section>
  );
}
