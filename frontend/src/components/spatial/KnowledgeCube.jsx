import React, { useEffect, useRef, useState } from 'react';
import { useMotionPreferences } from './MotionPreferences';

const FACES = [
  { id: 'front', label: 'PDF', caption: 'Handouts', tone: 'gold' },
  { id: 'right', label: 'AI', caption: 'Verified RAG', tone: 'periwinkle' },
  { id: 'back', label: 'Q&A', caption: 'Citations', tone: 'white' },
  { id: 'left', label: 'Learn', caption: 'Recovery', tone: 'orchid' },
  { id: 'top', label: 'Notes', caption: 'Index', tone: 'peach' },
  { id: 'bottom', label: 'Review', caption: 'SM-2', tone: 'mint' },
];

/**
 * Interactive 6-face CSS 3D rotating Knowledge Cube inspired by Workshop AI's educational world.
 * Uses CSS preserve-3d + GPU transforms; pauses offscreen, hidden tab, hover, focus, or Essential/reduced motion.
 */
export default function KnowledgeCube({ size = 148, className = '', interactive = true }) {
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();
  const rootRef = useRef(null);
  const cubeRef = useRef(null);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, rotX: -20, rotY: 32 });
  const [inView, setInView] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !rootRef.current) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.1 }
    );
    obs.observe(rootRef.current);
    return () => obs.disconnect();
  }, []);

  const applyAngles = (rx, ry) => {
    if (!cubeRef.current) return;
    cubeRef.current.style.setProperty('--cube-rx', `${rx}deg`);
    cubeRef.current.style.setProperty('--cube-ry', `${ry}deg`);
  };

  const handlePointerDown = (e) => {
    if (!interactive || effectiveMode === 'essential') return;
    dragRef.current.active = true;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    setHovered(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    dragRef.current.startX = e.clientX;
    dragRef.current.startY = e.clientY;
    dragRef.current.rotY += dx * 0.65;
    dragRef.current.rotX = Math.max(-65, Math.min(65, dragRef.current.rotX - dy * 0.55));
    applyAngles(dragRef.current.rotX, dragRef.current.rotY);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleKeyDown = (e) => {
    if (!interactive) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      dragRef.current.rotY += 45;
      applyAngles(dragRef.current.rotX, dragRef.current.rotY);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      dragRef.current.rotY -= 45;
      applyAngles(dragRef.current.rotX, dragRef.current.rotY);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      dragRef.current.rotX = Math.min(60, dragRef.current.rotX + 30);
      applyAngles(dragRef.current.rotX, dragRef.current.rotY);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      dragRef.current.rotX = Math.max(-60, dragRef.current.rotX - 30);
      applyAngles(dragRef.current.rotX, dragRef.current.rotY);
    }
  };

  const isAnimating = allowContinuousMotion && inView && !hovered;
  const half = Math.round(size / 2);

  return (
    <div
      ref={rootRef}
      className={`knowledge-cube-stage ${isAnimating ? 'is-rotating' : 'is-paused'} mode-${effectiveMode} ${className}`.trim()}
      style={{ '--cube-size': `${size}px`, '--cube-half': `${half}px` }}
      role={interactive ? 'group' : undefined}
      aria-label="Interactive 3D Knowledge Cube (PDF, AI, Q&A, Learn, Notes, Review). Drag or use arrow keys to inspect faces."
      tabIndex={interactive ? 0 : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        dragRef.current.active = false;
        setHovered(false);
      }}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onKeyDown={handleKeyDown}
    >
      <div className="knowledge-cube-scene">
        <div ref={cubeRef} className="knowledge-cube-body">
          {FACES.map((face) => (
            <div
              key={face.id}
              className={`cube-face cube-face-${face.id} cube-tone-${face.tone}`}
            >
              <span className="cube-face-label">{face.label}</span>
              <span className="cube-face-cap">{face.caption}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="knowledge-cube-shadow" aria-hidden="true" />
    </div>
  );
}
