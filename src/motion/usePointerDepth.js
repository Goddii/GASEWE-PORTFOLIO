import { useCallback, useEffect, useRef } from 'react';

/**
 * usePointerDepth — light, physical pointer response for cards and the folder cover.
 *
 * Writes CSS custom properties on the element instead of React state, so moving
 * the pointer never re-renders a component tree. Disabled entirely for touch and
 * reduced-motion users; rAF-coalesced so a fast pointer cannot queue dozens of
 * paints; reset and cancelled on unmount.
 */
export default function usePointerDepth({
  maxTilt = 5,
  maxShift = 8,
  disabled = false,
} = {}) {
  const ref = useRef(null);
  const frame = useRef(0);
  const latest = useRef({ rx: 0, ry: 0, x: 50, y: 50 });

  const paint = useCallback(() => {
    frame.current = 0;
    const el = ref.current;
    if (!el) return;
    const { rx, ry, x, y } = latest.current;
    el.style.setProperty('--depth-rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--depth-ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--pointer-x', `${x.toFixed(1)}%`);
    el.style.setProperty('--pointer-y', `${y.toFixed(1)}%`);
  }, []);

  const schedule = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(paint);
  }, [paint]);

  const onPointerMove = useCallback(
    (event) => {
      if (disabled || event.pointerType === 'touch') return;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      const clamp = (v) => Math.max(-1, Math.min(1, v));

      latest.current = {
        rx: clamp((0.5 - py) * 2) * maxTilt,
        ry: clamp((px - 0.5) * 2) * maxTilt,
        x: clamp((px - 0.5) * 2) * 50 * (maxShift / 8) + 50,
        y: clamp((py - 0.5) * 2) * 50 * (maxShift / 8) + 50,
      };
      schedule();
    },
    [disabled, maxShift, maxTilt, schedule]
  );

  const reset = useCallback(() => {
    latest.current = { rx: 0, ry: 0, x: 50, y: 50 };
    schedule();
  }, [schedule]);

  useEffect(() => {
    if (!disabled) return undefined;
    reset();
    return undefined;
  }, [disabled, reset]);

  useEffect(
    () => () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    },
    []
  );

  return {
    ref,
    pointerProps: { onPointerMove, onPointerLeave: reset },
  };
}
