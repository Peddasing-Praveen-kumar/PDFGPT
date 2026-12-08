import React, { useEffect, useRef, useState } from 'react';
import { useMotionPreferences } from './MotionPreferences';

const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.MODE === 'test';

/**
 * Dimensional calibrated ProgressRing supporting clockwise stroke-dashoffset sweep,
 * synchronized count-up animation, multi-segment breakdown, and reduced-motion safety.
 */
export default function ProgressRing({
  percentage = 0,
  size = 112,
  strokeWidth = 14,
  trackColor = 'var(--surface-muted)',
  strokeColor = 'var(--brand-orange)',
  label = 'Progress',
  sublabel = 'Completed',
  segments = null,
  showCenterText = true,
  durationMs = 1150,
  className = '',
}) {
  const isMissing = percentage === null || percentage === undefined || Number.isNaN(Number(percentage));
  const clamped = isMissing ? 0 : Math.min(100, Math.max(0, Math.round(Number(percentage))));
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const disableAnim = IS_TEST_ENV || effectiveMode === 'essential' || reducedMotion;

  const [animatedPct, setAnimatedPct] = useState(() => (disableAnim ? clamped : 0));
  const prevTargetRef = useRef(disableAnim ? clamped : 0);

  useEffect(() => {
    if (disableAnim || isMissing) {
      prevTargetRef.current = clamped;
      setAnimatedPct(clamped);
      return undefined;
    }

    const from = prevTargetRef.current;
    const to = clamped;
    prevTargetRef.current = to;

    if (from === to && to === 0) {
      setAnimatedPct(0);
      return undefined;
    }

    let rafId = 0;
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const startVal = from === to ? 0 : from;

    const step = () => {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const t = Math.min(1, (now - startTs) / Math.max(300, durationMs));
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (to - startVal) * eased;
      setAnimatedPct(current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      } else {
        setAnimatedPct(to);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [clamped, isMissing, disableAnim, durationMs]);

  const center = 50;
  const radius = Math.max(16, center - strokeWidth / 2 - 4);
  const circumference = 2 * Math.PI * radius;

  const sweepRatio = disableAnim ? 1 : clamped > 0 ? Math.min(1, Math.max(0, animatedPct / Math.max(1, clamped))) : 0;
  const displayNumber = isMissing ? '—' : `${Math.round(animatedPct)}%`;

  const hasMultiSegments = Array.isArray(segments) && segments.length > 0;
  const nonZeroSegs = hasMultiSegments ? segments.filter((s) => Number(s.count) > 0) : [];
  const totalSeg = nonZeroSegs.reduce((s, x) => s + Number(x.count), 0);
  const gapLen = nonZeroSegs.length > 1 ? 2.4 : 0;
  let runningLen = 0;

  const singleTargetLen = (animatedPct / 100) * circumference;

  return (
    <div
      className={`spatial-progress-ring ${className}`.trim()}
      style={{ '--ring-size': `${size}px` }}
      role="img"
      aria-label={isMissing ? `${label}: Not tested` : `${label}: ${clamped}%`}
    >
      <svg viewBox="0 0 100 100" className="spatial-ring-svg">
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke={trackColor}
          strokeWidth={strokeWidth}
        />
        {nonZeroSegs.length > 0 && totalSeg > 0 ? (
          nonZeroSegs.map((seg) => {
            const rawLen = (Number(seg.count) / totalSeg) * circumference * sweepRatio;
            const drawLen = Math.max(0, rawLen - (rawLen > gapLen * 1.4 ? gapLen : 0));
            const offset = -runningLen;
            runningLen += rawLen;
            if (drawLen <= 0.4) return null;
            return (
              <circle
                key={seg.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="butt"
                strokeDasharray={`${drawLen} ${circumference}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${center} ${center})`}
                className="haven-donut-seg"
              />
            );
          })
        ) : (
          !isMissing && (
            <circle
              cx={center}
              cy={center}
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth={strokeWidth}
              strokeLinecap={clamped > 0 ? 'round' : 'butt'}
              strokeDasharray={`${singleTargetLen} ${circumference}`}
              transform={`rotate(-90 ${center} ${center})`}
              className="haven-donut-seg"
            />
          )
        )}
      </svg>
      {showCenterText && (
        <div className="spatial-ring-center">
          <strong className="mono-num">{displayNumber}</strong>
          {sublabel && <span>{sublabel}</span>}
        </div>
      )}
    </div>
  );
}
