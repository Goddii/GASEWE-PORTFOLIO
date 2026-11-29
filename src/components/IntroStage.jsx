import React, { useRef, useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import useMotionPreferences from '../motion/useMotionPreferences';
import usePointerDepth from '../motion/usePointerDepth';
import { EASE } from '../motion/tokens';

/**
 * IntroStage.jsx
 * Pinned full-viewport opening sequence.
 *
 * The folder-opening footage stays the hero. On top of it we stage the dossier
 * identity (existing name/brand copy only), a pointer-reactive depth layer and
 * a segmented progress read-out, then hand off to the opened interior without a
 * blank frame. Video scrubbing, skip, replay and reduced-motion bypass are
 * unchanged in behaviour.
 */
export default function IntroStage({ onTransitionComplete, introSeen = false }) {
  const videoRef = useRef(null);
  const hasTransitionedRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [videoSource] = useState(() => {
    if (typeof window === 'undefined') return '/Folder_video1.mp4';
    const useCompactVideo = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
    return useCompactVideo ? '/video_1.mp4' : '/Folder_video1.mp4';
  });
  const { reducedMotion, isTouch } = useMotionPreferences();

  const { ref: depthRef, pointerProps } = usePointerDepth({
    maxTilt: 1.4,
    maxShift: 10,
    disabled: reducedMotion || isTouch,
  });

  // Transition trigger with guard against duplicate triggers
  const triggerTransition = useCallback(() => {
    if (hasTransitionedRef.current) return;
    hasTransitionedRef.current = true;
    if (onTransitionComplete) {
      onTransitionComplete();
    }
  }, [onTransitionComplete]);

  // Respect prefers-reduced-motion: skip the footage entirely
  useEffect(() => {
    if (reducedMotion) triggerTransition();
  }, [reducedMotion, triggerTransition]);

  // Handle video play on scroll or interaction
  useEffect(() => {
    const handleScrollOrWheel = (e) => {
      if (hasTransitionedRef.current) return;
      const vid = videoRef.current;
      if (vid) {
        if (vid.paused) {
          vid.play().catch(() => {});
          setIsPlaying(true);
        }
        // If user scrolls aggressively, accelerate playback rate smoothly
        if (e && e.deltaY && e.deltaY > 50) {
          vid.playbackRate = 1.75;
        }
      }
    };

    window.addEventListener('scroll', handleScrollOrWheel, { passive: true });
    window.addEventListener('wheel', handleScrollOrWheel, { passive: true });
    window.addEventListener('touchmove', handleScrollOrWheel, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleScrollOrWheel);
      window.removeEventListener('wheel', handleScrollOrWheel);
      window.removeEventListener('touchmove', handleScrollOrWheel);
    };
  }, []);

  const handleStageClick = () => {
    const vid = videoRef.current;
    if (vid && !hasTransitionedRef.current) {
      if (vid.paused) {
        vid.play().catch(() => {});
        setIsPlaying(true);
      }
    }
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;

    const dur = vid.duration || 8.0;
    const cur = vid.currentTime;
    setProgress(Math.min(1, cur / (dur * 0.95)));

    // When footage enters the interior dossier close-up (approx 6.8s of 8.0s)
    if (cur >= 6.8 && !hasTransitionedRef.current) {
      triggerTransition();
    }
  };

  const handleVideoEnded = () => {
    triggerTransition();
  };

  const progressPercent = Math.round(progress * 100);

  return (
    <div
      ref={depthRef}
      {...pointerProps}
      className="intro-stage depth depth--slide relative w-full overflow-hidden bg-[#0c0f12]"
    >
      {/* Full-Bleed Video Element — scaled slightly so pointer depth never exposes an edge */}
      <video
        ref={videoRef}
        src={videoSource}
        poster="/hero-image-2k.jpg"
        muted
        playsInline
        preload="auto"
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => setIsBuffering(false)}
        onWaiting={() => setIsBuffering(true)}
        onError={() => triggerTransition()}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleVideoEnded}
        onClick={handleStageClick}
        className="absolute inset-0 w-full h-full object-cover cursor-pointer select-none scale-[1.04]"
        style={{ filter: 'brightness(0.98)' }}
      />

      {/* Film grain / scanline pass — subtle, non-interactive */}
      <div className="absolute inset-0 z-10 pointer-events-none scanlines opacity-40" aria-hidden="true" />

      {/* Dossier identity stage — pointer-events-none so the video stays tappable */}
      <div className="absolute inset-0 z-20 pointer-events-none flex flex-col justify-between">
        <div className="flex items-start justify-between gap-4 px-5 pt-[max(4.75rem,calc(env(safe-area-inset-top)+4.25rem))] sm:px-10 sm:pt-24 lg:px-14">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 font-mono text-[10px] sm:text-[11px] tracking-[0.22em] text-cyan-300/90 uppercase">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#00f0ff] animate-pulse" />
              <span>Open file // folder 001-2026</span>
            </div>
            <p className="font-mono text-[10px] sm:text-[11px] tracking-[0.18em] text-slate-400/90 uppercase">
              Physical archive · Nairobi, Kenya
            </p>
          </div>

          <div className="hidden sm:block text-right font-mono text-[10px] leading-relaxed tracking-[0.16em] text-slate-400/80 uppercase">
            <div className="text-cyan-300/80">GASEWE / SYS.ARCHIVE</div>
            <div>Doc. spec // GASEWE-2026-SYS</div>
            <div className="text-slate-500">Rev. 2.7</div>
          </div>
        </div>

        <div className="px-5 pb-[max(4.5rem,calc(env(safe-area-inset-bottom)+4rem))] sm:px-10 sm:pb-24 lg:px-14">
          <div className="max-w-3xl">
            <div className="overflow-hidden">
              <motion.h1
                initial={reducedMotion ? false : { y: '108%' }}
                animate={{ y: '0%' }}
                transition={{ duration: 0.9, delay: 0.2, ease: EASE.outExpo }}
                className="font-display text-[13vw] sm:text-7xl lg:text-8xl font-bold leading-[0.9] tracking-[-0.03em] text-white"
              >
                GASEWE
              </motion.h1>
            </div>

            <div className="overflow-hidden mt-3">
              <motion.div
                initial={reducedMotion ? false : { y: '110%' }}
                animate={{ y: '0%' }}
                transition={{ duration: 0.8, delay: 0.34, ease: EASE.outExpo }}
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 font-mono text-[10px] sm:text-xs tracking-[0.2em] uppercase text-slate-300"
              >
                <span className="text-cyan-300">Godwin Odhiambo</span>
                <span className="text-slate-600">/</span>
                <span>Full-stack production dossier</span>
              </motion.div>
            </div>

            <motion.div
              initial={reducedMotion ? false : { scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.9, delay: 0.5, ease: EASE.outExpo }}
              className="mt-5 h-px w-full max-w-xl origin-left bg-gradient-to-r from-cyan-400/70 via-cyan-400/25 to-transparent"
            />

            <motion.div
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.72 }}
              className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[9px] sm:text-[10px] tracking-[0.18em] text-slate-400 uppercase"
            >
              <span>Ch. 01 — Executive dossier</span>
              <span>Ch. 02 — Case files</span>
              <span>Ch. 03 — Credentials</span>
              <span>Ch. 04 — Dispatch</span>
            </motion.div>
          </div>
        </div>
      </div>

      {/* Top-Right: Skip Intro Button */}
      <div className="intro-stage__skip absolute z-40">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerTransition();
          }}
          className={`group flex min-h-11 items-center gap-1.5 px-3.5 rounded-full backdrop-blur-md shadow-xl cursor-pointer text-xs font-mono tracking-wider transition-all duration-200 ${
            introSeen
              ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/70 text-cyan-200 shadow-[0_0_20px_rgba(0,240,255,0.3)]'
              : 'bg-black/60 hover:bg-black/85 border border-white/10 hover:border-cyan-400/40 text-slate-300 hover:text-cyan-300'
          }`}
          aria-label="Skip to Chapter 01 Dossier"
        >
          <span>{introSeen ? 'SKIP INTRO · WELCOME BACK' : 'SKIP INTRO'}</span>
          <span className="text-cyan-400 group-hover:translate-x-0.5 transition-transform duration-200">
            →
          </span>
        </button>
      </div>

      {/* Center/Bottom Play Interaction Cue (fades out as video advances) */}
      <AnimatePresence>
        {!isPlaying && progress < 0.1 && (
          <motion.button
            type="button"
            aria-label="Scroll or tap to open the dossier"
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35 }}
            onClick={handleStageClick}
            className="intro-stage__cue absolute left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-2.5 cursor-pointer select-none"
          >
            <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-slate-950/80 border border-white/15 backdrop-blur-md text-xs font-mono tracking-wider text-slate-200 hover:text-cyan-300 hover:border-cyan-400/40 transition-all shadow-xl">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shadow-[0_0_8px_#00f0ff]" />
              <span>Scroll or Tap to Open Dossier</span>
            </div>
            <motion.div
              animate={reducedMotion ? undefined : { y: [0, 4, 0] }}
              transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}
              className="w-4 h-6 rounded-full border border-slate-500/60 flex items-start justify-center p-1"
            >
              <div className="w-1 h-1.5 rounded-full bg-cyan-400" />
            </motion.div>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Subtle Vignette Gradient to blend with slate palette */}
      <div
        className="absolute inset-0 z-20 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 55%, rgba(12,15,18,0.85) 100%)',
        }}
      />

      {/* Corner registration marks — the dossier's technical frame */}
      <div className="absolute inset-4 sm:inset-6 z-20 pointer-events-none hidden sm:block" aria-hidden="true">
        <span className="absolute left-0 top-0 h-5 w-5 border-l border-t border-cyan-400/30" />
        <span className="absolute right-0 top-0 h-5 w-5 border-r border-t border-cyan-400/30" />
        <span className="absolute left-0 bottom-0 h-5 w-5 border-l border-b border-cyan-400/30" />
        <span className="absolute right-0 bottom-0 h-5 w-5 border-r border-b border-cyan-400/30" />
      </div>

      {/* Bottom Progress Read-out */}
      <div className="intro-stage__progress absolute left-0 right-0 z-30 pointer-events-none">
        <div className="flex items-end justify-between gap-4 px-5 sm:px-10 lg:px-14 pb-2.5 font-mono text-[9px] tracking-[0.2em] uppercase text-slate-400/80">
          <span className="flex items-center gap-2">
            <span className={`w-1.5 h-1.5 rounded-full ${isBuffering ? 'bg-amber-400 animate-pulse' : isPlaying ? 'bg-cyan-400' : 'bg-slate-500'} transition-colors`} />
            {isBuffering ? 'Buffering footage' : isPlaying ? 'Sequence running' : 'Awaiting input'}
          </span>
          <span className="tabular-nums text-slate-300">{String(progressPercent).padStart(3, '0')} / 100</span>
        </div>
        <div className="relative h-[2px] bg-white/10">
          <div
            className="absolute inset-y-0 left-0 bg-cyan-400 transition-[width] duration-150 ease-out shadow-[0_0_8px_#00f0ff]"
            style={{ width: `${progressPercent}%` }}
          />
          <div
            className="absolute inset-0 opacity-40"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, transparent 0, transparent calc(10% - 1px), rgba(12,15,18,0.9) calc(10% - 1px), rgba(12,15,18,0.9) 10%)',
            }}
            aria-hidden="true"
          />
        </div>
      </div>
    </div>
  );
}
