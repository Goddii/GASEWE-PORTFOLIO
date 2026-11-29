/**
 * anomalyConfig.js — Central timing, physics, and copy configuration for
 * Round 4 Anomaly Scenarios (Scenario 1: Anomaly, Scenario 2: Found Bug).
 */

export const ANOMALY_SPAWN_DELAY_MS = [45000, 90000];
export const ANOMALY_MOBILE_SPAWN_DELAY_MS = [90000, 150000];
export const ANOMALY_SPOT_S = 0.6;
export const ANOMALY_CHASE_SPEED_MULT = 1.85;
export const ANOMALY_MISS_PX = 40;
export const ANOMALY_MAX_DODGE_S = 8.0;
export const ANOMALY_HIT_PAUSE_MS = 90;
export const ANOMALY_SHAKE_PX = 4;
export const ANOMALY_SHAKE_MS = 150;
export const ANOMALY_SPARK_COUNT = 40;
export const ANOMALY_MOBILE_SPARK_COUNT = 20;
export const ANOMALY_CURSOR_FLEE_PX = 100;
export const ANOMALY_TAG_CLEAR_S = 1.5;

export const ANOMALY_AFTERMATH_LINES = [
  'Patched.',
  'One less bug.',
  'Back on patrol.',
];

// Scenario 2 — "Found Bug" (Case Files tab only)
export const BUG_HOVER_DELAY_MS = 1500;
export const BUG_CHANCE = 0.25;
export const BUG_COOLDOWN_MS = 60000;
export const BUG_POINT_HOLD_S = 1.5;
export const BUG_PANEL_HOLD_S = 4.0;

/**
 * Per-project "Fixed in production" messages keyed by project slug.
 * EDIT ME with real production bug-fix notes for each case study.
 * Projects omitted or empty will be skipped for Scenario 2.
 */
export const BUG_FIXED_MESSAGES = {
  'the-exodus': 'EDIT ME — Fixed in production: brief parser schema edge case on empty transcripts.',
  vyloc: 'EDIT ME — Fixed in production: duplicate Daraja STK callbacks handled idempotently.',
  yfixit: 'EDIT ME — Fixed in production: checkout order state race condition resolved.',
  dai: 'EDIT ME — Fixed in production: IndexedDB offline sync queue retry backoff.',
  sokomtaani: 'EDIT ME — Fixed in production: FIFO batch costing rounding on partial units.',
  pitchtrack: 'EDIT ME — Fixed in production: radar chart scale clamp on sparse metrics.',
  'shadow-sorceress': 'EDIT ME — Fixed in production: ScrollTrigger cleanup on rapid route exit.',
  'yetu-housing': 'EDIT ME — Fixed in production: listing gallery aspect-ratio shift on load.',
  digiarts: 'EDIT ME — Fixed in production: Stripe webhook signature verification raw body.',
  'jacket-masters': 'EDIT ME — Fixed in production: colour swatch state sync with active slide.',
  'workout-api': 'EDIT ME — Fixed in production: token expiry refresh race under concurrent requests.',
};
