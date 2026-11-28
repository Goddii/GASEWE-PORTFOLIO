/**
 * tokens.js — the single source of motion truth.
 *
 * Every duration, easing, distance, stagger and threshold used by the
 * dossier lives here. Components never hand-roll these numbers, so the
 * whole site keeps one physical "paper" feel and can be retuned in one place.
 */

export const EASE = {
  // fast out, long settle — the default for anything arriving
  outExpo: [0.16, 1, 0.3, 1],
  // slightly softer version for text and small chips
  outQuint: [0.22, 1, 0.36, 1],
  // symmetrical, for things that move through rather than arrive
  inOut: [0.65, 0, 0.35, 1],
  // accelerating exit — sheets being tucked back into the folder
  in: [0.4, 0, 1, 1],
};

export const DURATION = {
  instant: 0,
  quick: 0.16,
  base: 0.32,
  slow: 0.52,
  cinematic: 0.85,
};

export const STAGGER = {
  tight: 0.025,
  base: 0.055,
  loose: 0.085,
};

export const DISTANCE = {
  xs: 6,
  sm: 12,
  md: 22,
  lg: 40,
};

/** Physical weight of the dossier: heavier sheets move slower. */
export const SPRING = {
  sheet: { type: 'spring', stiffness: 260, damping: 30, mass: 0.9 },
  snap: { type: 'spring', stiffness: 380, damping: 30 },
  soft: { type: 'spring', stiffness: 160, damping: 24, mass: 1 },
};

/** Shared viewport defaults for scroll reveals. */
export const VIEWPORT = {
  once: true,
  amount: 0.15,
};

/** Standard rise-and-fade arrival, reduced-motion aware. */
export function revealTransition(reduced, { delay = 0, duration = DURATION.base } = {}) {
  if (reduced) return { duration: 0, delay: 0 };
  return { duration, delay, ease: EASE.outQuint };
}

/** Cards / sheets: a small lift plus scale, never a bounce. */
export function sheetTransition(reduced, { delay = 0 } = {}) {
  if (reduced) return { duration: 0, delay: 0 };
  return { ...SPRING.sheet, delay };
}
