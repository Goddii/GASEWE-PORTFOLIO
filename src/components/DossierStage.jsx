import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { chapters, profileData } from '../data/portfolioData';
import DossierPage from './pages/DossierPage';
import CaseFilesPage from './pages/CaseFilesPage';
import CredentialsPage from './pages/CredentialsPage';
import DispatchPage from './pages/DispatchPage';
import useMotionPreferences from '../motion/useMotionPreferences';
import usePointerDepth from '../motion/usePointerDepth';
import { DURATION, EASE, SPRING } from '../motion/tokens';
import world from '../world/worldStore';
import { modelCredits } from '../data/modelCredits';

/**
 * DossierStage.jsx
 * Expansive Physical Dossier Page System.
 * - Stretches across the full width of the screen (no squeezed or cramped containers).
 * - Perfectly fitted dossier interior backdrop (dossier-interior.jpg) with architectural grid.
 * - Staggered physical index tabs and lower folder pocket sleeve.
 * - Strict technical cyan (#00f0ff) and dark slate (#0c0f12 / #14181f) palette.
 */
export default function DossierStage({ onReplayIntro, theme, onToggleTheme }) {
  const [activeTab, setActiveTab] = useState('dossier');
  const [requestedCaseSlug, setRequestedCaseSlug] = useState(null);
  const [pageTurnKey, setPageTurnKey] = useState(0);
  const [skipMotion, setSkipMotion] = useState(world.state.skipMotion);
  const [guideMode, setGuideMode] = useState(world.state.guideMode);
  const pageTurnTimer = useRef(null);
  const { reducedMotion: prefersReducedMotion, isCompact, isTouch } = useMotionPreferences();
  const isMobile = isCompact;

  // Gentle depth on the fixed interior — pointer only, never on touch/reduced motion
  const { ref: backdropRef, pointerProps } = usePointerDepth({
    maxTilt: 0.7,
    maxShift: 5,
    disabled: prefersReducedMotion || isTouch,
  });

  useEffect(() => {
    world.setTab(activeTab);
  }, [activeTab]);

  useEffect(() => world.subscribe((snap) => {
    setGuideMode(snap.guideMode);
  }), []);

  useEffect(() => () => {
    window.clearTimeout(pageTurnTimer.current);
  }, []);

  const commitTab = (tabKey) => {
    setActiveTab(tabKey);
    world.setTab(tabKey);
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion || skipMotion ? 'auto' : 'smooth',
    });
  };

  // Immediate navigation. The sheet turn is purely decorative and does not
  // wait for, or reserve, the robot: the tab commits on the click, and the
  // robot resumes its own life after the page swap.
  const handleSelectTab = (tabKey, caseSlug = null) => {
    setRequestedCaseSlug(caseSlug);
    if (tabKey === activeTab) return;
    commitTab(tabKey);

    if (!(prefersReducedMotion || skipMotion)) {
      world.requestPageTurn(tabKey);
      setPageTurnKey((key) => key + 1);
      pageTurnTimer.current = window.setTimeout(() => {
        setPageTurnKey(0);
        world.clearPageTurn();
      }, 700);
    }
  };

  const toggleMotion = () => {
    const next = !skipMotion;
    setSkipMotion(next);
    world.set({ skipMotion: next });
  };

  const handleTabKeyDown = (event) => {
    const currentIndex = chapters.findIndex((chapter) => chapter.key === activeTab);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % chapters.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + chapters.length) % chapters.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = chapters.length - 1;
    else return;

    event.preventDefault();
    const nextChapter = chapters[nextIndex];
    event.currentTarget.querySelector(`#chapter-tab-${nextChapter.key}`)?.focus();
    handleSelectTab(nextChapter.key);
  };

  // Physical Page Motion Variants (Tucking into & Pulling out of the dossier sleeve)
  const pageVariants = prefersReducedMotion
    ? {
        animate: { opacity: 1, transition: { duration: 0 } },
        exit: { opacity: 1, transition: { duration: 0 } },
      }
    : isMobile
    ? {
        initial: { y: 16, opacity: 0 },
        animate: {
          y: 0,
          opacity: 1,
          transition: { duration: DURATION.quick, ease: EASE.outQuint },
        },
        exit: {
          y: 10,
          opacity: 0,
          transition: { duration: 0.12, ease: EASE.in },
        },
      }
    : {
        // Page slides UP out of the dossier pocket slot into reading elevation
        initial: {
          y: 64,
          scale: 0.985,
          opacity: 0,
        },
        animate: {
          y: 0,
          scale: 1,
          opacity: 1,
          transition: SPRING.sheet,
        },
        // Page visibly slides DOWN back into the dossier pocket before exit
        exit: {
          y: 52,
          scale: 0.99,
          opacity: 0,
          transition: {
            duration: 0.24,
            ease: EASE.in,
          },
        },
      };

  return (
    <div
      {...pointerProps}
      className="dossier-stage relative min-h-screen w-full bg-[#0c0f12] text-slate-100 flex flex-col justify-between selection:bg-cyan-500/30 selection:text-cyan-200 overflow-x-hidden"
    >
      
      {/* ============================================================
          PERFECTLY FITTED DOSSIER INTERIOR BACKGROUND HOUSING
          ============================================================ */}
      <div
        ref={backdropRef}
        className={`dossier-stage__backdrop fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[#0c0f12] depth depth--backdrop ${prefersReducedMotion ? '' : 'depth--slide'}`}
      >
        {/* Authentic high-res render of the open dossier interior */}
        <img
          src="/dossier-interior.jpg"
          alt=""
          className="w-full h-full object-cover object-center opacity-40 lg:opacity-50"
          style={{ filter: 'brightness(0.7) contrast(1.15) saturate(0.95)' }}
        />
        {/* Architectural cutting mat blueprint grid */}
        <div className="absolute inset-0 architectural-grid opacity-25" />
        {/* Vignette edge blending */}
        <div className="dossier-stage__vignette absolute inset-0" />
      </div>

      {/* ============================================================
          FULL-WIDTH HEADER NAVIGATION & IDENTITY WATERMARK
          ============================================================ */}
      <header className="sticky top-0 z-50 w-full border-b border-white/[0.08] bg-[#0c0f12]/95 backdrop-blur-md">
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          
          {/* Identity Watermark */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => handleSelectTab('dossier')}
              className="text-left group cursor-pointer min-h-11"
            >
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400 group-hover:scale-125 transition-transform duration-200 shadow-[0_0_8px_#00f0ff]" />
                <span className="font-mono text-xs sm:text-sm font-semibold tracking-wider text-slate-200 group-hover:text-cyan-300 transition-colors">
                  GASEWE
                </span>
                <span className="text-slate-600 font-mono text-xs">|</span>
                <span className="font-mono text-xs text-slate-400 uppercase tracking-wider hidden sm:inline">
                  GODWIN ODHIAMBO
                </span>
              </div>
            </button>
          </div>

          {/* Action Utilities: Replay Intro & Download CV */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onReplayIntro}
            className="flex min-h-11 items-center gap-1.5 px-3 text-xs font-mono text-slate-400 hover:text-cyan-300 hover:border-cyan-400/40 border border-white/10 rounded transition-all duration-150 cursor-pointer bg-white/[0.02]"
              title="Replay folder opening intro sequence"
            >
              <span>↺</span>
              <span className="hidden sm:inline">Replay Intro</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} color theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} color theme`}
              className="theme-toggle"
            >
              <span aria-hidden="true">{theme === 'dark' ? '☼' : '◐'}</span>
              <span className="hidden sm:inline">{theme === 'dark' ? 'LIGHT MODE' : 'DARK MODE'}</span>
            </button>

            <button
              type="button"
              onClick={toggleMotion}
              aria-pressed={skipMotion}
              title="Skip field-unit and page-turn animation"
              className={`flex min-h-11 items-center gap-1.5 px-3 text-xs font-mono border rounded transition-all duration-150 cursor-pointer ${
                skipMotion
                  ? 'text-cyan-300 border-cyan-400/40 bg-cyan-500/10'
                  : 'text-slate-500 hover:text-slate-300 border-white/10 bg-white/[0.02]'
              }`}
            >
              <span aria-hidden="true">{skipMotion ? '▶' : '⏸'}</span>
              <span className="hidden md:inline">MOTION {skipMotion ? 'OFF' : 'ON'}</span>
            </button>

            <button
              type="button"
              onClick={() => world.setGuideMode(!guideMode)}
              aria-pressed={!guideMode}
              title={guideMode ? 'Send the robot guide off screen' : 'Call the robot guide back'}
              className={`flex min-h-11 items-center gap-1.5 px-3 text-xs font-mono border rounded transition-all duration-150 cursor-pointer ${
                !guideMode
                  ? 'text-amber-300 border-amber-400/40 bg-amber-500/10'
                  : 'text-slate-400 hover:text-cyan-300 hover:border-cyan-400/40 border-white/10 bg-white/[0.02]'
              }`}
            >
              <span aria-hidden="true">{guideMode ? '✕' : '◎'}</span>
              <span>{guideMode ? 'Skip guide' : 'Call guide'}</span>
            </button>

            <a
              href={profileData.cvPath}
              download
              className="flex min-h-11 items-center gap-1.5 px-3.5 text-xs font-mono text-slate-200 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 hover:border-cyan-400/70 rounded transition-all duration-150 shadow-[0_0_12px_rgba(0,240,255,0.2)]"
            >
              <span>Download CV</span>
              <span className="text-cyan-400">↓</span>
            </a>
          </div>
        </div>
      </header>

      {/* ============================================================
          EXPANSIVE DOSSIER CHASSIS & DOCUMENT CHAMBER
          ============================================================ */}
      <main className="relative max-w-[1720px] w-full mx-auto px-2 sm:px-6 md:px-8 lg:px-12 py-5 sm:py-8 flex-1 flex flex-col justify-start">
        
        {/* DOSSIER FOLDER HOUSING */}
        <div className="w-full relative flex flex-col">
          
          {/* PHYSICAL DOSSIER INDEX TABS (Folder Top) */}
          <div
            role="tablist"
            aria-label="Portfolio chapters"
            aria-orientation="horizontal"
            onKeyDown={handleTabKeyDown}
            className="dossier-tabs flex items-end space-x-1.5 sm:space-x-3 overflow-x-auto no-scrollbar pt-2 px-1 sm:px-3 z-20"
          >
            {chapters.map((ch) => {
              const isActive = activeTab === ch.key;
              return (
                <button
                  key={ch.key}
                  id={`chapter-tab-${ch.key}`}
                  type="button"
                  onClick={() => handleSelectTab(ch.key)}
                  tabIndex={isActive ? 0 : -1}
                  aria-controls="chapter-page"
                  className={`group relative min-h-11 px-4 sm:px-6 py-3 snap-start rounded-t-xl font-mono text-xs sm:text-sm tracking-wider uppercase transition-all duration-150 whitespace-nowrap cursor-pointer select-none border-t border-l border-r ${
                    isActive
                      ? 'bg-[#14181f] text-cyan-300 border-white/[0.15] z-30 shadow-[0_-6px_18px_rgba(0,0,0,0.65)] -mb-[1px] font-semibold'
                      : 'bg-[#0f1217]/95 text-slate-400 hover:text-slate-200 border-white/[0.06] hover:bg-[#12161d] z-10'
                  }`}
                  aria-selected={isActive}
                  role="tab"
                >
                  {/* Active Technical Cyan Accent Strip on Tab */}
                  {isActive && (
                    <motion.div
                      layoutId="activeTabUnderline"
                      className="absolute top-0 left-0 right-0 h-[2.5px] bg-cyan-400 shadow-[0_0_12px_#00f0ff]"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 30 }
                      }
                    />
                  )}

                  <div className="flex items-center gap-2.5">
                    <span
                      className={`text-[11px] font-semibold ${
                        isActive ? 'text-cyan-400' : 'text-slate-600 group-hover:text-slate-400'
                      }`}
                    >
                      {ch.id}
                    </span>
                    <span>{ch.title.replace(/^\d+\s*/, '')}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* PHYSICAL DOSSIER CHAMBER & FULL-WIDTH ACTIVE SHEET */}
          <div className="relative w-full rounded-b-2xl rounded-tr-2xl border border-white/[0.12] shadow-[0_30px_90px_rgba(0,0,0,0.95)] p-2 sm:p-5 md:p-7 min-h-[640px]">
            {/* The paper itself sits under the persistent world. On Case Files,
                the transparent sentry scene moves in front of the project cards. */}
            <div className="absolute inset-0 rounded-b-2xl rounded-tr-2xl bg-[#0f1318]/96 pointer-events-none" aria-hidden="true" />

            {/* Dossier Interior Technical Graphic Accents */}
            <div className="absolute top-3.5 right-6 font-mono text-[9px] text-slate-600 tracking-widest uppercase pointer-events-none select-none hidden sm:block">
              DOSSIER FILE // ODHIAMBO-KE-SYS
            </div>
            <div className="absolute top-3.5 left-6 font-mono text-[9px] text-slate-600 tracking-widest uppercase pointer-events-none select-none hidden sm:block">
              + REG. 001/2026 // FULL-STACK PRODUCTION DOSSIER
            </div>

            {/* Active Physical Page Sheet with Store/Reveal Choreography */}
            <div className="relative w-full min-h-full">
              <AnimatePresence mode="wait">
                <motion.div
                  id="chapter-page"
                  role="tabpanel"
                  tabIndex={0}
                  aria-labelledby={`chapter-tab-${activeTab}`}
                  key={activeTab}
                  variants={pageVariants}
                  initial={prefersReducedMotion ? false : 'initial'}
                  animate="animate"
                  exit="exit"
                  className="w-full rounded-xl bg-transparent border border-white/[0.1] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.85)] p-4 sm:p-10 lg:p-12 relative z-10 overflow-hidden"
                  data-world-corner
                >
                  {/* Chapter seam: redrawn each time a sheet is pulled out */}
                  <motion.div
                    key={`seam-${activeTab}`}
                    initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0.2 }}
                    animate={{ scaleX: 1, opacity: 1 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: DURATION.slow, ease: EASE.outExpo, delay: 0.08 }
                    }
                    className="absolute top-0 left-0 right-0 h-[1.5px] origin-left bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent"
                  />

                  {/* Chapter stamp — the same frame, a new sheet */}
                  <motion.div
                    key={`stamp-${activeTab}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { duration: DURATION.base, ease: EASE.outQuint, delay: 0.16 }
                    }
                    aria-hidden="true"
                    className="absolute bottom-3 right-5 hidden lg:block font-mono text-[9px] tracking-[0.24em] text-slate-600 uppercase select-none pointer-events-none"
                  >
                    FILE {chapters.find((c) => c.key === activeTab)?.id} / 04 · {activeTab}
                  </motion.div>

                  {/* Render the Active Chapter Page Component (Expansive Full Width) */}
                  {activeTab === 'dossier' && (
                    <DossierPage onNavigate={handleSelectTab} motionOff={skipMotion} />
                  )}
                  {activeTab === 'casefiles' && <CaseFilesPage initialCaseSlug={requestedCaseSlug} />}
                  {activeTab === 'credentials' && <CredentialsPage />}
                  {activeTab === 'dispatch' && <DispatchPage />}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Physical Dossier Bottom Pocket Lip / Slot Overlay */}
            <div
              className="absolute bottom-0 left-0 right-0 h-6 sm:h-10 pointer-events-none bg-gradient-to-t from-[#0e1217] via-[#0e1217]/95 to-transparent border-t border-white/[0.05] z-20"
              aria-hidden="true"
            />

            {pageTurnKey > 0 && (
              <div className="page-turn" key={pageTurnKey} aria-hidden="true">
                <div className="page-turn__face page-turn__face--front" />
                <div className="page-turn__face page-turn__face--back" />
                <span className="page-turn__grain" />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* ============================================================
          FOOTER WATERMARK & SYSTEM TELEMETRY
          ============================================================ */}
      <footer className="relative z-10 w-full border-t border-white/[0.07] bg-[#0c0f12] py-5">
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 lg:px-12 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-slate-500">
          <div>
            © {new Date().getFullYear()} Godwin Otieno Odhiambo · Nairobi, Kenya.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <button
              type="button"
              onClick={onReplayIntro}
              className="hover:text-cyan-400 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <span>↺</span>
              <span>Replay Opening Stage</span>
            </button>
            <span>·</span>
            <button
              type="button"
              onClick={() => world.forgetVisitor()}
              title="Clear saved visit count, intro memory, and guide preference"
              className="hover:text-cyan-400 transition-colors cursor-pointer underline underline-offset-2 decoration-slate-700 hover:decoration-cyan-400"
            >
              Forget me
            </button>
            <span>·</span>
            <span>EXPANSIVE PHYSICAL DOSSIER v2.7</span>
          </div>
        </div>
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 lg:px-12 pb-5 text-[9px] font-mono leading-relaxed text-slate-600">
          <span className="text-slate-500 uppercase tracking-wider">3D credits // </span>
          {modelCredits.filter((credit) => credit.author).map((credit, i) => (
            <span key={credit.title}>
              {i > 0 && <span className="text-slate-700"> · </span>}
              {credit.author ? (
                <a href={credit.authorUrl} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-400 transition-colors">
                  {credit.title} — {credit.author}
                </a>
              ) : (
                <span>{credit.title} (licence pending)</span>
              )}
              {credit.licenseUrl ? (
                <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer" className="hover:text-cyan-400 transition-colors">
                  {' '}[{credit.license}]
                </a>
              ) : null}
            </span>
          ))}
        </div>
      </footer>
    </div>
  );
}
