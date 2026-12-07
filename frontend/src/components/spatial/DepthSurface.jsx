import React from 'react';
import { CheckCircle2, Circle } from 'lucide-react';

/**
 * DepthSurface establishes the 4-level visual elevation hierarchy:
 * 0 = canvas backdrop, 1 = reading surface, 2 = interactive card, 3 = featured 3D object, 4 = dialog/overlay.
 */
export function DepthSurface({
  level = 1,
  as = 'div',
  className = '',
  children,
  ...rest
}) {
  const Tag = as;
  return (
    <Tag className={`depth-surface depth-level-${level} ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

export function SpatialButton({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) {
  const sizeClass = size === 'sm' ? 'btn-sm' : size === 'lg' ? 'btn-lg' : '';
  return (
    <button
      type={type}
      className={`btn btn-${variant} ${sizeClass} spatial-btn ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}

export function LayeredPanel({
  title,
  subtitle,
  action,
  className = '',
  children,
}) {
  return (
    <section className={`bento-card layered-panel depth-level-2 ${className}`.trim()}>
      {(title || action) && (
        <div className="bento-card-head">
          <div>
            {subtitle && <span className="bento-sub-label">{subtitle}</span>}
            {title && <h2>{title}</h2>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function LearningMilestone({
  index,
  title,
  category,
  completed = false,
  current = false,
  className = '',
  children,
}) {
  const stateClass = completed ? 'done' : current ? 'current' : 'upcoming';
  return (
    <div className={`learning-milestone-node ${stateClass} ${className}`.trim()}>
      <div className="milestone-spine-indicator" aria-hidden="true">
        <span className="milestone-dot">
          {completed ? <CheckCircle2 size={15} /> : current ? <span>{index + 1}</span> : <Circle size={13} />}
        </span>
      </div>
      <div className="milestone-spatial-body">
        <div className="milestone-meta-top">
          <span className="milestone-state-pill">
            {completed ? 'Completed' : current ? 'Current focus' : 'Upcoming'}
          </span>
          {category && <span className="pill-subtle">{category}</span>}
        </div>
        {title && <h4>{title}</h4>}
        {children}
      </div>
    </div>
  );
}

export default DepthSurface;
