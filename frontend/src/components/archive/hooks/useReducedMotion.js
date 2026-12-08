import { useEffect, useState } from 'react';
import { useMotionPreferences } from '../../spatial/MotionPreferences';

export default function useReducedMotion() {
  const { reducedMotion: contextReduced } = useMotionPreferences();
  const [mediaReduced, setMediaReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setMediaReduced(Boolean(e.matches));
    setMediaReduced(Boolean(mq.matches));
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  return Boolean(contextReduced || mediaReduced);
}
