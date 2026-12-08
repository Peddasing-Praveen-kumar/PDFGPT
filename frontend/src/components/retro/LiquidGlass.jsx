import React, { useCallback, useEffect, useId, useRef } from 'react';

/**
 * LiquidGlass — Optical Liquid Glass Material System & SVG Refraction Boundary Engine.
 * Mirrors the uploaded Glassy Liquid Footer reference (code.xr):
 *  - Multi-layer optical frost + crisp bevel specular rims + warm ivory / smoked glass
 *  - Pointer-responsive localized glare (--gx, --gy via RAF, zero React state churn)
 *  - Localized click ripple feedback (pointer-events: none)
 *  - Flowing wavy top/bottom meniscus edges with moving specular droplets
 *  - Progressive LiquidThemeSweep SVG wave transition for Light <-> Dark theme toggles
 *
 * Strictly zero displacement distortion is ever applied to readable foreground text.
 */

function triggerOpticalRipple(hostEl, event) {
  if (!hostEl || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const docEl = document.documentElement;
  if (docEl?.getAttribute('data-graphics') === 'essential') return;

  const rect = hostEl.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;

  const ripple = document.createElement('span');
  ripple.className = 'lg-click-ripple';
  ripple.setAttribute('aria-hidden', 'true');
  const diameter = Math.max(rect.width, rect.height) * 0.9;
  ripple.style.width = `${diameter}px`;
  ripple.style.height = `${diameter}px`;
  ripple.style.left = `${x - diameter / 2}px`;
  ripple.style.top = `${y - diameter / 2}px`;
  hostEl.appendChild(ripple);
  window.setTimeout(() => {
    ripple.remove();
  }, 560);
}

export function LiquidGlassSurface({
  as = 'div',
  variant = 'surface',
  className = '',
  interactive = true,
  rippleOnClick = false,
  onPointerMove,
  onPointerDown,
  children,
  ...rest
}) {
  const Tag = as;
  const hostRef = useRef(null);
  const rafRef = useRef(0);

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
      if (!interactive || !hostRef.current) return;
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        const el = hostRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const pctX = ((clientX - rect.left) / rect.width) * 100;
        const pctY = ((clientY - rect.top) / rect.height) * 100;
        el.style.setProperty('--gx', `${pctX.toFixed(1)}%`);
        el.style.setProperty('--gy', `${pctY.toFixed(1)}%`);
      });
    },
    [interactive, onPointerMove],
  );

  const handlePointerDown = useCallback(
    (e) => {
      onPointerDown?.(e);
      if (rippleOnClick && hostRef.current) {
        triggerOpticalRipple(hostRef.current, e);
      }
    },
    [onPointerDown, rippleOnClick],
  );

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <Tag
      ref={hostRef}
      className={`retro-glass retro-glass--${variant} ${className}`.trim()}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      {...rest}
    >
      <span className="retro-glass-bevel" aria-hidden="true" />
      <span className="retro-glass-glare" aria-hidden="true" />
      <span className="retro-glass-content">{children}</span>
    </Tag>
  );
}

