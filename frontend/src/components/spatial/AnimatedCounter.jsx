import React, { useEffect, useRef, useState } from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * AnimatedCounter — Smoothly interpolates genuine numerical database values on change,
 * while rendering synchronously on initial mount to prevent frame-0 metric flicker.
 */
export default function AnimatedCounter({
  value,
  padZero = false,
  prefix = '',
  suffix = '',
  denominator = null,
  fallback = '—',
  durationMs = 420,
  className = 'mono-num',
}) {
  const isValidNum = typeof value === 'number' && Number.isFinite(value);
  const { allowContinuousMotion } = useMotionPreferences();
  const [displayNum, setDisplayNum] = useState(() => (isValidNum ? value : 0));
  const prevRef = useRef(isValidNum ? value : 0);

  useEffect(() => {
    if (!isValidNum) return undefined;
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;

    if (!allowContinuousMotion || from === to || typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      setDisplayNum(to);
      return undefined;
    }

    let rafId = 0;
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tick = () => {
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTs;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (to - from) * eased);
      setDisplayNum(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, isValidNum, allowContinuousMotion, durationMs]);

  if (!isValidNum) {
    return <span className={className}>{fallback}</span>;
  }

  const formatted = padZero ? String(displayNum).padStart(2, '0') : String(displayNum);
  const hasDenom = typeof denominator === 'number' && Number.isFinite(denominator);
  return (
    <span className={className}>
      {hasDenom ? `${prefix}${formatted}/${denominator}` : `${prefix}${formatted}${suffix}`}
    </span>
  );
}
