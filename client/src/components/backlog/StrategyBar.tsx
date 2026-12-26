import { useState } from 'react';
import { ChevronDown, ChevronUp, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { FRAMEWORK_I18N, STRATEGY_I18N } from '../../i18n/messages';
import type { StrategyWeights } from '../../types/api';
import type {
  PipelineTrace,
  PrioritizationFramework,
  StrategyPreset,
} from '../../types/domain';
import { FRAMEWORKS, STRATEGY_PRESETS } from '../../utils/ui';
import { TraceBar } from '../common/Badges';

interface StrategyBarProps {
  activePreset: StrategyPreset;
  activeFramework: PrioritizationFramework;
  weights: StrategyWeights;
  isPrioritizing: boolean;
  explanationSummary: string | null;
  recommendedSprintPoints: number | null;
  sprintCapacity: number | null;
  trace: PipelineTrace | null;
  onSelectPreset: (preset: StrategyPreset) => void;
  onSelectFramework: (framework: PrioritizationFramework) => void;
  onApplyWeights: (weights: StrategyWeights) => void;
}

const WEIGHT_FIELDS: Array<{ key: keyof StrategyWeights; fr: string; en: string }> = [
  { key: 'rice', fr: 'RICE (Volume / Effort)', en: 'RICE (Reach / Effort)' },
  { key: 'wsjf', fr: 'WSJF (Cost of Delay)', en: 'WSJF (Cost of Delay)' },
  { key: 'decision_model', fr: 'System-1 Decision', en: 'System-1 Decision' },
  { key: 'arr_risk', fr: 'ARR à risque', en: 'ARR at risk' },
];

export function StrategyBar({
  activePreset,
  activeFramework,
  weights,
  isPrioritizing,
  explanationSummary,
  recommendedSprintPoints,
  sprintCapacity,
  trace,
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
    <section className="po-card space-y-3.5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wide text-[#18181B]">
            {t('Simulation What-If · Arbitrage Stratégique', 'What-If Simulation · Strategic Trade-Offs')}
          </h2>
          <p className="text-[11px] text-[#71717A]">
            {t(
              'Recalculez instantanément RICE, WSJF, MoSCoW et l’ordre du backlog (Tier 0 déterministe · 0 $)',
              'Instantly recompute RICE, WSJF, MoSCoW, and backlog order (Tier 0 deterministic · $0)',
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {typeof recommendedSprintPoints === 'number' && typeof sprintCapacity === 'number' && (
            <span className="rounded-lg border border-[#059669]/25 bg-[#059669]/8 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#059669] tabular-nums">
              {t('Sprint conseillé :', 'Recommended sprint:')} {recommendedSprintPoints}/{sprintCapacity} pts
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setDraftWeights(weights);
              setShowSliders((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-[#F8F7F4] px-3 py-1.5 text-xs font-medium text-[#18181B] transition hover:border-[#D4CFC5]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#3730A3]" />
            {t('Pondérations fines', 'Fine-tune weights')}
            {showSliders ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {STRATEGY_PRESETS.map((preset) => {
          const active = activePreset === preset.id;
          const localized = STRATEGY_I18N[locale][preset.id];
          return (
            <button
              key={preset.id}
              type="button"
              disabled={isPrioritizing}
              onClick={() => handlePresetClick(preset.id)}
              className={`rounded-xl border p-3 text-left transition ${
                active
                  ? 'border-[#3730A3] bg-[#3730A3]/7 shadow-xs'
                  : 'border-[#E5E2DC] bg-white hover:border-[#D4CFC5] hover:bg-[#F8F7F4]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-xs font-semibold ${
                    active ? 'text-[#3730A3]' : 'text-[#18181B]'
                  }`}
                >
                  {localized.label}
                </span>
                {active && <span className="h-2 w-2 rounded-full bg-[#3730A3]" />}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#52525B]">{localized.subtitle}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5E2DC]/80 pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-[#71717A]">{t('Vue / Tri :', 'View / Sort:')}</span>
          {FRAMEWORKS.map((fw) => {
            const active = activeFramework === fw.id;
            const localizedFw = FRAMEWORK_I18N[locale][fw.id];
            return (
              <button
                key={fw.id}
                type="button"
                title={localizedFw.hint}
                onClick={() => onSelectFramework(fw.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? 'border-[#3730A3] bg-[#3730A3] text-white'
                    : 'border-[#E5E2DC] bg-[#F8F7F4] text-[#52525B] hover:border-[#D4CFC5] hover:text-[#18181B]'
                }`}
              >
                {localizedFw.label}
              </button>
            );
          })}
        </div>

        {isPrioritizing && (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#3730A3]">
            <Sparkles className="h-3.5 w-3.5 animate-pulse" />
            {t('Recalcul en cours…', 'Recomputing…')}
          </span>
        )}
      </div>

      {showSliders && (
        <div className="rounded-xl border border-[#E5E2DC] bg-[#F8F7F4]/80 p-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {WEIGHT_FIELDS.map(({ key, fr, en }) => (
              <div key={key} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#18181B]">{locale === 'en' ? en : fr}</span>
                  <span className="font-mono font-semibold text-[#3730A3] tabular-nums">
                    {Math.round(draftWeights[key] * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.7}
                  step={0.05}
                  value={draftWeights[key]}
                  onChange={(e) => handleSliderChange(key, Number(e.target.value))}
                  className="h-1.5 w-full accent-[#3730A3]"
                />
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={isPrioritizing}
              onClick={() => onApplyWeights(draftWeights)}
              className="rounded-lg bg-[#3730A3] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4338CA] disabled:opacity-50"
            >
              {t('Appliquer la pondération personnalisée', 'Apply custom weights')}
            </button>
          </div>
        </div>
      )}

      {explanationSummary && (
        <div className="rounded-lg border border-[#3730A3]/20 bg-[#3730A3]/[0.04] px-3 py-2 text-xs text-[#18181B]">
          <span className="font-semibold text-[#3730A3]">
            {t('Synthèse d’arbitrage : ', 'Prioritization summary: ')}
          </span>
          {explanationSummary}
        </div>
      )}

      {trace && <TraceBar trace={trace} />}
    </section>
  );
}
