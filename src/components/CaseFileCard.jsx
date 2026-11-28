import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import usePointerDepth from '../motion/usePointerDepth';
import { DURATION, EASE } from '../motion/tokens';
import world from '../world/worldStore';

/**
 * CaseFileCard — one physical case file in the index.
 * Depth and the pointer sheen are CSS variables written by usePointerDepth, so
 * hover never re-renders the page. Touch and reduced-motion users get the flat
 * card with the same actions.
 */
export default function CaseFileCard({
  caseItem,
  isTouch,
  isPreviewed,
  previewId,
  reducedMotion,
  onTogglePreview,
  onOpen,
}) {
  const { ref, pointerProps } = usePointerDepth({
    maxTilt: 2.4,
    maxShift: 7,
    disabled: reducedMotion || isTouch,
  });

  return (
    <motion.article
      ref={ref}
      {...pointerProps}
      data-case-slug={caseItem.slug}
      onPointerEnter={() => world.set({ hoveredCard: { slug: caseItem.slug, image: caseItem.image, name: caseItem.name } })}
      onPointerLeave={() => world.set({ hoveredCard: null })}
      onFocus={() => world.set({ hoveredCard: { slug: caseItem.slug, image: caseItem.image, name: caseItem.name } })}
      onBlur={() => world.set({ hoveredCard: null })}
      className="case-file-card depth depth-sheen rounded-xl bg-[#14181f] border border-white/[0.08] overflow-hidden flex flex-col justify-between shadow-xl"
    >
      <div>
        {/* Thumbnail & Badges */}
        <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-950 border-b border-white/[0.06]">
          <img
            src={caseItem.image}
            alt={caseItem.name}
            loading="lazy"
            className="case-file-card__image w-full h-full object-cover"
          />
          <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-[#0c0f12]/45 via-transparent to-transparent" />
          <div className="absolute top-3 left-3 px-2 py-0.5 rounded bg-black/80 backdrop-blur-md border border-white/10 font-mono text-[10px] text-cyan-300 uppercase">
            {caseItem.id}
          </div>
          {caseItem.award && (
            <div className="absolute top-3 right-3 px-2.5 py-0.5 rounded bg-cyan-500/20 backdrop-blur-md border border-cyan-400/40 font-mono text-[10px] text-cyan-300 font-semibold uppercase flex items-center gap-1.5 shadow-[0_0_10px_rgba(0,240,255,0.2)]">
              <span aria-hidden="true">🏆</span>
              <span>1st Place National</span>
            </div>
          )}
          {caseItem.live && (
            <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-cyan-950/80 backdrop-blur-md border border-cyan-400/40 font-mono text-[10px] text-cyan-300 font-medium flex items-center gap-1.5">
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping motion-reduce:hidden absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-cyan-400" />
              </span>
              <span>LIVE SITE</span>
            </div>
          )}
        </div>

        {/* Card Content */}
        <div className="p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="case-file-card__title font-display text-xl font-bold text-white">
              {caseItem.name}
            </h3>
            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/[0.05] text-slate-400 uppercase">
              {caseItem.category}
            </span>
          </div>

          <p className="text-slate-300 text-sm leading-relaxed line-clamp-2">
            {caseItem.tagline}
          </p>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {caseItem.stack.slice(0, 4).map((tech) => (
              <span
                key={tech}
                className="px-2 py-0.5 rounded bg-[#1c232d] text-[11px] font-mono text-slate-300 border border-white/5"
              >
                {tech}
              </span>
            ))}
            {caseItem.stack.length > 4 && (
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-500">
                +{caseItem.stack.length - 4}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Card Bottom: Open Detail Indicator */}
      <div className="px-5 py-3 border-t border-white/[0.06] bg-[#101419] flex items-center justify-between gap-3 text-xs font-mono">
        <button
          type="button"
          onClick={isTouch ? onTogglePreview : onOpen}
          aria-expanded={isTouch ? isPreviewed : undefined}
          aria-controls={isTouch && isPreviewed ? previewId : undefined}
          className="case-file-card__action flex min-h-11 items-center gap-1.5 text-left font-medium text-cyan-400"
        >
          <span>
            {isTouch
              ? isPreviewed
                ? 'Close quick preview'
                : 'Tap to preview'
              : 'Open case study'}
          </span>
          <span aria-hidden="true">{isTouch && isPreviewed ? '−' : '→'}</span>
        </button>
        <span className="text-right text-slate-500">
          {caseItem.flow ? '⚡ Interactive Flow' : 'Verified Code'}
        </span>
      </div>

      <AnimatePresence initial={false}>
        {isTouch && isPreviewed && (
          <motion.div
            id={previewId}
            role="region"
            aria-label={`${caseItem.name} quick preview`}
            initial={reducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: reducedMotion ? 0 : DURATION.base, ease: EASE.outQuint }}
            className="case-file-card__preview overflow-hidden"
          >
            <div className="space-y-3 border-t border-cyan-400/20 bg-cyan-950/15 p-5">
              <p className="text-sm leading-relaxed text-slate-200">
                {caseItem.description || caseItem.overview || caseItem.tagline}
              </p>
              <button
                type="button"
                onClick={onOpen}
                className="min-h-11 rounded-md border border-cyan-400/30 bg-cyan-500/10 px-4 text-xs font-mono font-semibold uppercase tracking-wider text-cyan-300"
              >
                Open full case file <span aria-hidden="true">→</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
