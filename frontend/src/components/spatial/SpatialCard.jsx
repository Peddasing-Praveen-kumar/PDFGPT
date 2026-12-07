import React, { useEffect, useRef } from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * SpatialCard — Controlled CSS 3D tilt (3–5 deg) + soft directional glare on fine-pointer hover.
 * Uses requestAnimationFrame & CSS custom properties directly on DOM so React never re-renders on pointermove.
 * Never apply to long-form prose or chat bubbles (reading surfaces stay flat).
 */
export default function SpatialCard({
  as = 'div',
  className = '',
  maxTilt = 4.5,
  disabled = false,
  children,
  onPointerMove,
  onPointerLeave,
  ...rest
}) {
  const Tag = as;
  const cardRef = useRef(null);
  const rafRef = useRef(0);
  const { allow3DTilt } = useMotionPreferences();

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const supportsFinePointer = () => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    } catch {
      return false;
    }
  };

  const handleMove = (e) => {
    onPointerMove?.(e);
    if (disabled || !allow3DTilt || !supportsFinePointer() || !cardRef.current) return;

    const el = cardRef.current;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const px = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    const py = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
    const ry = ((px - 0.5) * 2 * maxTilt).toFixed(2);
    const rx = ((0.5 - py) * 2 * maxTilt).toFixed(2);
    const glareX = `${Math.round(px * 100)}%`;
    const glareY = `${Math.round(py * 100)}%`;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!cardRef.current) return;
      cardRef.current.style.setProperty('--tilt-rx', `${rx}deg`);
      cardRef.current.style.setProperty('--tilt-ry', `${ry}deg`);
      cardRef.current.style.setProperty('--glare-x', glareX);
      cardRef.current.style.setProperty('--glare-y', glareY);
      cardRef.current.style.setProperty('--glare-opacity', '1');
    });
  };

  const handleLeave = (e) => {
    onPointerLeave?.(e);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (cardRef.current) {
      cardRef.current.style.setProperty('--tilt-rx', '0deg');
      cardRef.current.style.setProperty('--tilt-ry', '0deg');
      cardRef.current.style.setProperty('--glare-opacity', '0');
    }
  };

  return (
    <Tag
      ref={cardRef}
      className={`spatial-card ${allow3DTilt && !disabled ? 'spatial-card-interactive' : 'spatial-card-flat'} ${className}`.trim()}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      {...rest}
    >
      {children}
    </Tag>
  );
}
