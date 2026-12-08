import React, { useEffect, useRef, useState } from 'react';
import useReducedMotion from './hooks/useReducedMotion';

const SESSION_SPLASH_KEY = 'workshop_ai_archive_splash_seen';

/**
 * Section 12 Exact Cinematic Splash Loading Sequence:
 * - Fixed #000000 background
 * - Centered Playfair Display weight 400 wordmark "Workshop AI" (1.25s, 150ms delay)
 * - Thin 1px progress bar (550ms scaleX) tied to real asset decoding progress (never fake percentages)
 * - Supporting letter-spaced label "Knowledge Archive" (900ms reveal)
 * - Minimum 1150ms display, 9000ms hard backstop, 600ms fade out
 */
export default function CinematicSplash({
  progress = 0,
  allAssetsAttempted = false,
  onComplete,
  forceActive = false,
}) {
  const reducedMotion = useReducedMotion();
  const birthRef = useRef(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const [fadingOut, setFadingOut] = useState(false);
  const [removed, setRemoved] = useState(() => {
    if (forceActive) return false;
    if (typeof window === 'undefined') return true;
    if (import.meta?.env?.MODE === 'test') return true;
    try {
      return window.sessionStorage?.getItem(SESSION_SPLASH_KEY) === '1';
    } catch {
      return false;
    }
  });

  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      window.sessionStorage?.setItem(SESSION_SPLASH_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    setFadingOut(true);
    window.setTimeout(() => {
      setRemoved(true);
      onComplete?.();
    }, reducedMotion ? 140 : 600);
  };

  useEffect(() => {
    if (removed) {
      onComplete?.();
      return undefined;
    }
    if (reducedMotion) {
      finish();
      return undefined;
    }
    const backstop = window.setTimeout(finish, 9000);
    return () => window.clearTimeout(backstop);
  }, [removed, reducedMotion]);

  useEffect(() => {
    if (removed || doneRef.current || !allAssetsAttempted) return undefined;
    const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - birthRef.current;
    const waitMs = Math.max(0, 1150 - elapsed);
    const t = window.setTimeout(finish, waitMs);
    return () => window.clearTimeout(t);
  }, [allAssetsAttempted, removed]);

  if (removed) return null;

  return (
    <div
      id="archive-splash"
      className={fadingOut ? 'out' : ''}
      data-testid="archive-splash"
      aria-label="Loading Workshop AI Knowledge Archive"
    >
      <div className="archive-splash-mark">
        Workshop <em>AI</em>
      </div>
      <div className="archive-splash-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((fadingOut ? 1 : progress) * 100)}>
        <s style={{ transform: `scaleX(${Math.min(1, fadingOut ? 1 : progress)})` }} />
      </div>
      <div className="archive-splash-tag">Knowledge Archive</div>
    </div>
  );
}
