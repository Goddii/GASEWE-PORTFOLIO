import React from 'react';
import { motion } from 'framer-motion';
import useMotionPreferences from '../motion/useMotionPreferences';
import { DISTANCE, DURATION, EASE, VIEWPORT } from '../motion/tokens';

/**
 * Reveal — the dossier's single scroll-arrival primitive.
 * Fades a small distance upward once, using shared motion tokens, and renders
 * flat for reduced-motion users. Kept deliberately plain so it can wrap grids,
 * columns and cards without changing their layout.
 */
export default function Reveal({
  children,
  className,
  as = 'div',
  delay = 0,
  distance = DISTANCE.sm,
  duration = DURATION.base,
  amount = VIEWPORT.amount,
  once = VIEWPORT.once,
  ...rest
}) {
  const { reducedMotion } = useMotionPreferences();
  const Component = motion[as] || motion.div;

  return (
    <Component
      className={className}
      data-motion-reveal
      initial={reducedMotion ? false : { opacity: 0, y: distance }}
      whileInView={reducedMotion ? undefined : { opacity: 1, y: 0 }}
      animate={reducedMotion ? { opacity: 1, y: 0 } : undefined}
      viewport={{ once, amount }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration, delay, ease: EASE.outQuint }
      }
      {...rest}
    >
      {children}
    </Component>
  );
}
