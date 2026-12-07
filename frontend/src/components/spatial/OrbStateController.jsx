import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export const ORB_STATES = [
  'IDLE',
  'LISTENING',
  'TRANSCRIBING',
  'UNDERSTANDING',
  'RETRIEVING',
  'GENERATING',
  'SPEAKING',
  'PAUSED',
  'COMPLETED',
  'ERROR',
];

const ALIAS_MAP = {
  idle: 'IDLE',
  listening: 'LISTENING',
  transcribing: 'TRANSCRIBING',
  understanding: 'UNDERSTANDING',
  retrieving: 'RETRIEVING',
  processing: 'GENERATING',
  generating: 'GENERATING',
  speaking: 'SPEAKING',
  paused: 'PAUSED',
  completed: 'COMPLETED',
  error: 'ERROR',
  disabled: 'IDLE',
};

export function normalizeOrbState(raw) {
  const key = String(raw || 'idle').trim().toLowerCase();
  return ALIAS_MAP[key] || 'IDLE';
}

export const ORB_STATE_LABELS = {
  IDLE: 'Idle · Ready',
  LISTENING: 'Listening to voice',
  TRANSCRIBING: 'Transcribing speech',
  UNDERSTANDING: 'Understanding query',
  RETRIEVING: 'Retrieving note passages',
  GENERATING: 'Generating answer',
  SPEAKING: 'Speaking explanation',
  PAUSED: 'Playback paused',
  COMPLETED: 'Lesson step ready',
  ERROR: 'Attention needed',
};

const OrbStateContext = createContext({
  orbState: 'IDLE',
  statusText: 'Ready',
  audioLevel: 0,
  retrievedCount: 0,
  errorDetail: '',
  setOrbTelemetry: () => {},
});

export function OrbStateProvider({ children }) {
  const [telemetry, setTelemetry] = useState({
    orbState: 'IDLE',
    statusText: 'Ready',
    audioLevel: 0,
    retrievedCount: 0,
    errorDetail: '',
  });

  const setOrbTelemetry = useCallback((patch) => {
    setTelemetry((prev) => ({
      ...prev,
      ...(typeof patch === 'function' ? patch(prev) : patch),
    }));
  }, []);

  const value = useMemo(
    () => ({
      ...telemetry,
      setOrbTelemetry,
    }),
    [telemetry, setOrbTelemetry]
  );

  return <OrbStateContext.Provider value={value}>{children}</OrbStateContext.Provider>;
}

export function useOrbState() {
  return useContext(OrbStateContext);
}

export default OrbStateProvider;
