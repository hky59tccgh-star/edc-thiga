import type { TourStep } from './tourSteps';

export interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export const POPOVER_W = 400;
export const POPOVER_DEFAULT_H = 420;
export const MARGIN = 16;
const PAD = 8;

export function findVisibleTarget(selector: string): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const nodes = document.querySelectorAll<HTMLElement>(selector);
  for (const el of nodes) {
    const rect = el.getBoundingClientRect();
    if (rect.width >= 4 && rect.height >= 4) return el;
  }
  return null;
}

export function measureTarget(selector: string): SpotlightRect | null {
  if (typeof window === 'undefined') return null;
  const el = findVisibleTarget(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const top = Math.max(0, Math.round(rect.top - PAD));
  const left = Math.max(0, Math.round(rect.left - PAD));
  const right = Math.min(window.innerWidth, Math.round(rect.right + PAD));
  const bottom = Math.min(window.innerHeight, Math.round(rect.bottom + PAD));
  return { top, left, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export function sameRect(a: SpotlightRect | null, b: SpotlightRect | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height;
}

export function isEditableOrSliderTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
    return true;
  }
  return Boolean(target.closest('[role="slider"], [contenteditable="true"]'));
}

export function computePopoverPosition(
  rect: SpotlightRect | null,
  placement: TourStep['placement'],
  cardH: number,
): { top: number; left: number } {
  if (typeof window === 'undefined') return { top: 80, left: 24 };
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(POPOVER_W, vw - MARGIN * 2);
  const effectiveH = Math.min(Math.max(cardH, 260), vh - MARGIN * 2);

  if (!rect || vw < 768 || placement === 'center') {
    return {
      top: Math.max(MARGIN, Math.round((vh - effectiveH) / 2)),
      left: Math.max(MARGIN, Math.round((vw - cardW) / 2)),
    };
  }

  const gap = 14;
  let top: number;
  let left: number;

  if (placement === 'right' && rect.left + rect.width + gap + cardW + MARGIN <= vw) {
    left = rect.left + rect.width + gap;
    top = rect.top;
  } else if (placement === 'left' && rect.left - gap - cardW >= MARGIN) {
    left = rect.left - gap - cardW;
    top = rect.top;
  } else if (placement === 'top' && rect.top - gap - effectiveH >= MARGIN) {
    top = rect.top - gap - effectiveH;
    left = rect.left;
  } else if (rect.top + rect.height + gap + effectiveH <= vh - MARGIN) {
    top = rect.top + rect.height + gap;
    left = rect.left;
  } else if (rect.top - gap - effectiveH >= MARGIN) {
    top = rect.top - gap - effectiveH;
    left = rect.left;
  } else {
    top = Math.max(MARGIN, vh - effectiveH - MARGIN);
    left = Math.max(MARGIN, vw - cardW - MARGIN);
  }

  return {
    top: Math.min(Math.max(MARGIN, Math.round(top)), Math.max(MARGIN, vh - effectiveH - MARGIN)),
    left: Math.min(Math.max(MARGIN, Math.round(left)), Math.max(MARGIN, vw - cardW - MARGIN)),
  };
}
