import React, { useEffect, useState } from 'react';
import WorkshopLogo from './WorkshopLogo';
import { useMotionPreferences } from '../spatial/MotionPreferences';

const SESSION_KEY = 'workshop_ai_ember_intro_seen';

/**
 * Timed non-blocking Ember cinematic entrance (Section 10):
 * Driven by synchronized GPU @keyframes (1600ms) so main-thread shader init
 * never stalls or skips visual phases:
 * - 0–250ms (0–16%): deep graphite background & soft amber illumination emerge
 * - 250–650ms (16–41%): geometric logo aperture unfolds
 * - 650–1000ms (41–63%): orange light path sweeps across emblem
 * - 1000–1300ms (63–81%): Workshop AI wordmark reveals cleanly
 * - 1300–1600ms (81–100%): smooth transition into application
 * Runs once per browser session, skips immediately in Vitest, reduced-motion, or Essential mode,
 * and keeps pointer-events: none so user actions/auth never block.
 */
export default function CinematicIntro() {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (import.meta?.env?.MODE === 'test') return false;
    try {
      if (window.sessionStorage?.getItem(SESSION_KEY) === '1') return false;
    } catch {
      // Ignore storage failures
    }
    return true;
  });

  useEffect(() => {
    if (!visible) return undefined;
    if (reducedMotion || effectiveMode === 'essential') {
      setVisible(false);
      return undefined;
    }
    try {
      window.sessionStorage?.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage failures
    }
    // Safety fallback unmount timer in case animationend is skipped in software renderers
    const tDone = window.setTimeout(() => setVisible(false), 1850);
    return () => window.clearTimeout(tDone);
  }, [effectiveMode, reducedMotion, visible]);

  if (!visible) return null;

  return (
    <div
      className="ember-cinematic-intro"
      data-testid="ember-cinematic-intro"
      aria-hidden="true"
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setVisible(false);
      }}
    >
      <div className="ember-intro-ambient" />
      <div className="ember-intro-stage">
        <div className="ember-intro-logo-wrap">
          <div className="ember-intro-beam" />
          <WorkshopLogo size={74} showWordmark inverted subtitle="Ember 3D Edition" />
        </div>
        <p className="ember-intro-sub">Grounded notes, amber spatial clarity &amp; verified recall</p>
      </div>
    </div>
  );
}
