import type { Transition, Variants } from 'motion/react';

export const LIQUID_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const LIQUID_SPRING: Transition = {
  type: 'spring',
  stiffness: 360,
  damping: 28,
  mass: 0.85,
};

export const LIQUID_SNAPPY_SPRING: Transition = {
  type: 'spring',
  stiffness: 460,
  damping: 30,
  mass: 0.7,
};

export const LIQUID_PAGE_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    y: 10,
    scale: 0.994,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.24,
      ease: LIQUID_EASE,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: 0.12,
      ease: LIQUID_EASE,
    },
  },
};

export const LIQUID_MODAL_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    scale: 0.93,
    y: 22,
    filter: 'blur(8px)',
  },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    filter: 'blur(0px)',
    transition: LIQUID_SPRING,
  },
  exit: {
    opacity: 0,
    scale: 0.95,
    y: 14,
    filter: 'blur(5px)',
    transition: { duration: 0.18, ease: LIQUID_EASE },
  },
};

export const LIQUID_DRAWER_VARIANTS: Variants = {
  initial: {
    x: '100%',
    opacity: 0.75,
  },
  animate: {
    x: 0,
    opacity: 1,
    transition: LIQUID_SPRING,
  },
  exit: {
    x: '100%',
    opacity: 0.75,
    transition: { duration: 0.22, ease: LIQUID_EASE },
  },
};

export const LIQUID_TOAST_VARIANTS: Variants = {
  initial: {
    opacity: 0,
    y: 16,
    scale: 0.92,
    filter: 'blur(6px)',
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    filter: 'blur(0px)',
    transition: LIQUID_SNAPPY_SPRING,
  },
  exit: {
    opacity: 0,
    y: 10,
    scale: 0.94,
    filter: 'blur(4px)',
    transition: { duration: 0.16, ease: LIQUID_EASE },
  },
};

export interface SpecularGlintOffset {
  xPx: number;
  yPx: number;
  tiltXDeg: number;
  tiltYDeg: number;
}

/**
 * Computes clamped compositor-friendly transform offsets for optical glass specular glint
 * given normalized pointer ratios [0..1] across a card's bounding box.
 */
export function computeSpecularGlint(
  ratioX: number,
  ratioY: number,
  maxShiftPx = 36,
  maxTiltDeg = 2.5
): SpecularGlintOffset {
  const clampedX = Math.max(0, Math.min(1, Number.isFinite(ratioX) ? ratioX : 0.5));
  const clampedY = Math.max(0, Math.min(1, Number.isFinite(ratioY) ? ratioY : 0.5));

  const centeredX = (clampedX - 0.5) * 2; // [-1..1]
  const centeredY = (clampedY - 0.5) * 2; // [-1..1]

  return {
    xPx: Number((centeredX * maxShiftPx).toFixed(2)),
    yPx: Number((centeredY * maxShiftPx).toFixed(2)),
    tiltXDeg: Number((-centeredY * maxTiltDeg).toFixed(2)),
    tiltYDeg: Number((centeredX * maxTiltDeg).toFixed(2)),
  };
}

export function getStaggerDelay(index: number, stepSeconds = 0.04, maxSeconds = 0.24): number {
  if (!Number.isFinite(index) || index <= 0) return 0;
  return Number(Math.min(index * stepSeconds, maxSeconds).toFixed(3));
}
