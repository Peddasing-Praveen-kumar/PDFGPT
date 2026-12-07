import React, { useEffect, useRef } from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * AmbientBackground — Soft atmospheric morphing pastel blobs positioned behind
 * the workspace container, with gentle pointer parallax (--px / --py) on fine pointers.
 * Strictly static/disabled in Essential mode or reduced-motion.
 */
export default function AmbientBackground() {
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!allowContinuousMotion || effectiveMode === 'essential' || typeof window === 'undefined') {
      return undefined;
    }
    const supportsFine = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
    if (!supportsFine) return undefined;

    let rafId = 0;
    let latestX = 0;
    let latestY = 0;

    const flush = () => {
      rafId = 0;
      const el = canvasRef.current;
      if (el) {
        el.style.setProperty('--px', latestX.toFixed(3));
        el.style.setProperty('--py', latestY.toFixed(3));
      }
      if (typeof document !== 'undefined') {
        document.documentElement.style.setProperty('--px', latestX.toFixed(3));
        document.documentElement.style.setProperty('--py', latestY.toFixed(3));
      }
    };

    const onMove = (e) => {
      if (!window.innerWidth || !window.innerHeight) return;
      latestX = (e.clientX / window.innerWidth) * 2 - 1;
      latestY = (e.clientY / window.innerHeight) * 2 - 1;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    const onLeave = () => {
      latestX = 0;
      latestY = 0;
      if (!rafId) rafId = window.requestAnimationFrame(flush);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [allowContinuousMotion, effectiveMode]);

  if (effectiveMode === 'essential') {
    return <div className="omega-ambient-canvas omega-ambient-static" aria-hidden="true" />;
  }

  return (
    <div
      ref={canvasRef}
      className={`omega-ambient-canvas ${allowContinuousMotion ? 'omega-ambient-animated' : 'omega-ambient-static'}`}
      aria-hidden="true"
    >
      <span className="omega-blob omega-blob-a" />
      <span className="omega-blob omega-blob-b" />
      <span className="omega-blob omega-blob-c" />
      <span className="ambient-grain-overlay" />
    </div>
  );
}
