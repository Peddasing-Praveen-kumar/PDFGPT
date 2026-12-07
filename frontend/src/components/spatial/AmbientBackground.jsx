import React from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * AmbientBackground — Soft atmospheric pastel lavender, peach, and glacier light layer
 * positioned strictly behind the outer workspace shell. Disabled cleanly in Essential / reduced motion.
 */
export default function AmbientBackground() {
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();

  if (effectiveMode === 'essential') {
    return <div className="omega-ambient-canvas omega-ambient-static" aria-hidden="true" />;
  }

  return (
    <div
      className={`omega-ambient-canvas ${allowContinuousMotion ? 'omega-ambient-animated' : 'omega-ambient-static'}`}
      aria-hidden="true"
    >
      <span className="ambient-mesh mesh-lavender" />
      <span className="ambient-mesh mesh-peach" />
      <span className="ambient-mesh mesh-rose" />
      <span className="ambient-grain-overlay" />
    </div>
  );
}
