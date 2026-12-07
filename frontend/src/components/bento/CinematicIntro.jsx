import React, { useEffect, useState } from 'react';
import WorkshopLogo from './WorkshopLogo';
import { useMotionPreferences } from '../spatial/MotionPreferences';

const SESSION_KEY = 'workshop_ai_haven_intro_seen';

/**
 * Non-blocking 0-1450ms Haven-inspired forest-green radial brand reveal.
 * Renders once per browser session, skips in Vitest, reduced-motion, or Essential mode,
 * and uses pointer-events: none so authentication/API interactions are never blocked.
 */
export default function CinematicIntro() {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const [phase, setPhase] = useState(() => {
    if (typeof window === 'undefined') return 'done';
    if (import.meta?.env?.MODE === 'test') return 'done';
    try {
      if (window.sessionStorage?.getItem(SESSION_KEY) === '1') return 'done';
    } catch {
      // Ignore storage failures
    }
    return 'enter';
  });

  useEffect(() => {
    if (reducedMotion || effectiveMode === 'essential') {
      setPhase('done');
      return undefined;
    }
    if (phase === 'done') return undefined;

    try {
      window.sessionStorage?.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }

    const tExit = window.setTimeout(() => setPhase('exit'), 980);
    const tDone = window.setTimeout(() => setPhase('done'), 1420);
    return () => {
      window.clearTimeout(tExit);
      window.clearTimeout(tDone);
    };
  }, [effectiveMode, reducedMotion, phase]);

  if (phase === 'done') return null;

  return (
    <div
      className={`haven-cinematic-intro ${phase === 'exit' ? 'exiting' : ''}`}
      data-testid="haven-cinematic-intro"
      aria-hidden="true"
    >
      <div className="haven-intro-glow" />
      <div className="haven-intro-lockup">
        <WorkshopLogo size={68} showWordmark inverted />
        <p className="haven-intro-sub">Grounded notes, guided recovery &amp; calm clarity</p>
      </div>
    </div>
  );
}
