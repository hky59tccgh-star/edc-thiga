import type { ReactNode } from 'react';
import { Search, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type {
  CompiledFilterResult,
  PredicateChip,
  ProactiveFilterSuggestion,
} from '../../genui/filter_schema';
import { useI18n } from '../../i18n/I18nContext';
import { AiSparkleBadge, SurfaceCard } from './primitives';

interface SmartFilterBarProps<TPredicate> {
  placeholder: string;
  suggestions: Array<ProactiveFilterSuggestion<TPredicate>>;
  activeSuggestionId: string | null;
  activeChips: PredicateChip[];
  parseQuery: (nl: string) => CompiledFilterResult<TPredicate>;
  onSelectSuggestion: (suggestion: ProactiveFilterSuggestion<TPredicate> | null) => void;
  onApplyCompiled: (result: CompiledFilterResult<TPredicate>) => void;
  onClear: () => void;
  inputValue?: string;
  onInputChange?: (value: string) => void;
  resultCountLabel?: string;
  footer?: ReactNode;
}

/**
 * Thiga 2026 AI Smart Filter Bar:
 * - Single Sparkles icon on the AI filter badge only.
 * - Deterministic counts, Apply CTA, suggestion pills, and predicate chips carry ZERO sparkles.
 */
export function SmartFilterBar<TPredicate>({
  placeholder,
  suggestions,
  activeSuggestionId,
  activeChips,
  parseQuery,
  onSelectSuggestion,
  onApplyCompiled,
  onClear,
  inputValue,
  onInputChange,
  resultCountLabel,
  footer,
}: SmartFilterBarProps<TPredicate>) {
  const { t } = useI18n();
  const [internalInput, setInternalInput] = useState('');
  const [noMatchHint, setNoMatchHint] = useState(false);
  const nlInput = inputValue !== undefined ? inputValue : internalInput;

  function setInput(next: string) {
    if (inputValue === undefined) setInternalInput(next);
    onInputChange?.(next);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = nlInput.trim();
    if (!trimmed) {
      onClear();
      setNoMatchHint(false);
      return;
    }
    const compiled = parseQuery(trimmed);
    if (!compiled.matched) {
      if (!onInputChange) setNoMatchHint(true);
      return;
    }
    setNoMatchHint(false);
    if (inputValue === undefined) setInternalInput('');
    onApplyCompiled(compiled);
  }

  function handleClearAll() {
    setInput('');
    setNoMatchHint(false);
    onClear();
  }

  return (
    <SurfaceCard tone="ivory" className="space-y-2.5 p-3.5">
      {/* Row 1: Unified Instant Search + AI Smart Filter Input */}
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        <AiSparkleBadge label={t('Filtres IA', 'AI Filters')} tone="rose" size="sm" />

        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#737373]"
            aria-hidden="true"
          />
          <input
            type="text"
            value={nlInput}
            onChange={(e) => {
              setInput(e.target.value);
              if (noMatchHint) setNoMatchHint(false);
            }}
            aria-label={t('Filtre en langage naturel', 'Natural language filter')}
            placeholder={placeholder}
            className="w-full rounded-lg border border-[#E8E1DA] bg-white py-1.5 pl-8 pr-3 text-xs text-[#1A1A1A] placeholder:text-[#737373] focus:border-[#C50041] focus:outline-none"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#5E0028] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#C50041]"
        >
          <span>{t('Appliquer', 'Apply')}</span>
        </button>

        {resultCountLabel && (
          <span
            data-slot="deterministic-filter-count"
            className="ml-auto rounded-full border border-[#E8E1DA] bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#1B0442] tabular-nums"
          >
            {resultCountLabel}
          </span>
        )}
      </form>

      {noMatchHint && (
        <p role="status" className="text-[11px] text-[#B45309]">
          {t(
            'Aucun critère reconnu — essayez un segment, un seuil ARR (ex. > 50 k€) ou un mot-clé.',
            'No criterion recognized — try a segment, ARR threshold (e.g. > €50k), or keyword.',
          )}
        </p>
      )}

      {/* Row 2: Proactive Suggestion Pills (sparkle-free) */}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#615C6B]">
            {t('Suggestions :', 'Suggestions:')}
          </span>
          {suggestions.map((item) => {
            const isActive = activeSuggestionId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setNoMatchHint(false);
                  setInput('');
                  onSelectSuggestion(isActive ? null : item);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                  isActive
                    ? 'border-[#C50041] bg-[#FAE9F0] text-[#5E0028]'
                    : 'border-[#E8E1DA] bg-white text-[#1B0442] hover:border-[#C50041]/45 hover:bg-[#FAE9F0]/45'
                }`}
              >
                <span>{item.label}</span>
                <span
                  data-slot="suggestion-count"
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold tabular-nums ${
                    isActive
                      ? 'bg-[#C50041] text-white'
                      : 'bg-[#F7F3EF] text-[#57534E]'
                  }`}
                >
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Row 3: Compiled Verified AI Predicate Chips */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E1DA]/80 pt-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {activeChips.map((chip) => (
              <span
                key={`${chip.key}-${chip.label}`}
                data-slot="compiled-predicate-chip"
                className="inline-flex items-center rounded-md border border-[#5E0028]/20 bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5E0028]"
              >
                {chip.label}
              </span>
            ))}
            <button
              type="button"
              onClick={handleClearAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-[#C50041] hover:bg-[#FAE9F0]"
            >
              <X className="h-3 w-3" />
              {t('Effacer', 'Clear')}
            </button>
          </div>

          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[#047857]">
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            {t('Filtre IA vérifié', 'Verified AI filter')}
          </span>
        </div>
      )}

      {footer && (
        <div className="border-t border-[#E8E1DA]/80 pt-2.5">
          {footer}
        </div>
      )}
    </SurfaceCard>
  );
}
