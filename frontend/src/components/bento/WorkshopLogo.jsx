import React from 'react';

export default function WorkshopLogo({ size = 34, showWordmark = true, subtitle = '' }) {
  return (
    <span className="workshop-logo-lockup">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        className="workshop-logo-mark"
        aria-hidden="true"
      >
        <rect width="36" height="36" rx="11" className="logo-bg-rect" />
        <circle cx="13" cy="14.5" r="3.4" fill="#97B5FA" />
        <circle cx="23" cy="14.5" r="3.4" fill="#EFBE50" />
        <path
          d="M16.2 14.5h3.6M13.2 18.2L18 24l4.8-5.8"
          className="logo-stroke-path"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="18" cy="24.5" r="2.5" fill="#E995F5" />
      </svg>
      {showWordmark && (
        <span className="workshop-logo-text-group">
          <span className="workshop-wordmark">workshop.</span>
          {subtitle && <span className="workshop-tagline">{subtitle}</span>}
        </span>
      )}
    </span>
  );
}
