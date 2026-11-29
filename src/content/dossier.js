/**
 * dossier.js — Single editable copy & structure config for Tab 01 (Dossier).
 * Edit strings here without touching React components.
 */

export const DOSSIER_COPY = {
  chapterLabel: 'CHAPTER 01 // EXECUTIVE DOSSIER',

  HEADLINE: 'Software, built with motion.',
  HEADLINE_ALTERNATES: [
    'Full-stack software, with a pulse.',
    'I build software people can feel.',
    "I build software that keeps working when the network, the data and the money don't.",
  ],

  SUBHEAD: [
    "I'm Godwin—a Nairobi-based full-stack engineer obsessed with creative systems, motion design, and WebGL. Armed with a background in branch operations and credit, I build resilient products from scratch: marketplaces, sports tracking engines, and the 1st-place AI pipeline from the 2026 Jitume Tech Challenge. Scroll down to see how I put ideas in motion.",
  ],

  STATUS_BAR: {
    statusBadge: 'OPEN NOW: INTERNSHIP / JUNIOR / CONTRACT',
  },

  FOUR_TILES: [
    {
      label: 'RECOGNITION',
      value: '1st place, Jitume Tech Challenge, 2026 (team)',
    },
    {
      label: 'BACKGROUND',
      value: '3+ years in branch operations and credit',
    },
    {
      label: 'SHIPPED',
      value: 'Live full-stack apps with auth, payments, databases and 3D',
    },
    {
      label: 'AVAILABILITY',
      value: 'Immediate: internship, junior or contract',
    },
  ],

  PRINCIPLE_LABEL: 'OPERATING PRINCIPLE',
  PRINCIPLE: 'Networks drop. Users do the unexpected. Data arrives wrong. I build for that first.',
  PRINCIPLE_ALTERNATE:
    'Networks drop. Webhooks arrive twice. Reconciliation errors cost real money. I design for that first.',

  CTAS: {
    primaryLabel: 'Open case files',
    secondaryLabel: 'Inspect credentials',
  },

  START_HERE_LABEL: 'START HERE',
  START_HERE: [
    {
      slug: 'the-exodus',
      name: 'The Exodus',
      note: 'Team that won 1st place',
    },
    {
      slug: 'yfixit',
      name: 'YFixIt',
      note: 'M-Pesa checkout, deployed',
    },
    {
      slug: 'pitchtrack',
      name: 'PitchTrack',
      note: 'JWT, role-based admin, Vercel + Render + Supabase',
    },
    {
      slug: 'shadow-sorceress',
      name: 'The Shadow Sorceress',
      note: 'Scroll-linked WebGL motion',
    },
  ],

  // EDIT ME: 2 or 3 verified numbers from my Spertrack/Smart Cash roles
  BRANCH_METRICS_LABEL: 'FIELD RESULTS',
  BRANCH_METRICS: [],
};

/**
 * Phase 2 — technology section.
 * Only these 14 chips show by default, grouped under three plain labels.
 * "Show all" reveals the rest of the chips that already live in
 * profileData.stackCategories. No proficiency levels are claimed.
 */
export const DOSSIER_TECH = {
  groups: [
    {
      label: 'Frontend and motion',
      skills: ['React', 'TypeScript', 'JavaScript', 'Three.js / React Three Fiber', 'GSAP'],
    },
    {
      label: 'Backend and data',
      skills: ['Python', 'Flask', 'SQLAlchemy', 'PostgreSQL', 'REST APIs'],
    },
    {
      label: 'Integrations and delivery',
      skills: ['JWT', 'M-Pesa Daraja', 'Docker', 'Git/GitHub'],
    },
  ],
  // Existing data chips that the 14 defaults above already represent.
  // Kept in the data, hidden from the expanded row so nothing is duplicated.
  representedInDefaults: [
    'JavaScript (ES6+)',
    'JWT Authentication',
    'Safaricom Daraja API',
    'M-Pesa STK Push',
  ],
  showAllLabel: 'Show all technologies',
  showLessLabel: 'Show essentials',
};
