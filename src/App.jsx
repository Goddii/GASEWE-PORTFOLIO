import React, { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import IntroStage from './components/IntroStage';
import DossierStage from './components/DossierStage';
import WorldCanvas from './world/WorldCanvas';
import world from './world/worldStore';
import useMotionPreferences from './motion/useMotionPreferences';
import { DURATION, EASE } from './motion/tokens';

/**
 * App.jsx — Master Root Component
 * Unified, zero-flash transition between Opening Sequence and Dossier Stage.
 * The Dossier Stage is pre-rendered underneath so cross-fading the video reveals
 * the physical dossier interior instantaneously without any blank frame or stutter.
 * On exit the folder interior resolves in with a single cyan seam sweep, so the
 * footage opens *into* the document instead of cutting to a new screen.
 *
 * Note: intentionally no transform/scale on the dossier wrapper — a transformed
 * ancestor would turn its fixed backdrop into an absolutely-positioned one.
 */
export default function App() {
  const [showIntro, setShowIntro] = useState(true);
  const [hasOpened, setHasOpened] = useState(false);
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'
  );
  const { reducedMotion } = useMotionPreferences();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem('gasewe-theme', theme);
    } catch (error) {
      console.warn('Unable to save the selected color theme.', error);
    }
  }, [theme]);

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setHasOpened(true);
    world.markIntroSeen();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const handleReplayIntro = useCallback(() => {
    setShowIntro(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="app-shell relative w-full min-h-screen bg-[#0c0f12] text-slate-100 overflow-x-hidden">
      {/* 1. The Interactive Physical Dossier Stage (Always mounted & ready) */}
      <motion.div
        className="relative w-full min-h-screen"
        aria-hidden={showIntro || undefined}
        inert={showIntro || undefined}
        initial={false}
        animate={{ opacity: showIntro ? 0.94 : 1 }}
        transition={
          reducedMotion
            ? { duration: 0 }
            : { duration: DURATION.cinematic, ease: EASE.outExpo }
        }
      >
        <DossierStage
          onReplayIntro={handleReplayIntro}
          theme={theme}
          onToggleTheme={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
        />
      </motion.div>

      {/* 2. One persistent field world behind the cards, never a per-tab canvas */}
      <WorldCanvas enabled={!showIntro} />

      {/* 3. The Pinned Opening Video Stage (Overlaid on top, cross-fades out cleanly) */}
      <AnimatePresence>
        {showIntro && (
          <motion.div
            key="intro-overlay"
            initial={hasOpened && !reducedMotion ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: reducedMotion ? 1 : 1.03 }}
            transition={{
              duration: reducedMotion ? 0 : 0.72,
              ease: EASE.outExpo,
            }}
            className="fixed inset-0 z-50 overflow-hidden bg-[#0c0f12]"
          >
            <IntroStage onTransitionComplete={handleIntroComplete} introSeen={world.state.introSeen} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* 4. One-shot seam sweep when the folder has been opened */}
      <AnimatePresence>
        {!showIntro && hasOpened && !reducedMotion && (
          <motion.div
            key="dossier-seam"
            aria-hidden="true"
            className="fixed inset-x-0 top-0 z-40 h-px origin-left pointer-events-none bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_12px_#00f0ff]"
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{ scaleX: 1, opacity: [0, 0.9, 0] }}
            transition={{ duration: 1.15, ease: EASE.outExpo }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
