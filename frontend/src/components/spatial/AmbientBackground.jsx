import React, { useEffect, useRef } from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * Layer 1 — LiquidEnvironment (Dimensional Architectural Studio Backdrop).
 * Provides rich warm champagne, warm taupe, amber sun, architectural pillars, and
 * monumental relief display typography behind translucent Liquid Glass surfaces so
 * backdrop-filter blur, transmission, and optical liquid waves remain distinctly visible.
 * Pointer parallax operates cleanly via CSS variables (--env-x, --env-y) on RAF.
 */
export function LiquidEnvironment() {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const backdropRef = useRef(null);
  const rafRef = useRef(0);
  const animated = effectiveMode !== 'essential' && !reducedMotion;

  useEffect(() => {
    if (!animated || typeof window === 'undefined') return undefined;
    const onMove = (e) => {
      if (rafRef.current) return;
      const x = ((e.clientX / Math.max(1, window.innerWidth)) - 0.5) * 28;
      const y = ((e.clientY / Math.max(1, window.innerHeight)) - 0.5) * 18;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = 0;
        if (backdropRef.current) {
          backdropRef.current.style.setProperty('--env-x', `${x.toFixed(1)}px`);
          backdropRef.current.style.setProperty('--env-y', `${y.toFixed(1)}px`);
        }
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
    };
  }, [animated]);

  return (
    <div
      ref={backdropRef}
      className={`ember-ambient-backdrop liquid-environment ${!animated ? 'static' : ''}`.trim()}
      data-testid="liquid-environment"
      aria-hidden="true"
    >
      {/* Dimensional Architectural Studio Silhouettes & Refraction Depth Curves */}
      <div className="env-architectural-grid" />
      <div className="env-warm-sun-orb" />
      <div className="env-amber-caustic-orb" />
      <div className="env-navy-depth-shelf" />

      {/* Monumental Background Relief Type (seen refracted behind lower translucent glass panels) */}
      <div className="env-relief-typography">
        <span>WORKSHOP</span>
        <span className="env-relief-accent">STUDIO</span>
      </div>
    </div>
  );
}

export default LiquidEnvironment;
