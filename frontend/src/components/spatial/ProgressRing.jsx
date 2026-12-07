import React from 'react';

/**
 * Dimensional calibrated ProgressRing with aligned tabular numerals (never tilted or distorted).
 */
export default function ProgressRing({
  percentage = 0,
  size = 96,
  strokeWidth = 10,
  trackColor = 'var(--surface-subtle)',
  strokeColor = 'var(--electric-blue)',
  label = 'Progress',
  sublabel = '',
  segments = null,
  className = '',
}) {
  const clamped = Math.min(100, Math.max(0, Number(percentage) || 0));
  const center = 50;
  const radius = Math.max(20, center - strokeWidth / 2 - 4);
  const circumference = 2 * Math.PI * radius;

  const hasMultiSegments = Array.isArray(segments) && segments.length > 0;
  const totalSeg = hasMultiSegments ? segments.reduce((s, x) => s + (Number(x.count) || 0), 0) : 0;
  let runningPct = 0;

  return (
    <div
      className={`spatial-progress-ring ${className}`.trim()}
      style={{ '--ring-size': `${size}px` }}
      role="img"
      aria-label={`${label}: ${clamped}%`}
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
        {hasMultiSegments && totalSeg > 0 ? (
          segments.map((seg) => {
            const pct = (seg.count / totalSeg) * 100;
            const dash = (pct / 100) * circumference;
            const offset = -((runningPct / 100) * circumference);
            runningPct += pct;
            return (
              <circle
                key={seg.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
                transform={`rotate(-90 ${center} ${center})`}
              />
            );
          })
        ) : (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
      </svg>
      <div className="spatial-ring-center">
        <strong className="mono-num">{clamped}%</strong>
        {sublabel && <span>{sublabel}</span>}
      </div>
    </div>
  );
}
