/* From Uiverse.io by SmookyDev - https://uiverse.io/SmookyDev/sharp-stingray-58 */
/* MIT License, Copyright (c) SmookyDev (SMOOKY DEV) */

import React, { useCallback, useId, useRef } from 'react';
import { Check, Loader2 } from 'lucide-react';

const WAVE_LAYER_PATH =
  'M 0 305.9828838196134 Q 227.6031525693441 450 600 302.17553022897005 Q 1010.7738828515054 450 1200 343.3024459932802 Q 1379.4406250195766 450 1800 320.38902780838214 Q 2153.573162029817 450 2400 314.38564046970816 L 2400 800 L 0 800 L 0 340.3112176762882 Z';

const FOREGROUND_WAVE_PATH =
  'M0,288L9.2,250.7C18.5,213,37,139,55,133.3C73.8,128,92,192,111,224C129.2,256,148,256,166,256C184.6,256,203,256,222,250.7C240,245,258,235,277,213.3C295.4,192,314,160,332,170.7C350.8,181,369,235,388,229.3C406.2,224,425,160,443,122.7C461.5,85,480,75,498,74.7C516.9,75,535,85,554,101.3C572.3,117,591,139,609,170.7C627.7,203,646,245,665,256C683.1,267,702,245,720,245.3C738.5,245,757,267,775,266.7C793.8,267,812,245,831,234.7C849.2,224,868,224,886,218.7C904.6,213,923,203,942,170.7C960,139,978,85,997,53.3C1015.4,21,1034,11,1052,48C1070.8,85,1089,171,1108,197.3C1126.2,224,1145,192,1163,197.3C1181.5,203,1200,245,1218,224C1236.9,203,1255,117,1274,106.7C1292.3,96,1311,160,1329,170.7C1347.7,181,1366,139,1385,128C1403.1,117,1422,139,1431,149.3L1440,160L1440,320L1430.8,320C1421.5,320,1403,320,1385,320C1366.2,320,1348,320,1329,320C1310.8,320,1292,320,1274,320C1255.4,320,1237,320,1218,320C1200,320,1182,320,1163,320C1144.6,320,1126,320,1108,320C1089.2,320,1071,320,1052,320C1033.8,320,1015,320,997,320C978.5,320,960,320,942,320C923.1,320,905,320,886,320C867.7,320,849,320,831,320C812.3,320,794,320,775,320C756.9,320,738,320,720,320C701.5,320,683,320,665,320C646.2,320,628,320,609,320C590.8,320,572,320,554,320C535.4,320,517,320,498,320C480,320,462,320,443,320C424.6,320,406,320,388,320C369.2,320,351,320,332,320C313.8,320,295,320,277,320C258.5,320,240,320,222,320C203.1,320,185,320,166,320C147.7,320,129,320,111,320C92.3,320,74,320,55,320C36.9,320,18,320,9,320L0,320Z';

/**
 * Reusable React adaptation of SmookyDev's Uiverse button (sharp-stingray-58).
 * - Uses React.useId() for collision-free SVG linearGradient references across multiple instances
 * - Wraps animated wave layers inside pointer-events: none and exposes a single screen-reader name
 * - Separates physical press/release wrapper from internal wave translations
 * - Safely gates reflection behind `enableReflection` (disabled in toolbars, compact forms, and mobile)
 */
