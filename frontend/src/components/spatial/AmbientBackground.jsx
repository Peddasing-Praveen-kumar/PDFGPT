import React, { useEffect, useState } from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * Layer 1 — Uilora Paper Glass Dotted Environment & Blurred Color Blobs.
 * Preserves exact dotted paper pattern (radial-gradient #cbd5e1 2px / 30px),
 * blue upper-left blob, pink lower-right blob, and subtle Workshop AI orange highlight.
 * Automatically pauses animations when tab is hidden, reduced-motion is preferred, or graphics mode is Essential.
 */
export function PaperGlassEnvironment() {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const [tabHidden, setTabHidden] = useState(() =>
    typeof document !== 'undefined' ? Boolean(document.hidden) : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setTabHidden(Boolean(document.hidden));
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const animateBlobs = effectiveMode !== 'essential' && !reducedMotion && !tabHidden;

  return (
    <div
      className={`ember-ambient-backdrop pg-environment bg-dots ${!animateBlobs ? 'is-paused' : ''}`.trim()}
      data-testid="paper-glass-environment"
      aria-hidden="true"
    >
      {/* Uilora Glass Source Environmental Blobs (non-interactive) */}
      <div className={`pg-blob pg-blob--blue ${animateBlobs ? 'pg-blob-pulse' : ''}`} />
      <div className={`pg-blob pg-blob--pink ${animateBlobs ? 'pg-blob-pulse-delayed' : ''}`} />
      <div className="pg-blob pg-blob--orange" />
    </div>
  );
}

export default PaperGlassEnvironment;
