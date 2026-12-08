import React from 'react';

/**
 * Reusable Liquid Glass Material & Retro Studio Branding Components.
 * Implements translucent ivory glass with internal highlight, thin crisp border,
 * soft navy contact shadow, pointer-events: none decorative layers, and opaque cream fallback.
 */
export function LiquidGlassSurface({
  as = 'div',
  variant = 'surface',
  className = '',
  children,
  ...rest
}) {
  const Tag = as;
  return (
    <Tag className={`retro-glass retro-glass--${variant} ${className}`.trim()} {...rest}>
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
      {children}
    </div>
  );
}

export function LiquidGlassDialog({ className = '', children, ...rest }) {
  return (
    <div className={`retro-glass retro-glass--dialog motion-modal-pop ${className}`.trim()} {...rest}>
      {children}
    </div>
  );
}

export function GlassButton({
  className = '',
  size = 'md',
  type = 'button',
  icon = null,
  children,
  ...rest
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <button
      type={type}
      className={`retro-glass-btn ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {icon && <span className="retro-glass-btn-icon" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </button>
  );
}

export function GlassIconButton({
  className = '',
  type = 'button',
  children,
  ...rest
}) {
  return (
    <button
      type={type}
      className={`retro-glass-icon-btn ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * Geometric Layered-Chevron Learning Studio Mark (matches the 4 Retro Screenshots).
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
        <span className="retro-studio-brand-text">
          <strong>Learning Studio</strong>
        </span>
      )}
    </span>
  );
}
