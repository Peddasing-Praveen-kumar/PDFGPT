import React, { useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

/**
 * Global Reusable Ember Button System (Presentation-only layer).
 * Preserves native button type, disabled semantics, single-handler execution,
 * keyboard Enter/Space operation, and non-blocking pointer-events: none sheen/ripple overlays.
 */
function EmberButtonBase({
  variant = 'ember-primary',
  size = 'md',
  loading = false,
  success = false,
  icon = null,
  trailingIcon = null,
  className = '',
  type = 'button',
  disabled = false,
  onPointerDown,
  children,
  ...rest
}) {
  const [rippleKey, setRippleKey] = useState(0);
  const [rippleCoords, setRippleCoords] = useState({ x: 50, y: 50 });

  const handlePointerDown = (e) => {
    onPointerDown?.(e);
    if (disabled || loading) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
      const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
      setRippleCoords({ x, y });
      setRippleKey((k) => k + 1);
    }
  };

  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onPointerDown={handlePointerDown}
      className={`btn ember-btn ${variant} ${sizeClass} ${loading ? 'is-loading' : ''} ${success ? 'is-success' : ''} ${className}`.trim()}
      {...rest}
    >
      <span className="ember-btn-sheen" aria-hidden="true" />
      {rippleKey > 0 && (
        <span
          key={rippleKey}
          className="ember-btn-ripple"
          style={{ left: `${rippleCoords.x}%`, top: `${rippleCoords.y}%` }}
          aria-hidden="true"
        />
      )}
      <span className="ember-btn-content">
        {loading ? (
          <Loader2 size={15} className="spin" aria-hidden="true" />
        ) : success ? (
          <Check size={15} aria-hidden="true" />
        ) : (
          icon && <span className="ember-btn-icon">{icon}</span>
        )}
        <span className="ember-btn-label">{children}</span>
        {trailingIcon && !loading && (
          <span className="ember-btn-trailing">{trailingIcon}</span>
        )}
      </span>
    </button>
  );
}

export function EmberPrimaryButton(props) {
  return <EmberButtonBase variant="btn-primary ember-primary" {...props} />;
}

export function GraphiteButton(props) {
  return <EmberButtonBase variant="btn-graphite ember-graphite" {...props} />;
}

export function GlassButton(props) {
  return <EmberButtonBase variant="btn-secondary ember-glass" {...props} />;
}

export function GhostButton(props) {
  return <EmberButtonBase variant="btn-ghost ember-ghost" {...props} />;
}

export function IconButton({ className = '', children, ...props }) {
  return (
    <button
      type={props.type || 'button'}
      className={`icon-pill-btn ember-icon-btn ${className}`.trim()}
      {...props}
    >
      {children}
    </button>
  );
}

export function DestructiveButton(props) {
  return <EmberButtonBase variant="btn-danger ember-destructive" {...props} />;
}

export default EmberButtonBase;
