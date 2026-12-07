import React from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * AmbientBackground — Warm ivory architectural daylight canvas (Ember Edition).
 * Zero green washes, purple gradients, or animated distracting blobs behind reading content.
 */
export default function AmbientBackground() {
  const { effectiveMode } = useMotionPreferences();
  return (
    <div
      className={`ember-ambient-backdrop ${effectiveMode === 'essential' ? 'static' : ''}`}
      aria-hidden="true"
    />
  );
}
