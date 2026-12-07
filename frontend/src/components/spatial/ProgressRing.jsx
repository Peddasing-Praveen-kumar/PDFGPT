import React from 'react';

/**
 * Dimensional calibrated ProgressRing supporting Haven muted pastel segments
 * with crisp gaps, initial entrance stroke sweep, and tabular numerals.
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
  className = '',
}) {
  const clamped = Math.min(100, Math.max(0, Number(percentage) || 0));
  const center = 50;
  const radius = Math.max(20, center - strokeWidth / 2 - 4);
  const circumference = 2 * Math.PI * radius;

  const hasMultiSegments = Array.isArray(segments) && segments.length > 0;
  const nonZeroSegs = hasMultiSegments ? segments.filter((s) => Number(s.count) > 0) : [];
  const totalSeg = nonZeroSegs.reduce((s, x) => s + Number(x.count), 0);
  const gapLen = nonZeroSegs.length > 1 ? 2.4 : 0;
  let runningLen = 0;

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
        {nonZeroSegs.length > 0 && totalSeg > 0 ? (
          nonZeroSegs.map((seg) => {
            const rawLen = (Number(seg.count) / totalSeg) * circumference;
            const drawLen = Math.max(2, rawLen - gapLen);
            const offset = -runningLen;
            runningLen += rawLen;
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
            className="haven-donut-seg"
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
