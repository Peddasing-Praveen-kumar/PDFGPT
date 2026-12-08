import React, { useEffect } from 'react';
import { ArrowUpRight } from 'lucide-react';

/**
 * Section 27 & 28 FLIP Module Lightbox Preview:
 * Opens directly from the clicked sphere/grid card, displays verified educational summary,
 * routes directly to the authentic functional module, and reverses smoothly cleanly on Close / Escape / scrim.
 */
export default function ModuleLightbox({
  item,
  plateSrc,
  isOpen,
  plateRef,
  closeBtnRef,
  onClose,
  onOpenRoute,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'Tab') {
        const container = plateRef.current;
        if (!container) return;
        const focusables = container.querySelectorAll('button, a');
        if (focusables.length >= 2) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, plateRef]);

  return (
    <div
      id="archive-lit"
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-lit-title"
      inert={!isOpen}
      data-testid="archive-lightbox"
    >
      <div className="archive-lit-scrim" onClick={() => onClose?.()} />
      <div className="archive-plate" ref={plateRef}>
        <div className="archive-shot">
          {(plateSrc || item?.thumbUrl) ? (
            <img id="archive-lit-img" src={plateSrc || item.thumbUrl} alt={item?.title || ''} />
          ) : null}
          <button
            ref={closeBtnRef}
            type="button"
            className="archive-lit-close"
            onClick={() => onClose?.()}
            data-testid="archive-lightbox-close"
          >
            Close
          </button>
        </div>
        <div className="archive-meta">
          <div>
            <h2 id="archive-lit-title">{item?.title || ''}</h2>
            <div id="archive-lit-where">{item?.subtitle || ''}</div>
          </div>
          <div className="archive-lit-right">
            <p id="archive-lit-note">{item?.note || ''}</p>
            {item?.route && (
              <div className="archive-lit-actions">
                <button
                  type="button"
                  className="archive-open-module-btn"
                  data-testid="archive-open-module-btn"
                  onClick={() => onOpenRoute?.(item)}
                >
                  <span>Open {item.title}</span>
                  <ArrowUpRight size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
