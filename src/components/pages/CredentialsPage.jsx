import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { profileData } from '../../data/portfolioData';
import Reveal from '../Reveal';
import { DURATION, EASE, STAGGER } from '../../motion/tokens';
import world from '../../world/worldStore';

/**
 * CredentialsPage.jsx — Chapter 03
 * Physical Dossier Page: Expandable experience/education/hackathon milestones,
 * print action, and clean PDF export.
 */
export default function CredentialsPage() {
  const [expandedIndex, setExpandedIndex] = useState(0); // first item expanded by default
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [verifiedIndex, setVerifiedIndex] = useState(null);
  const prefersReducedMotion = useReducedMotion();

  const toggleExpand = (index) => {
    setExpandedIndex(expandedIndex === index ? -1 : index);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-10 w-full">
      {/* Physical Sheet Header */}
      <div className="world-patrol-band flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-white/[0.08] font-mono text-xs font-medium text-slate-400">
        <div className="flex items-center gap-2.5">
          <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#00f0ff]" />
          <span className="text-cyan-300 font-semibold tracking-wider uppercase">
            CHAPTER 03 // OFFICIAL CREDENTIALS
          </span>
        </div>
        <div className="tracking-widest uppercase text-slate-500">
          DOCUMENT RECORD // VERIFIED TRAJECTORY
        </div>
        <div className="world-patrol-lane" data-world-patrol="credentials" aria-hidden="true" />
      </div>

      {/* Header with Title, PDF / Print Actions and records keeper */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div>
            <h2
              data-guide="credentials-heading"
              data-guide-text="Verified track record and technical education."
              className="font-display text-2xl sm:text-3xl font-bold text-white"
            >
              Engineering Milestones &amp; Academic Background
            </h2>
            <p className="text-xs font-mono text-slate-400 mt-1">
              Official operational track record, hackathon honors, and verified technical education
            </p>
          </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handlePrint}
            className="min-h-11 px-3.5 py-2 rounded-md bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 text-xs font-mono text-slate-300 hover:text-white transition-all flex items-center gap-1.5"
            title="Print Credentials Sheet"
          >
            <span>Print Sheet</span>
            <span>⎙</span>
          </button>

          <a
            href={profileData.cvPath}
            download
            className="min-h-11 px-4 py-2 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-mono text-xs font-semibold tracking-wider uppercase transition-all duration-150 flex items-center gap-2 shadow-[0_0_15px_rgba(0,240,255,0.25)]"
          >
            <span>Download CV (PDF)</span>
            <span aria-hidden="true">↓</span>
          </a>
        </div>
        </div>

        <div className="lg:col-span-5">
          <div className="world-anchor world-anchor--keeper" data-world-anchor="credentials" aria-hidden="true">
            <span className="world-anchor__label">RECORDS KEEPER // STATION 03</span>
            <span className="world-anchor__meta">FOG CHANNEL</span>
          </div>
        </div>
      </div>

      {/* Expandable Milestones List */}
      <Reveal>
      <div className="space-y-3.5">
        {profileData.credentials.map((cred, index) => {
          const isExpanded = expandedIndex === index;
          return (
            <motion.div
              key={index}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { duration: DURATION.base, ease: EASE.outQuint, delay: index * STAGGER.base }
              }
              data-credential-index={index}
              onPointerEnter={() => { setHoveredIndex(index); world.set({ hoveredCredential: index }); }}
              onPointerLeave={() => { setHoveredIndex(null); world.set({ hoveredCredential: null }); }}
              onClick={() => {
                setVerifiedIndex(index);
                world.pulseCredential(index);
              }}
              className={`credential-row relative rounded-xl border overflow-hidden transition-colors duration-200 ${
                verifiedIndex === index ? 'is-verified' : ''
              } ${
                isExpanded
                  ? 'bg-[#14181f] border-cyan-400/40 shadow-lg'
                  : 'bg-[#11151a] border-white/[0.06] hover:border-white/15'
              }`}
            >
              {/* Physical record rail — one continuous marker slides between entries */}
              {isExpanded && (
                <motion.span
                  layoutId="credentialRail"
                  aria-hidden="true"
                  className="absolute left-0 top-0 bottom-0 w-[2px] bg-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.6)]"
                  transition={prefersReducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 32 }}
                />
              )}

              <button
                type="button"
                onClick={() => toggleExpand(index)}
                className="w-full p-5 pl-6 text-left flex items-start justify-between gap-4 cursor-pointer"
                aria-expanded={isExpanded}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-mono text-[10px] tracking-widest text-cyan-400/70 tabular-nums">
                      REC-{String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="font-display text-lg sm:text-xl font-bold text-white">
                      {cred.role}
                    </span>
                    <span className="font-mono text-xs px-2.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-400/20">
                      {cred.period}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-slate-400">
                    {cred.organization}
                  </div>
                </div>

                <motion.div
                  animate={{ rotate: isExpanded ? 135 : 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : DURATION.quick, ease: EASE.outQuint }}
                  className="pt-1 text-slate-400 font-mono text-sm"
                  aria-hidden="true"
                >
                  +
                </motion.div>
              </button>

              <AnimatePresence initial={false}>
                {isExpanded && (
                  <motion.div
                    initial={prefersReducedMotion ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : DURATION.base, ease: EASE.outQuint }}
                    className="overflow-hidden"
                  >
                    <motion.div
                      initial={prefersReducedMotion ? false : { y: 6 }}
                      animate={{ y: 0 }}
                      transition={{ duration: prefersReducedMotion ? 0 : DURATION.base, ease: EASE.outQuint, delay: 0.04 }}
                      className="px-5 pb-5 pt-1 border-t border-white/[0.06] text-sm text-slate-300 leading-relaxed space-y-2"
                    >
                      <p>{cred.detail}</p>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
      </Reveal>

      {/* Operational Background Callout Sheet */}
      <Reveal>
      <div className="p-5 rounded-xl bg-[#101419] border border-white/[0.07] space-y-3">
        <div className="flex items-center gap-2 font-mono text-xs text-cyan-400 font-semibold uppercase">
          <span>// OPERATIONAL INVARIANT</span>
          <span>·</span>
          <span>WHY THREE YEARS OF BRANCH MANAGEMENT MATTERS</span>
        </div>
        <p className="text-slate-300 text-sm leading-relaxed">
          Before transitioning to full-stack engineering, 3 years managing branch operations, client risk assessments, and logistics taught me that real software systems must handle failures gracefully. I design software with deterministic fallbacks, strict database transactions, and human-in-the-loop validation.
        </p>
      </div>
      </Reveal>
    </div>
  );
}
