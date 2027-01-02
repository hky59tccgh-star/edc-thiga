import { Slider } from '@base-ui/react/slider';
import { Radar, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { cn } from '../../lib/cn';

function useSafeTranslate(): (fr: string, en: string) => string {
  try {
    return useI18n().t;
  } catch {
    return (fr: string) => fr;
  }
}

export interface AiSparkleBadgeProps {
  label: string;
  tone?: 'rose' | 'amber' | 'crimson';
  size?: 'xs' | 'sm';
  className?: string;
  title?: string;
}

/**
 * Purposeful AI Signifier (Thiga 2026 Policy):
 * Use ONLY on probabilistic AI-assisted insights, hypotheses, or generation actions.
 * NEVER use on deterministic calculations (RICE, MoSCoW %, ARR, antivirus scans).
 */
export function AiSparkleBadge({
  label,
  tone = 'rose',
  size = 'xs',
  className,
  title,
}: AiSparkleBadgeProps) {
  const toneClass =
    tone === 'amber'
      ? 'border-[#F59E0B]/40 bg-[#FFFBEB] text-[#B45309]'
      : tone === 'crimson'
        ? 'border-[#C50041]/35 bg-[#C50041] text-[#FFFCF9]'
        : 'border-[#5E0028]/20 bg-[#FAE9F0] text-[#5E0028]';

  const iconClass =
    tone === 'amber'
      ? 'text-[#B45309]'
      : tone === 'crimson'
        ? 'text-[#FFFCF9]'
        : 'text-[#C50041]';

  return (
    <span
      data-slot="ai-sparkle-badge"
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-semibold tracking-tight whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]',
        toneClass,
        className,
      )}
    >
      <Sparkles className={cn(size === 'sm' ? 'h-3 w-3' : 'h-2.5 w-2.5', 'shrink-0', iconClass)} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

/**
 * Two-Signifier Visual Grammar (Thiga 2026 Policy):
 * - `✨ AiSparkleBadge` (Rose / Amber / Crimson + Sparkles): probabilistic AI assistance,
 *   synthesis, hypotheses, or generation triggered for the PO.
 * - `ProactiveBadge` (Emerald / Danger + Radar or live pulsing dot): background proactive
 *   detection, anomaly surfacing, or guardrail triggered automatically without a PO prompt.
 * NEVER use `AiSparkleBadge` on deterministic math; NEVER use `Sparkles` inside `ProactiveBadge`.
 */
export interface ProactiveBadgeProps {
  label: string;
  pulse?: boolean;
  tone?: 'emerald' | 'danger';
  size?: 'xs' | 'sm';
  className?: string;
  title?: string;
}

export function ProactiveBadge({
  label,
  pulse = false,
  tone = 'emerald',
  size = 'xs',
  className,
  title,
}: ProactiveBadgeProps) {
  const isDanger = tone === 'danger';
  const toneClass = isDanger
    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
    : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]';
  const dotPingClass = isDanger ? 'bg-[#EF4444]' : 'bg-[#10B981]';
  const dotSolidClass = isDanger ? 'bg-[#DC2626]' : 'bg-[#059669]';
  const iconClass = isDanger ? 'text-[#DC2626]' : 'text-[#059669]';

  return (
    <span
      data-slot="proactive-badge"
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-tight whitespace-nowrap',
        size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-2 py-0.5 text-[10px]',
        toneClass,
        className,
      )}
    >
      {pulse ? (
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span
            className={cn(
              'absolute inline-flex h-full w-full animate-ping motion-reduce:animate-none rounded-full opacity-75',
              dotPingClass,
            )}
          />
          <span className={cn('relative inline-flex h-2 w-2 rounded-full', dotSolidClass)} />
        </span>
      ) : (
        <Radar
          className={cn(size === 'sm' ? 'h-3 w-3' : 'h-2.5 w-2.5', 'shrink-0', iconClass)}
          aria-hidden="true"
        />
      )}
      <span>{label}</span>
    </span>
  );
}

