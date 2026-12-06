import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { profileData, caseFiles } from '../../data/portfolioData';
import { DOSSIER_COPY, DOSSIER_TECH } from '../../content/dossier';
import Reveal from '../Reveal';
import { DURATION, EASE, STAGGER } from '../../motion/tokens';

/**
 * DossierPage.jsx — Chapter 01
 * Expansive Physical Dossier Page: Executive summary, developer positioning,
 * live telemetry strip, interactive stack filter pills, and navigation triggers.
 * Styled in dark slate (#0c0f12 / #14181f) + technical cyan (#00f0ff).
 */
export default function DossierPage({ onNavigate, motionOff = false }) {
  const [showAllTech, setShowAllTech] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  // Reduced motion or the header MOTION toggle: render final state, no animation.
  const reduced = prefersReducedMotion || motionOff;

  const startHereItems = DOSSIER_COPY.START_HERE.filter((item) =>
    caseFiles.some((c) => c.slug === item.slug)
  );

  const headlineWords = DOSSIER_COPY.HEADLINE.split(' ');

  // Chips shown under "Show all": everything already in the data that the
  // 14 default chips do not already represent.
  const featuredSkills = new Set(DOSSIER_TECH.groups.flatMap((group) => group.skills));
  const allDataSkills = [
    ...new Set(
      profileData.stackCategories.filter((c) => c.skills).flatMap((c) => c.skills)
    ),
  ];
  const extraSkills = allDataSkills.filter(
    (skill) =>
      !featuredSkills.has(skill) &&
      !DOSSIER_TECH.representedInDefaults.includes(skill)
  );

  return (
    <div className="space-y-8 sm:space-y-12 w-full">
      {/* Physical Sheet Header Stamping */}
      <div className="world-patrol-band flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-white/[0.08] font-mono text-xs font-medium text-slate-400">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
          <span className="text-cyan-300 font-semibold tracking-wider uppercase">
            {DOSSIER_COPY.chapterLabel}
          </span>
        </div>
        <div className="tracking-widest uppercase text-slate-500">
          DOCUMENT SPECIFICATION // GASEWE-2026-SYS
        </div>
        <div className="world-patrol-lane" data-world-patrol="dossier" aria-hidden="true" />
      </div>

      {/* Full-Width Telemetry Strip */}
      <Reveal>
      <div className="p-4 sm:p-5 rounded-xl bg-[#101419]/90 border border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-xs font-mono shadow-md">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-400 shadow-[0_0_8px_#00f0ff]"></span>
          </span>
          <span className="text-slate-300">
            <strong className="text-white">SYSTEM STATUS:</strong> {profileData.status}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-slate-400">
          <span>
            <strong className="text-slate-300">LOCATION:</strong> {profileData.location}
          </span>
          <span className="text-slate-700">|</span>
          <span>
            <strong className="text-slate-300">TIMEZONE:</strong> {profileData.timezone}
          </span>
          <span className="text-slate-700">|</span>
          <span className="text-cyan-400 font-medium">
            {DOSSIER_COPY.STATUS_BAR.statusBadge}
          </span>
        </div>
      </div>
      </Reveal>

      {/* Main Positioning & Executive Narrative (Expansive 12-Column Grid) */}
      <Reveal>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-7 space-y-6">
          <motion.h1
            data-guide="hero-heading"
            data-guide-text={DOSSIER_COPY.HEADLINE}
            initial={reduced ? 'visible' : 'hidden'}
            animate="visible"
            variants={{
              hidden: {},
              visible: {
                transition: {
                  staggerChildren: reduced ? 0 : 0.025,
                  delayChildren: reduced ? 0 : 0.05,
                },
              },
            }}
            className="font-display text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-[1.16]"
          >
            {headlineWords.map((word, i) => (
              <span
                key={`${word}-${i}`}
                className="inline-block overflow-hidden align-bottom pb-1 -mb-1"
              >
                <motion.span
                  className="inline-block"
                  variants={{
                    hidden: { y: '110%' },
                    visible: {
                      y: 0,
                      transition: { duration: reduced ? 0 : 0.3, ease: EASE.outExpo },
                    },
                  }}
                >
                  {i < headlineWords.length - 1 ? `${word}\u00A0` : word}
                </motion.span>
              </span>
            ))}
          </motion.h1>

          <div className="space-y-3 max-w-5xl">
            {DOSSIER_COPY.SUBHEAD.map((para, i) => (
              <p key={i} className="text-slate-300 text-base sm:text-lg lg:text-xl leading-relaxed font-normal">
                {para}
              </p>
            ))}
          </div>

          <div
            data-guide="philosophy"
            data-guide-text={DOSSIER_COPY.PRINCIPLE}
            className="p-5 sm:p-6 rounded-xl bg-[#101419] border-l-2 border-cyan-400 border-r border-t border-b border-white/[0.06] text-sm sm:text-base text-slate-300 leading-relaxed shadow-inner space-y-1.5"
          >
            <div className="font-mono text-[10px] tracking-[0.2em] text-cyan-400 uppercase">
              {DOSSIER_COPY.PRINCIPLE_LABEL}
            </div>
            <p className="italic">"{DOSSIER_COPY.PRINCIPLE}"</p>
          </div>

          {DOSSIER_COPY.BRANCH_METRICS.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-slate-400">
              <span className="text-cyan-400 uppercase tracking-wider">{DOSSIER_COPY.BRANCH_METRICS_LABEL}:</span>
              {DOSSIER_COPY.BRANCH_METRICS.map((item, idx) => (
                <span key={idx}>{item}</span>
              ))}
            </div>
          )}

          {/* Direct Physical Navigation Triggers to other pages */}
          <div className="flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              data-guide="cta-casefiles"
              data-guide-text={`${DOSSIER_COPY.CTAS.primaryLabel} (${caseFiles.length})`}
              onClick={() => onNavigate('casefiles')}
              className="min-h-11 px-6 py-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs sm:text-sm font-bold tracking-wider uppercase transition-all duration-150 flex items-center gap-2.5 shadow-[0_0_25px_rgba(0,240,255,0.3)] cursor-pointer"
            >
              <span>{DOSSIER_COPY.CTAS.primaryLabel} ({caseFiles.length})</span>
              <span aria-hidden="true">→</span>
            </button>

            <button
              type="button"
              data-guide="cta-credentials"
              data-guide-text={`${DOSSIER_COPY.CTAS.secondaryLabel} (${profileData.credentials.length})`}
              onClick={() => onNavigate('credentials')}
              className="min-h-11 px-6 py-3 rounded-lg bg-slate-800/90 hover:bg-slate-700/90 border border-white/10 hover:border-cyan-400/40 text-slate-200 font-mono text-xs sm:text-sm font-medium tracking-wider uppercase transition-all duration-150 flex items-center gap-2.5 cursor-pointer"
            >
              <span>{DOSSIER_COPY.CTAS.secondaryLabel} ({profileData.credentials.length})</span>
              <span aria-hidden="true">↗</span>
            </button>
          </div>

          {/* START HERE Strip */}
          {startHereItems.length > 0 && (
            <div className="pt-2 space-y-2.5">
              <div className="font-mono text-[10px] tracking-[0.2em] text-slate-400 uppercase">
                {DOSSIER_COPY.START_HERE_LABEL}
              </div>
              <motion.div
                initial={reduced ? false : 'hidden'}
                whileInView="visible"
                viewport={{ once: true, amount: 0.3 }}
                variants={{
                  hidden: {},
                  visible: {
                    transition: {
                      staggerChildren: reduced ? 0 : 0.05,
                      delayChildren: reduced ? 0 : 0.25,
                    },
                  },
                }}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {startHereItems.map((item) => (
                  <motion.button
                    key={item.slug}
                    type="button"
                    onClick={() => onNavigate('casefiles', item.slug)}
                    variants={{
                      hidden: { opacity: 0, y: reduced ? 0 : 14 },
                      visible: {
                        opacity: 1,
                        y: 0,
                        transition: { duration: reduced ? 0 : DURATION.base, ease: EASE.outQuint },
                      },
                    }}
                    className="group text-left p-3 rounded-lg bg-[#101419]/90 hover:bg-[#141a21] border border-white/[0.08] hover:border-cyan-400/45 transition-all duration-150 cursor-pointer flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-display text-xs sm:text-sm font-semibold text-white group-hover:text-cyan-300 transition-colors truncate">
                        {item.name}
                      </div>
                      <div className="font-mono text-[10px] text-slate-400 leading-snug mt-0.5">
                        {item.note}
                      </div>
                    </div>
                    <span className="font-mono text-xs text-cyan-400/70 group-hover:text-cyan-300 group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true">
                      →
                    </span>
                  </motion.button>
                ))}
              </motion.div>
            </div>
          )}
        </div>

        {/* Living field unit + quantitative milestone cards */}
        <div className="lg:col-span-5 space-y-3.5">
          <motion.div
            initial={reduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduced
                ? { duration: 0 }
                : { duration: DURATION.slow, ease: EASE.outQuint, delay: 0.18 }
            }
          >
            <div className="world-anchor world-anchor--dossier" data-world-anchor="dossier" aria-hidden="true">
              <span className="world-anchor__label">FIELD UNIT // ON STATION 01</span>
              <span className="world-anchor__meta">ORBITAL FRAME</span>
            </div>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DOSSIER_COPY.FOUR_TILES.map((m, idx) => (
              <motion.div
                key={idx}
                initial={reduced ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={
                  reduced
                    ? { duration: 0 }
                    : { duration: DURATION.base, ease: EASE.outQuint, delay: idx * STAGGER.base }
                }
                className="p-3.5 rounded-lg bg-[#101419]/90 border border-white/[0.07] hover:border-cyan-400/40 transition-colors shadow-md"
              >
                <span className="block font-mono text-[9px] tracking-[0.16em] text-slate-400 uppercase mb-1.5">
                  {m.label}
                </span>
                <span className="block font-display text-sm font-bold text-slate-100 leading-snug">
                  {m.value}
                </span>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
      </Reveal>

      {/* Interactive Capabilities & Stack Pills */}
      <Reveal>
      <div className="space-y-5 pt-8 border-t border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2
              data-guide="capabilities-heading"
              data-guide-text="Technical capabilities and system invariants."
              className="font-display text-2xl font-bold text-white"
            >
              Technical Capabilities &amp; System Invariants
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Grouped by layer — expand for the full list
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAllTech((open) => !open)}
            aria-expanded={showAllTech}
            aria-controls="dossier-tech-extra"
            className="self-start sm:self-auto min-h-11 px-4 py-2 rounded-lg bg-[#0e1217] hover:bg-[#141a21] border border-white/[0.08] hover:border-cyan-400/40 text-xs font-mono tracking-wider text-slate-300 hover:text-cyan-300 transition-colors duration-150 cursor-pointer"
          >
            {showAllTech ? DOSSIER_TECH.showLessLabel : DOSSIER_TECH.showAllLabel}
          </button>
        </div>

        {/* Three grouped rows of default chips (14 total) */}
        <div className="space-y-3 pt-1">
          {DOSSIER_TECH.groups.map((group) => (
            <div key={group.label} className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4">
              <div className="sm:w-44 sm:shrink-0 pt-1.5 font-mono text-[10px] tracking-[0.16em] text-slate-400 uppercase">
                {group.label}
              </div>
              <div className="flex flex-wrap gap-2">
                {group.skills.map((skill) => (
                  <span
                    key={skill}
                    className="px-3.5 py-2 rounded-lg bg-[#161c24] border border-white/[0.08] hover:border-cyan-400/50 text-xs font-mono text-slate-200 flex items-center gap-2 group transition-colors shadow-sm"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400/60 group-hover:bg-cyan-400 shadow-[0_0_6px_#00f0ff]" aria-hidden="true" />
                    <span>{skill}</span>
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Remaining chips revealed by "Show all" */}
        <AnimatePresence initial={false}>
          {showAllTech && extraSkills.length > 0 && (
            <motion.div
              id="dossier-tech-extra"
              initial={reduced ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{
                duration: reduced ? 0 : DURATION.base,
                ease: EASE.outQuint,
              }}
              className="overflow-hidden"
            >
              <div className="flex flex-wrap gap-2.5 pt-1 sm:pl-48">
                {extraSkills.map((skill) => (
                  <span
                    key={skill}
                    className="px-3.5 py-2 rounded-lg bg-[#161c24] border border-white/[0.08] hover:border-cyan-400/50 text-xs font-mono text-slate-200 flex items-center gap-2 group transition-colors shadow-sm"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500/70 group-hover:bg-cyan-400 shadow-[0_0_6px_#00f0ff]" aria-hidden="true" />
                    <span>{skill}</span>
                  </span>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </Reveal>
    </div>
  );
}
