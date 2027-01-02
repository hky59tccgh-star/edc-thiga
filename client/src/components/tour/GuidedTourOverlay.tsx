import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Globe,
  Lightbulb,
  Sparkles,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  MARGIN,
  POPOVER_DEFAULT_H,
  POPOVER_W,
  computePopoverPosition,
  findVisibleTarget,
  isEditableOrSliderTarget,
  measureTarget,
  sameRect,
  type SpotlightRect,
} from './tourGeometry';
import { GUIDED_TOUR_STEPS, pickTourText } from './tourSteps';

interface SpotlightState {
  stepId: string;
  rect: SpotlightRect | null;
}

interface GuidedTourOverlayProps {
  open: boolean;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function GuidedTourOverlay({
  open,
  stepIndex,
  onStepChange,
  onClose,
}: GuidedTourOverlayProps) {
  const { locale, setLocale, t } = useI18n();
  const [spotState, setSpotState] = useState<SpotlightState>({ stepId: '', rect: null });
  const [cardHeight, setCardHeight] = useState<number>(POPOVER_DEFAULT_H);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const safeIndex = Math.min(Math.max(0, stepIndex), GUIDED_TOUR_STEPS.length - 1);
  const step = GUIDED_TOUR_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === GUIDED_TOUR_STEPS.length - 1;

  // Effect 1: Modal focus entry & focus restoration on close
  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      dialogRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        prev.focus({ preventScroll: true });
      }
      previousFocusRef.current = null;
    };
  }, [open]);

  // Effect 2: External DOM spotlight tracking & scroll sync (isolated from callbacks)
  useEffect(() => {
    if (!open || !step) return;

    const updateMetrics = () => {
      const nextRect = measureTarget(step.targetSelector);
      setSpotState((prev) =>
        prev.stepId === step.id && sameRect(prev.rect, nextRect)
          ? prev
          : { stepId: step.id, rect: nextRect },
      );
      const measuredH = dialogRef.current?.getBoundingClientRect().height;
      if (measuredH && measuredH > 0) {
        const rounded = Math.ceil(measuredH);
        setCardHeight((prev) => (prev === rounded ? prev : rounded));
      }
    };

    const targetEl = findVisibleTarget(step.targetSelector);
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    }

    const frame = window.requestAnimationFrame(updateMetrics);
    const settleTimer = window.setTimeout(updateMetrics, 220);

    window.addEventListener('resize', updateMetrics);
    window.addEventListener('scroll', updateMetrics, true);

    let resizeObserver: ResizeObserver | null = null;
    if (targetEl && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(updateMetrics);
      resizeObserver.observe(targetEl);
    }

    let mutationObserver: MutationObserver | null = null;
    if (!targetEl && typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        const appeared = findVisibleTarget(step.targetSelector);
        if (appeared) {
          updateMetrics();
          mutationObserver?.disconnect();
        }
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(settleTimer);
      window.removeEventListener('resize', updateMetrics);
      window.removeEventListener('scroll', updateMetrics, true);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [open, step, locale]);

  // Effect 3: Keyboard navigation (Escape, ArrowLeft/Right with input guard) & Tab focus trap
  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey) {
          if (document.activeElement === first || document.activeElement === dialogRef.current) {
            event.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || isEditableOrSliderTarget(event.target)) {
        return;
      }

      if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (isLast) onClose();
        else onStepChange(safeIndex + 1);
      } else if (event.key === 'ArrowLeft' && !isFirst) {
        event.preventDefault();
        onStepChange(safeIndex - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, safeIndex, isFirst, isLast, onClose, onStepChange]);

  if (!open || !step) return null;

  const spot = spotState.stepId === step.id ? spotState.rect : null;
  const pos = computePopoverPosition(spot, step.placement, cardHeight);
  const progressPct = Math.round(((safeIndex + 1) / GUIDED_TOUR_STEPS.length) * 100);
  const titleText = pickTourText(step.title, locale);
  const descriptionText = pickTourText(step.description, locale);
  const badgeText = pickTourText(step.badge, locale);
  const tryItText = pickTourText(step.tryIt, locale);

  return (
    <div className="fixed inset-0 z-[70]" data-testid="guided-tour-overlay">
      {spot ? (
        <>
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed left-0 right-0 top-0 bg-[#1B0442]/55 backdrop-blur-[1px] transition-all duration-200"
            style={{ height: spot.top }}
          />
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed bottom-0 left-0 right-0 bg-[#1B0442]/55 backdrop-blur-[1px] transition-all duration-200"
            style={{ top: spot.top + spot.height }}
          />
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed left-0 bg-[#1B0442]/55 backdrop-blur-[1px] transition-all duration-200"
            style={{ top: spot.top, width: spot.left, height: spot.height }}
          />
          <div
            aria-hidden="true"
            onClick={onClose}
            className="fixed right-0 bg-[#1B0442]/55 backdrop-blur-[1px] transition-all duration-200"
            style={{
              top: spot.top,
              left: spot.left + spot.width,
              height: spot.height,
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none fixed rounded-xl border-2 border-[#C50041] shadow-[0_0_0_4px_rgba(197,0,65,0.22)] transition-all duration-200"
            style={{
              top: spot.top,
              left: spot.left,
              width: spot.width,
              height: spot.height,
            }}
          />
        </>
      ) : (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-[#1B0442]/55 backdrop-blur-[1.5px]"
        />
      )}

      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pulsepo-tour-title"
        aria-describedby="pulsepo-tour-desc"
        style={{
          top: pos.top,
          left: pos.left,
          width: `min(${POPOVER_W}px, calc(100vw - ${MARGIN * 2}px))`,
        }}
        className="fixed z-[75] max-h-[calc(100vh-32px)] overflow-y-auto rounded-2xl border border-[#D8CEC5] bg-white shadow-2xl outline-none transition-all duration-200"
      >
        <div className="flex items-center justify-between gap-2 border-b-2 border-[#C50041] bg-[#5E0028] px-4 py-2.5 text-[#FFFCF9]">
          <div className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-[#FDE5ED]" aria-hidden="true" />
            <span className="font-mono text-[11px] font-bold uppercase tracking-wider">
              {t('Visite guidée', 'Guided Tour')} · {safeIndex + 1}/{GUIDED_TOUR_STEPS.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              role="group"
              aria-label={t('Langue du tutoriel', 'Tour language')}
              className="inline-flex items-center rounded border border-white/25 bg-white/10 p-0.5 text-[10px]"
            >
              <Globe className="mx-1 h-2.5 w-2.5 text-white/75" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setLocale('fr')}
                aria-pressed={locale === 'fr'}
                className={`rounded px-1.5 py-0.5 font-mono font-semibold transition ${
                  locale === 'fr' ? 'bg-[#C50041] text-white' : 'text-white/75 hover:text-white'
                }`}
              >
                FR
              </button>
              <button
                type="button"
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
                className={`rounded px-1.5 py-0.5 font-mono font-semibold transition ${
                  locale === 'en' ? 'bg-[#C50041] text-white' : 'text-white/75 hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label={t('Fermer la visite guidée', 'Close guided tour')}
              className="rounded p-1 text-white/80 transition hover:bg-white/15 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={GUIDED_TOUR_STEPS.length}
          aria-valuenow={safeIndex + 1}
          aria-label={t('Progression de la visite guidée', 'Guided tour progress')}
          className="h-1 w-full bg-[#F7F3EF]"
        >
          <div
            className="h-full bg-[#C50041] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-full border border-[#E8E1DA] bg-[#F7F3EF] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#5E0028]">
              {badgeText}
            </span>
            {step.isAiStep && (
              <span
                data-testid="tour-ai-badge"
                className="inline-flex items-center gap-1 rounded-full bg-[#1B0442] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-white"
              >
                <Sparkles className="h-2.5 w-2.5 text-[#FDE5ED]" aria-hidden="true" />
                {t('Assistance IA', 'AI-Assisted')}
              </span>
            )}
          </div>

          <div>
            <h2
              id="pulsepo-tour-title"
              className="font-display text-base font-bold leading-snug text-[#1B0442]"
            >
              {titleText}
            </h2>
            <p id="pulsepo-tour-desc" className="mt-1.5 text-xs leading-relaxed text-[#4A4554]">
              {descriptionText}
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#F2C2D4] bg-[#FAE9F0]/60 px-3 py-2 text-[11px] leading-relaxed text-[#5E0028]">
            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C50041]" aria-hidden="true" />
            <span>{tryItText}</span>
          </div>

          <div
            role="group"
            className="flex items-center justify-between gap-2 pt-1"
            aria-label={t('Étapes de la visite', 'Tour steps')}
          >
            <div className="flex items-center gap-1.5">
              {GUIDED_TOUR_STEPS.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onStepChange(idx)}
                  aria-label={`${t('Étape', 'Step')} ${idx + 1}: ${pickTourText(item.title, locale)}`}
                  aria-current={idx === safeIndex ? 'step' : undefined}
                  className={`h-2 rounded-full transition-all ${
                    idx === safeIndex
                      ? 'w-5 bg-[#C50041]'
                      : idx < safeIndex
                        ? 'w-2 bg-[#5E0028]/60 hover:bg-[#5E0028]'
                        : 'w-2 bg-[#D8CEC5] hover:bg-[#737373]'
                  }`}
                />
              ))}
            </div>
            <span className="hidden font-mono text-[10px] text-[#737373] sm:inline">
              ← → · Esc
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[#E8E1DA] bg-[#FFFCF9] px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#615C6B] transition hover:text-[#1A1A1A]"
          >
            {t('Passer', 'Skip')}
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => onStepChange(safeIndex - 1)}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E8E1DA] bg-white px-3 text-xs font-semibold text-[#1B0442] transition hover:border-[#C50041]/40 hover:bg-[#FAE9F0]/40"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t('Précédent', 'Previous')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) onClose();
                else onStepChange(safeIndex + 1);
              }}
              className="font-display inline-flex h-8 items-center gap-1.5 rounded-md bg-[#C50041] px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#5E0028]"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('Terminer', 'Finish')}</span>
                </>
              ) : (
                <>
                  <span>{t('Suivant', 'Next')}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