export interface SectionBadgeProps {
  children: ReactNode;
  tone?: 'sand' | 'emerald' | 'amber' | 'burgundy' | 'danger' | 'midnight';
  className?: string;
  title?: string;
}

export function SectionBadge({
  children,
  tone = 'sand',
  className,
  title,
}: SectionBadgeProps) {
  const toneClass =
    tone === 'emerald'
      ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]'
      : tone === 'amber'
        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]'
        : tone === 'burgundy'
          ? 'border-[#5E0028]/20 bg-[#FAE9F0] text-[#5E0028]'
          : tone === 'danger'
            ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
            : tone === 'midnight'
              ? 'border-[#1B0442]/20 bg-[#1B0442]/6 text-[#1B0442]'
              : 'border-[#E8E1DA] bg-[#F7F3EF] text-[#57534E]';

  return (
    <span
      data-slot="section-badge"
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        toneClass,
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface SurfaceCardProps {
  children: ReactNode;
  tone?: 'white' | 'ivory' | 'sand';
  interactive?: boolean;
  className?: string;
}

export function SurfaceCard({
  children,
  tone = 'white',
  interactive = false,
  className,
}: SurfaceCardProps) {
  const bg =
    tone === 'sand'
      ? 'bg-[#F7F3EF]'
      : tone === 'ivory'
        ? 'bg-[#FFFCF9]'
        : 'bg-white';

  return (
    <div
      data-slot="surface-card"
      className={cn(
        'rounded-2xl border border-[#E8E1DA] shadow-[0_1px_3px_rgba(27,4,66,0.04)]',
        bg,
        interactive && 'transition hover:border-[#C50041]/35 hover:shadow-[0_6px_18px_rgba(94,0,40,0.07)]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export interface CapacityGaugeProps {
  mustPoints: number;
  sprintCapacity: number;
  mustRatioPct: number;
  mustCapPct?: number;
  shouldPoints?: number;
  couldPoints?: number;
  projectedMustPct?: number | null;
  proposedDropTitle?: string | null;
  label?: string;
  compact?: boolean;
  className?: string;
}

/**
 * Deterministic MoSCoW 60% Must Capacity Gauge (ZERO AI sparkles).
 */
export function CapacityGauge({
  mustPoints,
  sprintCapacity,
  mustRatioPct,
  mustCapPct = 60,
  shouldPoints = 0,
  couldPoints = 0,
  projectedMustPct = null,
  proposedDropTitle = null,
  label,
  compact = false,
  className,
}: CapacityGaugeProps) {
  const t = useSafeTranslate();
  const effectiveLabel = label ?? t('Capacité MoSCoW · Règle 60 % Must', 'MoSCoW Capacity · 60% Must Rule');
  const safeCap = Math.max(1, sprintCapacity);
  const clampedMust = Math.min(100, Math.max(0, Math.round(mustRatioPct)));
  const overCap = mustRatioPct > mustCapPct;
  const showProactiveAlert = overCap || mustRatioPct >= 55;
  const withinCapWidth = Math.min(clampedMust, mustCapPct);
  const excessWidth = Math.max(0, clampedMust - mustCapPct);
  const shouldPct = Math.min(100 - clampedMust, Math.round((shouldPoints / safeCap) * 100));
  const couldPct = Math.min(
    100 - clampedMust - shouldPct,
    Math.round((couldPoints / safeCap) * 100),
  );
  const maxMustPts = Math.floor((safeCap * mustCapPct) / 100);

  return (
    <div
      data-slot="capacity-gauge"
      className={cn(
        'rounded-xl border bg-white',
        overCap ? 'border-[#FECACA]' : 'border-[#E8E1DA]',
        compact ? 'p-3' : 'p-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-display text-xs font-semibold text-[#1B0442]">{effectiveLabel}</span>
          <SectionBadge tone={overCap ? 'danger' : 'emerald'}>
            <span className="font-mono tabular-nums">
              Must {Math.round(mustRatioPct)}% ({mustPoints} / {safeCap} pts)
            </span>
          </SectionBadge>
          {showProactiveAlert && (
            <ProactiveBadge
              label={t('Alerte proactive', 'Proactive alert')}
              tone={overCap ? 'danger' : 'emerald'}
            />
          )}
        </div>

        <div className="flex items-center gap-2 text-[11px] font-medium">
          <span className="font-mono text-[#615C6B] tabular-nums">
            {t('Seuil :', 'Cap:')} {mustCapPct}% ({maxMustPts} pts)
          </span>
          {projectedMustPct !== null && (
            <span className="rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#047857] tabular-nums">
              {t('Après arbitrage :', 'After trade-off:')} {Math.round(projectedMustPct)}%
            </span>
          )}
        </div>
      </div>

      <div className="relative mt-2.5">
        <div
          role="progressbar"
          aria-label={effectiveLabel}
          aria-valuenow={Math.round(clampedMust)}
          aria-valuetext={`${Math.round(mustRatioPct)}% (${mustPoints}/${safeCap} pts)`}
          aria-valuemin={0}
          aria-valuemax={100}
          className="flex h-3 w-full overflow-hidden rounded-full bg-[#F7F3EF] ring-1 ring-inset ring-[#E8E1DA]"
        >
          <div
            className="h-full bg-[#5E0028] transition-all duration-300"
            style={{ width: `${withinCapWidth}%` }}
          />
          {excessWidth > 0 && (
            <div
              className="h-full bg-[#DC2626] transition-all duration-300"
              style={{ width: `${excessWidth}%` }}
            />
          )}
          {shouldPct > 0 && (
            <div
              className="h-full bg-[#D97706]/55 transition-all duration-300"
              style={{ width: `${shouldPct}%` }}
            />
          )}
          {couldPct > 0 && (
            <div
              className="h-full bg-[#D8CEC5] transition-all duration-300"
              style={{ width: `${couldPct}%` }}
            />
          )}
        </div>

        <div
          aria-hidden="true"
          style={{ left: `${mustCapPct}%` }}
          className="pointer-events-none absolute -top-1 bottom-[-4px] w-0.5 bg-[#1B0442]"
        />
      </div>

      {!compact && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-3 text-[#615C6B]">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#5E0028]" />
              Must ({mustPoints} pts)
            </span>
            {overCap && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#DC2626]">
                <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
                {t('Dépassement', 'Over cap')} (+{Math.max(1, mustPoints - maxMustPts)} pts)
              </span>
            )}
            {shouldPoints > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-[#D97706]/70" />
                Should ({shouldPoints} pts)
              </span>
            )}
          </div>

          {overCap && proposedDropTitle && (
            <span className="text-[11px] font-medium text-[#5E0028]">
              {t('Sortie suggérée :', 'Suggested drop:')}{' '}
              <strong className="font-semibold">{proposedDropTitle}</strong>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export interface BaseSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  ariaLabel: string;
  onValueChange: (next: number) => void;
  className?: string;
}

/**
 * Accessible What-If Slider built on @base-ui/react/slider (Base UI v1.0).
 */
export function BaseSlider({
  value,
  min,
  max,
  step = 1,
  ariaLabel,
  onValueChange,
  className,
}: BaseSliderProps) {
  return (
    <Slider.Root
      value={value}
      min={min}
      max={max}
      step={step}
      onValueChange={(val) => {
        const next = Array.isArray(val) ? val[0] : val;
        if (typeof next === 'number' && Number.isFinite(next)) {
          onValueChange(next);
        }
      }}
      className={cn('w-full touch-none select-none py-2', className)}
    >
      <Slider.Control className="relative flex w-full items-center">
        <Slider.Track className="relative h-2 w-full overflow-hidden rounded-full bg-[#E8E1DA]">
          <Slider.Indicator className="h-full rounded-full bg-[#C50041]" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={ariaLabel}
          className="h-4 w-4 rounded-full border-2 border-[#C50041] bg-white shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B0442]"
        />
      </Slider.Control>
    </Slider.Root>
  );
}
