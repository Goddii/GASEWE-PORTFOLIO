import { useEffect, useState } from 'react';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const COMPACT_QUERY = '(max-width: 720px)';
const TOUCH_QUERY = '(hover: none), (pointer: coarse)';

/**
 * One shared read of the media queries that decide how much motion is allowed.
 * Listening in a single hook avoids each component registering its own matchMedia
 * handlers and drifting out of sync when a user flips the OS setting.
 */
export default function useMotionPreferences() {
  const [prefs, setPrefs] = useState({
    reducedMotion: false,
    isCompact: false,
    isTouch: false,
  });

  useEffect(() => {
    const reduced = window.matchMedia(REDUCED_QUERY);
    const compact = window.matchMedia(COMPACT_QUERY);
    const touch = window.matchMedia(TOUCH_QUERY);

    const update = () => {
      setPrefs({
        reducedMotion: reduced.matches,
        isCompact: compact.matches,
        isTouch: touch.matches,
      });
    };

    update();
    reduced.addEventListener('change', update);
    compact.addEventListener('change', update);
    touch.addEventListener('change', update);

    return () => {
      reduced.removeEventListener('change', update);
      compact.removeEventListener('change', update);
      touch.removeEventListener('change', update);
    };
  }, []);

  return prefs;
}
