import React, { useEffect, useRef } from 'react';
import useReducedMotion from './hooks/useReducedMotion';

/**
 * Section 30 Custom Cursor:
 * - 19x19px circular difference-blend dot -> 52x52px ring over cards, buttons, links, grid figures
 * - Smooth 0.2 rAF lerp
 * - Automatically disabled on coarse pointers / hover:none / reduced motion
 * - Stops animation loop cleanly when inactive or left document
 */
export default function SpatialCursor({ active = true }) {
  const dotRef = useRef(null);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!active || reducedMotion || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const coarseMq = window.matchMedia('(pointer: coarse)');
    const hoverNoneMq = window.matchMedia('(hover: none)');
    if (coarseMq.matches || hoverNoneMq.matches) return undefined;

    let rafId = 0;
    let px = 0;
    let py = 0;
    let cx = 0;
    let cy = 0;
    let seen = false;

    const tick = () => {
      const dot = dotRef.current;
      if (dot && seen) {
        cx += (px - cx) * 0.2;
        cy += (py - cy) * 0.2;
        dot.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      }
      if (seen) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
      }
    };

    const onPointerMove = (e) => {
      if (e.pointerType === 'touch' || coarseMq.matches) return;
      px = e.clientX;
      py = e.clientY;
      const dot = dotRef.current;
      if (!dot) return;
      if (!seen) {
        cx = px;
        cy = py;
        seen = true;
        dot.style.opacity = '1';
        if (!rafId) rafId = window.requestAnimationFrame(tick);
      }
      const isText = Boolean(e.target?.closest?.('input, textarea, select, [contenteditable="true"]'));
      if (isText) {
        dot.style.opacity = '0';
        return;
      }
      dot.style.opacity = '1';
      const wide = Boolean(e.target?.closest?.('.archive-card, a, button, #archive-grid figure'));
      dot.classList.toggle('wide', wide);
    };

    const onPointerLeave = () => {
      seen = false;
      if (dotRef.current) dotRef.current.style.opacity = '0';
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, reducedMotion]);

  if (!active || reducedMotion) return null;

  return <div id="archive-dot" ref={dotRef} aria-hidden="true" />;
}