export default function LiquidWaveButton({
  initialLabel,
  hoverLabel,
  loadingLabel,
  icon = null,
  type = 'button',
  disabled = false,
  loading = false,
  success = false,
  size = 'md',
  enableReflection = false,
  className = '',
  'aria-label': ariaLabel,
  children,
  ...rest
}) {
  const uid = useId();
  const gradId = `sssurf-grad-${uid.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const btnRef = useRef(null);

  const handlePointerMove = useCallback((e) => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    el.style.setProperty('--gx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
    el.style.setProperty('--gy', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
  }, []);

  const handlePointerDown = useCallback((e) => {
    const el = btnRef.current;
    if (!el || typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (document.documentElement?.getAttribute('data-graphics') === 'essential') return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const r = document.createElement('span');
    r.className = 'lg-click-ripple';
    r.setAttribute('aria-hidden', 'true');
    const d = Math.max(rect.width, rect.height) * 0.9;
    r.style.width = `${d}px`;
    r.style.height = `${d}px`;
    r.style.left = `${e.clientX - rect.left - d / 2}px`;
    r.style.top = `${e.clientY - rect.top - d / 2}px`;
    el.appendChild(r);
    window.setTimeout(() => r.remove(), 560);
  }, []);

  const { onPointerMove: userMove, onPointerDown: userDown, ...buttonRest } = rest;

  const primaryText = loading
    ? loadingLabel || initialLabel || (typeof children === 'string' ? children : 'Working...')
    : initialLabel || (typeof children === 'string' ? children : 'Action');
  const secondaryText = loading ? primaryText : hoverLabel || primaryText;
  const accessibleName =
    ariaLabel ||
    (loading ? loadingLabel || primaryText : initialLabel || (typeof children === 'string' ? children : 'Action'));

  const sizeClass =
    size === 'sm' ? 'lwb-size-sm' : size === 'lg' ? 'lwb-size-lg' : 'lwb-size-md';

  return (
    <span
      className={`lwb-shell ${sizeClass} ${enableReflection ? 'lwb-with-reflection' : ''} ${
        disabled ? 'is-disabled' : ''
      } ${loading ? 'is-loading' : ''} ${success ? 'is-success' : ''} ${className}`.trim()}
    >
      <button
        ref={btnRef}
        type={type}
        disabled={disabled || loading}
        aria-label={accessibleName}
        className="lwb-btn"
        onPointerMove={(e) => {
          handlePointerMove(e);
          userMove?.(e);
        }}
        onPointerDown={(e) => {
          handlePointerDown(e);
          userDown?.(e);
        }}
        {...buttonRest}
      >
        <span className="lwb-optical-glint" aria-hidden="true" />
        <span className="visually-hidden">{accessibleName}</span>

        <span className="lwb-label-track" aria-hidden="true">
          <span className="lwb-label-initial">
            {loading ? (
              <Loader2 size={15} className="spin" />
            ) : success ? (
              <Check size={15} />
            ) : (
              icon
            )}
            <span>{primaryText}</span>
          </span>
          <span className="lwb-label-hover">
            {loading ? (
              <Loader2 size={15} className="spin" />
            ) : success ? (
              <Check size={15} />
            ) : (
              icon
            )}
            <span>{secondaryText}</span>
          </span>
        </span>

        {/* Original SmookyDev 7-layer SVG wave backdrop (unique gradient ID per instance) */}
        <svg
          className="lwb-wave-backdrop"
          viewBox="0 0 2400 800"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} y2="100%" x2="50%" y1="0%" x1="50%">
              <stop offset="0%" stopOpacity="1" stopColor="hsl(37, 99%, 67%)" />
              <stop offset="100%" stopOpacity="1" stopColor="hsl(316, 73%, 52%)" />
            </linearGradient>
          </defs>
          <g transform="matrix(1,0,0,1,0,-91.0877685546875)" fill={`url(#${gradId})`}>
            <path opacity="0.05" transform="matrix(1,0,0,1,0,35)" d={WAVE_LAYER_PATH} />
            <path opacity="0.21" transform="matrix(1,0,0,1,0,70)" d={WAVE_LAYER_PATH} />
            <path opacity="0.37" transform="matrix(1,0,0,1,0,105)" d={WAVE_LAYER_PATH} />
            <path opacity="0.53" transform="matrix(1,0,0,1,0,140)" d={WAVE_LAYER_PATH} />
            <path opacity="0.68" transform="matrix(1,0,0,1,0,175)" d={WAVE_LAYER_PATH} />
            <path opacity="0.84" transform="matrix(1,0,0,1,0,210)" d={WAVE_LAYER_PATH} />
            <path opacity="1" transform="matrix(1,0,0,1,0,245)" d={WAVE_LAYER_PATH} />
          </g>
        </svg>

        {/* Original SmookyDev foreground red crest wave */}
        <svg
          className="lwb-wave-foreground"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path d={FOREGROUND_WAVE_PATH} fillOpacity="1" />
        </svg>
      </button>
    </span>
  );
}
