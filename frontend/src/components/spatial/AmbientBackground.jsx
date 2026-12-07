import React from 'react';
import { useMotionPreferences } from './MotionPreferences';

/**
 * AmbientBackground — Quiet botanical warm-gray architectural lighting backdrop.
 * Zero purple blobs or distracting moving washes behind content.
 */
export default function AmbientBackground() {
  const { effectiveMode } = useMotionPreferences();
  return (
    <div
      className={`haven-ambient-backdrop ${effectiveMode === 'essential' ? 'static' : ''}`}
      aria-hidden="true"
    />
  );
}
