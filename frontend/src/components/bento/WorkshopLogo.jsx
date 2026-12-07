import React from 'react';

const RAYS = Array.from({ length: 18 }, (_, i) => i * 20);

export default function WorkshopLogo({
  size = 34,
  showWordmark = true,
  subtitle = '',
  inverted = false,
}) {
  return (
    <span className={`workshop-logo-lockup ${inverted ? 'inverted' : ''}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        className="workshop-logo-mark"
        aria-hidden="true"
      >
        <g transform="translate(20 20)">
          {RAYS.map((deg, idx) => (
            <line
              key={deg}
              x1="0"
              y1={idx % 2 === 0 ? '-6.2' : '-8.4'}
              x2="0"
              y2={idx % 2 === 0 ? '-17.5' : '-14.8'}
              transform={`rotate(${deg})`}
              stroke="currentColor"
              strokeWidth={idx % 2 === 0 ? '2' : '1.45'}
              strokeLinecap="round"
            />
          ))}
          <circle cx="0" cy="0" r="3.4" stroke="currentColor" strokeWidth="1.9" fill="none" />
        </g>
      </svg>
      {showWordmark && (
        <span className="workshop-logo-text-group">
          <span className="workshop-wordmark">Workshop AI</span>
          {subtitle && <span className="workshop-tagline">{subtitle}</span>}
        </span>
      )}
    </span>
  );
}
