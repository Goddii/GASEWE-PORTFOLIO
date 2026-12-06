export const ROBOT_HEIGHT_PX = 140;
export const ROBOT_HEIGHT_MOBILE_PX = 90;
export const ROBOT_HEIGHT_PATROL_PX = 64; // Fits the compact chapter-header patrol lane.
// Medium-patrol ground speed in world units / s. On a 1080p viewport the
// ortho unit maps to ~195 px, so medium ≈ 225 px/s — a deliberate robot pace.
// The walk-clip timeScale is always set to the same multiplier, so step
// length and ground speed stay in lock (slide-free).
export const ROBOT_BASE_WALK_SPEED = 1.15;

// ---------- patrol frame (fixed hero band, constant size) ----------
// The patrol ground is a horizontal FEET line measured from the top of the
// active page sheet (the element tagged data-world-corner). The model origin is
// at its feet, so this value is the feet position, not the body midline.
// 148px puts the 140px body in the open hero band below the sticky header.
export const ROBOT_HERO_FEET_OFFSET_PX = 150;
export const ROBOT_HERO_FEET_OFFSET_MOBILE_PX = 112;
// Even after the page scrolls past, keep the body below the 64px sticky header.
export const ROBOT_GROUND_MIN_TOP_PX = 76;
// Patrol X bounds keep a 40px margin from the page/card edges.
export const ROBOT_PATROL_MARGIN_PX = 40;

// ---------- interaction thresholds (Phase D) ----------
export const ROBOT_CURSOR_NEAR_PX = 120;      // cursor approaches → attention
export const ROBOT_RESUME_AFTER_S = 6;        // cursor away for this long → back to patrol
export const ROBOT_CLICK_WINDOW_MS = 1500;    // triple-click window (1.5s)
export const ROBOT_CLICK_GAP_MAX_MS = 1500;   // reset after 1.5s of no clicks
export const ROBOT_EASTER_EGG_COOLDOWN_MS = 10000; // 10s cooldown
export const ROBOT_EASTER_EGG_LINES = [
  'Okay, you found it.',
  'Hire the developer, not the robot.',
  'Ship it.',
];
export const ROBOT_LONG_ABSENCE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const ROBOT_VISITOR_GREETINGS = {
  firstVisit: ['New file opened.'],
  returning: ['Welcome back.'],
  longAbsence: ['Long time no see. Welcome back.'],
  frequent: ['Back again.'],
};
export const ROBOT_CARD_POINT_S = 3.2;        // hover-card visit: walk + point + linger
export const ROBOT_CARD_VISIT_CHANCE = 0.5;   // hover-card: chance to walk over
export const ROBOT_TYPING_NOD_S = 0.4;        // nod envelope after each word
export const ROBOT_BUBBLE_S = 3.0;            // bubble lifetime (3s)
export const ROBOT_JUMP_BACK_HEIGHT = 0.13;   // world units for the click recoil hop
