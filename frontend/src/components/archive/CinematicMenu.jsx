import React, { useEffect, useRef } from 'react';

/**
 * Section 29 Full-Screen Mask-Reveal Navigation Menu:
 * - #050505 backdrop, clip-path inset(0 0 100% 0) -> inset(0) in 850ms
 * - Large Playfair Display weight 400 links grouped to real Workshop AI destinations
 * - Escape & focus restoration handled cleanly
 */
export default function CinematicMenu({
  open = false,
  features = {},
  menuBtnRef,
  onClose,
  onNavigate,
  onOpenGrid,
}) {
  const firstLinkRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    firstLinkRef.current?.focus?.({ preventScroll: true });
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        menuBtnRef?.current?.focus?.({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, menuBtnRef]);

  const handleLink = (viewId) => {
    onClose?.();
    if (viewId === '__grid__') {
      onOpenGrid?.();
      return;
    }
    onNavigate?.(viewId);
  };

  return (
    <div
      id="archive-menu"
      inert={!open}
      data-testid="archive-cinematic-menu"
    >
      <div className="archive-menu-inner">
        <nav aria-label="Archive navigation">
          <button ref={firstLinkRef} type="button" onClick={() => handleLink('overview')}>
            Overview
          </button>
          <button type="button" onClick={() => handleLink('documents')}>
            Documents
          </button>
          <button type="button" onClick={() => handleLink('chat')}>
            AI Chat
          </button>
          <button type="button" onClick={() => handleLink('studio_hub')}>
            Learning Studio
          </button>
          <button type="button" onClick={() => handleLink('analytics')}>
            Insights
          </button>
          <button type="button" onClick={() => handleLink('__grid__')}>
            The Archive Grid
          </button>
        </nav>

        <div className="archive-menu-secondary" aria-label="Direct module shortcuts">
          <button type="button" onClick={() => handleLink('quiz')}>Quiz Lab</button>
          <button type="button" onClick={() => handleLink('flashcards')}>Flashcards</button>
          <button type="button" onClick={() => handleLink('mindmap')}>Mind Maps</button>
          <button type="button" onClick={() => handleLink('recovery')}>Recovery</button>
          <button type="button" onClick={() => handleLink('voice_tutor')}>Voice Tutor</button>
          <button type="button" onClick={() => handleLink('lessons')}>Visual Lessons</button>
          {features.public_research !== false && (
            <button type="button" onClick={() => handleLink('research')}>Research</button>
          )}
          <button type="button" onClick={() => handleLink('diagnostics')}>Settings &amp; API</button>
        </div>
      </div>

      <div className="archive-menu-addr">
        Workshop AI · Knowledge In Every Dimension
        <br />
        Hybrid RAG · Verbatim Citations · Active Recall
      </div>
    </div>
  );
}
