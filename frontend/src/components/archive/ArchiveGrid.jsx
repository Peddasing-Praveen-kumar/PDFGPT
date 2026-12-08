import React from 'react';

/**
 * Section 25 Responsive Flat-Grid Archive Alternative:
 * Exposes the exact same authorized module/document registry with accessible keyboard selection.
 */
export default function ArchiveGrid({ items = [], resolvedUrls = {}, active = false, inert = true, onSelect }) {
  return (
    <div
      id="archive-grid"
      aria-label="Workshop Knowledge Archive Grid"
      inert={Boolean(inert)}
      data-testid="archive-flat-grid"
    >
      <div className="archive-rows">
        {items.map((item, i) => {
          const src = resolvedUrls[item.id] || item.thumbUrl;
          return (
            <figure
              key={item.id}
              data-idx={i}
              tabIndex={active && !inert ? 0 : -1}
              role="button"
              aria-label={item.title}
              onClick={(e) => onSelect?.(i, e.currentTarget)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect?.(i, e.currentTarget);
                }
              }}
            >
              <img src={src} alt={item.title} draggable={false} />
              <figcaption>{item.title}</figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}
