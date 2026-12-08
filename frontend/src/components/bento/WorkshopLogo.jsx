import React from 'react';
import { LightSweep } from '../motion/MotionEngine';

const APERTURE_TICKS = [0, 45, 90, 135, 180, 225, 270, 315];

/**
 * Original Workshop AI — Ember geometric precision mark:
 * Calibrated aperture ring with orbital ticks around an inner faceted amber prism core.
 */
export default function WorkshopLogo({
  size = 34,
  showWordmark = true,
  subtitle = '',
  inverted = false,
  animated = true,
  sweep = false,
}) {
  return (
    <span
      className={`workshop-logo-lockup ${inverted ? 'inverted' : ''} ${
        animated ? 'is-animated' : ''
      } ${sweep ? 'motion-sweep-host' : ''}`}
    >
      {sweep && <LightSweep trigger="mount" />}
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        className="workshop-logo-mark"
        aria-hidden="true"
      >
        <g transform="translate(20 20)">
          <circle
            cx="0"
            cy="0"
            r="15.5"
            pathLength="1"
            className="logo-draw-stroke"
            stroke="currentColor"
            strokeOpacity="0.24"
            strokeWidth="1.4"
          />
          <circle
            cx="0"
            cy="0"
            r="11.2"
            className="logo-aperture-draw"
            stroke="#F97316"
            strokeWidth="1.8"
            strokeDasharray="19 8"
          />
          {APERTURE_TICKS.map((deg, idx) => (
            <line
              key={deg}
              x1="0"
              y1={idx % 2 === 0 ? '-13.2' : '-14.2'}
              x2="0"
              y2={idx % 2 === 0 ? '-17.5' : '-16.6'}
              transform={`rotate(${deg})`}
              stroke={idx % 2 === 0 ? '#F97316' : 'currentColor'}
              strokeOpacity={idx % 2 === 0 ? '0.95' : '0.45'}
              strokeWidth={idx % 2 === 0 ? '1.9' : '1.3'}
              strokeLinecap="round"
            />
          ))}
          <polygon
            points="0,-5.4 5.4,0 0,5.4 -5.4,0"
            fill="#F97316"
          />
          <circle cx="0" cy="0" r="1.9" fill={inverted ? '#161616' : '#F5F3EF'} />
        </g>
      </svg>
      {showWordmark && (
        <span className="workshop-logo-text-group">
          <span className="workshop-wordmark">PDF<span style={{ color: '#FF7918' }}>GPT</span></span>
          {subtitle && <span className="workshop-tagline">{subtitle}</span>}
        </span>
      )}
    </span>
  );
}