export function LiquidGlassInput({
  className = '',
  icon = null,
  ...rest
}) {
  return (
    <span className={`retro-glass-input-wrap ${className}`.trim()}>
      {icon && (
        <span className="retro-glass-input-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <input className="retro-glass-input" {...rest} />
    </span>
  );
}

export function LiquidGlassMenu({ className = '', children, ...rest }) {
  return (
    <div className={`retro-glass retro-glass--menu motion-modal-pop ${className}`.trim()} {...rest}>
      <span className="retro-glass-bevel" aria-hidden="true" />
      <span className="retro-glass-glare" aria-hidden="true" />
      <span className="retro-glass-content">{children}</span>
    </div>
  );
}

export function LiquidGlassDialog({ className = '', children, ...rest }) {
  return (
    <div className={`retro-glass retro-glass--dialog motion-modal-pop ${className}`.trim()} {...rest}>
      <span className="retro-glass-bevel" aria-hidden="true" />
      <span className="retro-glass-glare" aria-hidden="true" />
      <span className="retro-glass-content">{children}</span>
    </div>
  );
}

export function GlassButton({
  className = '',
  size = 'md',
  type = 'button',
  icon = null,
  onPointerMove,
  onPointerDown,
  children,
  ...rest
}) {
  const btnRef = useRef(null);
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';

  const handlePointerMove = useCallback(
    (e) => {
      onPointerMove?.(e);
      const el = btnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      el.style.setProperty('--gx', `${(((e.clientX - rect.left) / rect.width) * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(((e.clientY - rect.top) / rect.height) * 100).toFixed(1)}%`);
    },
    [onPointerMove],
  );

  const handlePointerDown = useCallback(
    (e) => {
      onPointerDown?.(e);
      if (btnRef.current) triggerOpticalRipple(btnRef.current, e);
    },
    [onPointerDown],
  );

  return (
    <button
      ref={btnRef}
      type={type}
      className={`retro-glass-btn ${sizeClass} ${className}`.trim()}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      {...rest}
    >
      {icon && <span className="retro-glass-btn-icon" aria-hidden="true">{icon}</span>}
      <span className="retro-glass-btn-label">{children}</span>
    </button>
  );
}

export function GlassIconButton({
  className = '',
  type = 'button',
  onPointerDown,
  children,
  ...rest
}) {
  const btnRef = useRef(null);
  const handlePointerDown = useCallback(
    (e) => {
      onPointerDown?.(e);
      if (btnRef.current) triggerOpticalRipple(btnRef.current, e);
    },
    [onPointerDown],
  );
  return (
    <button
      ref={btnRef}
      type={type}
      className={`retro-glass-icon-btn ${className}`.trim()}
      onPointerDown={handlePointerDown}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Global hidden SVG definitions for decorative boundary meniscus refraction filters
 * and optical specular gradients. NEVER applied to readable text nodes.
 */
export function LiquidSvgFilters() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
      style={{ position: 'absolute', width: 0, height: 0, pointerEvents: 'none' }}
    >
      <defs>
        <filter id="liquid-meniscus-refract" x="-10%" y="-25%" width="120%" height="150%">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.012 0.028"
            numOctaves="2"
            seed="11"
            result="noise"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="noise"
            scale="5"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>

        <linearGradient id="liquid-meniscus-rim-light" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(255,255,255,0.45)" />
          <stop offset="28%" stopColor="rgba(255,184,107,0.92)" />
          <stop offset="55%" stopColor="rgba(255,255,255,0.98)" />
          <stop offset="82%" stopColor="rgba(255,121,24,0.88)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.5)" />
        </linearGradient>

        <linearGradient id="liquid-meniscus-rim-dark" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="rgba(255,184,107,0.28)" />
          <stop offset="35%" stopColor="rgba(255,249,239,0.75)" />
          <stop offset="68%" stopColor="rgba(255,138,43,0.82)" />
          <stop offset="100%" stopColor="rgba(255,249,239,0.34)" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/**
 * Flowing wavy liquid meniscus boundary crest + moving specular droplet bead.
 * Used at horizon transitions (Hero bottom crest, Footer top wave, Auth liquid stage).
 */
export function LiquidWaveEdge({
  className = '',
  position = 'bottom',
  dark = false,
  subtle = false,
}) {
  const uid = useId().replace(/:/g, '');
  const fillGradId = `liquid-edge-fill-${uid}`;
  const crestId = `liquid-edge-crest-${uid}`;
  const height = subtle ? 30 : 44;

  return (
    <div
      className={`liquid-wave-edge liquid-wave-edge--${position} ${subtle ? 'is-subtle' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 1200 48"
        preserveAspectRatio="none"
        height={height}
        className="liquid-wave-edge-svg"
      >
        <defs>
          <linearGradient id={fillGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={dark ? 'rgba(9,19,38,0.96)' : 'rgba(16,35,68,0.94)'} />
            <stop offset="52%" stopColor={dark ? 'rgba(16,35,68,0.92)' : 'rgba(53,93,140,0.88)'} />
            <stop offset="100%" stopColor={dark ? 'rgba(11,25,50,0.98)' : 'rgba(16,35,68,0.96)'} />
          </linearGradient>
          <linearGradient id={crestId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.65)" />
            <stop offset="30%" stopColor="#FFF9EF" />
            <stop offset="65%" stopColor="#FFB86B" />
            <stop offset="100%" stopColor="#FF7918" />
          </linearGradient>
        </defs>

        <path
          className="liquid-wave-body"
          d="M0,26 C180,8 340,42 540,22 C740,2 960,40 1200,18 L1200,48 L0,48 Z"
          fill={`url(#${fillGradId})`}
        />
        <path
          className="liquid-wave-crest"
          d="M0,26 C180,8 340,42 540,22 C740,2 960,40 1200,18"
          fill="none"
          stroke={`url(#${crestId})`}
          strokeWidth={subtle ? '1.8' : '2.6'}
          strokeLinecap="round"
        />
        <ellipse
          className="liquid-wave-droplet"
          cx="290"
          cy="21"
          rx="14"
          ry="4.5"
          fill={dark ? 'rgba(255, 184, 107, 0.85)' : 'rgba(255, 255, 255, 0.92)'}
        />
      </svg>
    </div>
  );
}

/**
 * Progressive SVG liquid-wave mask sweep for Light <-> Dark transitions,
 * directly implementing the optical smoked-glass curtain sweep in the code.xr reference.
 */
export function LiquidThemeSweep({ active, toTheme }) {
  if (!active) return null;
  const isToDark = toTheme === 'dark';

  return (
    <div
      className={`liquid-theme-sweep ${isToDark ? 'to-dark' : 'to-light'}`}
      data-testid="liquid-theme-sweep"
      aria-hidden="true"
    >
      <svg viewBox="0 0 1440 900" preserveAspectRatio="none" className="liquid-theme-sweep-svg">
        <defs>
          <linearGradient id="sweep-glass-fill" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop
              offset="0%"
              stopColor={isToDark ? 'rgba(11, 25, 50, 0.92)' : 'rgba(255, 249, 239, 0.92)'}
            />
            <stop
              offset="55%"
              stopColor={isToDark ? 'rgba(16, 35, 68, 0.86)' : 'rgba(255, 184, 107, 0.42)'}
            />
            <stop
              offset="100%"
              stopColor={isToDark ? 'rgba(9, 19, 38, 0.96)' : 'rgba(244, 239, 231, 0.94)'}
            />
          </linearGradient>
        </defs>
        <path
          d="M0,180 C280,60 540,260 820,120 C1080,-10 1280,190 1440,95 L1440,900 L0,900 Z"
          fill="url(#sweep-glass-fill)"
        />
        <path
          d="M0,180 C280,60 540,260 820,120 C1080,-10 1280,190 1440,95"
          fill="none"
          stroke={isToDark ? '#FFB86B' : '#FF7918'}
          strokeWidth="6"
          strokeOpacity="0.88"
        />
      </svg>
    </div>
  );
}

/**
 * Geometric Layered-Chevron Learning Studio Mark.
 */
export function StudioLearningLogo({ size = 28, showWordmark = true, compact = false }) {
  return (
    <span className={`retro-studio-brand ${compact ? 'is-compact' : ''}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="retro-studio-brand-svg"
      >
        <path d="M8 9.5L22.5 5L29 11.5L14.5 16L8 9.5Z" fill="#FF7918" />
        <path d="M7 17.5L21.5 13L28 19.5L13.5 24L7 17.5Z" fill="#355D8C" />
        <path d="M8 25.5L22.5 21L29 27.5L14.5 32L8 25.5Z" fill="#102344" />
      </svg>
      {showWordmark && (
        <span className="retro-studio-brand-text flex flex-col leading-tight">
          <strong>PDF<span className="text-[#FF7918]">GPT</span></strong>
          {!compact && <small className="text-[11px] font-semibold opacity-75">Ask Your PDFs Anything.</small>}
        </span>
      )}
    </span>
  );
}

/* Liquid Glass MAX 2.0 Unified Component Semantic Aliases */
export function LiquidAppShell({ className = '', children, ...rest }) {
  return (
    <div className={`liquid-app-shell ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function OpticalGlassLayer({ variant = 'surface', className = '', children, ...rest }) {
  return (
    <LiquidGlassSurface variant={variant} className={className} {...rest}>
      {children}
    </LiquidGlassSurface>
  );
}

export function LiquidRipple({ hostRef }) {
  void hostRef;
  return null;
}

export function GlassSelect({ className = '', children, ...rest }) {
  return (
    <select className={`retro-glass-select select-compact ${className}`.trim()} {...rest}>
      {children}
    </select>
  );
}

export const LiquidWaveBoundary = LiquidWaveEdge;
export const GlassInput = LiquidGlassInput;
export const GlassDialog = LiquidGlassDialog;
export const LiquidThemeTransition = LiquidThemeSweep;
