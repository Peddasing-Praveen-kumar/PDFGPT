import React from 'react';
import { normalizeOrbState } from '../spatial/OrbStateController';

/**
 * AudioVisualizer — Responsive waveform indicator.
 * Uses real microphone AnalyserNode frequency levels when available (`signalSource === 'mic'`),
 * and cleanly communicates state-based harmonic animation when Web SpeechSynthesis does not expose raw samples.
 */
export default function AudioVisualizer({
  orbState = 'IDLE',
  audioLevel = 0,
  frequencyBins = null,
  signalSource = 'state',
  compact = false,
}) {
  const state = normalizeOrbState(orbState);
  const barCount = compact ? 14 : 24;
  const active =
    state === 'LISTENING' ||
    state === 'TRANSCRIBING' ||
    state === 'RETRIEVING' ||
    state === 'GENERATING' ||
    state === 'SPEAKING';

  const bars = Array.from({ length: barCount }, (_, idx) => {
    let pct = 18;
    if (signalSource === 'mic' && Array.isArray(frequencyBins) && frequencyBins.length > 0) {
      const binVal = frequencyBins[idx % frequencyBins.length] || 0;
      pct = Math.min(100, Math.max(16, Math.round(binVal * 100)));
    } else if (signalSource === 'mic' && audioLevel > 0.01) {
      const centerDist = Math.abs(idx - (barCount - 1) / 2) / (barCount / 2);
      pct = Math.min(100, Math.max(18, Math.round((audioLevel * (1.25 - centerDist * 0.55)) * 100)));
    } else if (active) {
      const wave = 0.45 + 0.42 * Math.sin(idx * 0.72);
      pct = Math.round(wave * (state === 'SPEAKING' ? 88 : state === 'GENERATING' ? 76 : 64));
    }
    return pct;
  });

  const caption =
    signalSource === 'mic' && state === 'LISTENING'
      ? 'Live Web Audio amplitude'
      : state === 'SPEAKING'
        ? 'State-driven speech waveform'
        : state === 'TRANSCRIBING'
          ? 'Processing recorded speech'
          : state === 'RETRIEVING'
            ? 'Searching indexed passages'
            : state === 'GENERATING'
              ? 'Synthesizing answer'
              : 'Voice engine standby';

  return (
    <div
      className={`omega-waveform ${compact ? 'compact' : ''} wf-state-${state.toLowerCase()} ${active ? 'active' : ''}`}
      aria-label={caption}
      data-testid="omega-audio-waveform"
    >
      <div className="waveform-bars" aria-hidden="true">
        {bars.map((pct, i) => (
          <span
            key={i}
            className="waveform-bar"
            style={{
              height: `${pct}%`,
              '--wf-delay': `${(i % 7) * 65}ms`,
            }}
          />
        ))}
      </div>
      {!compact && <span className="waveform-caption">{caption}</span>}
    </div>
  );
}
