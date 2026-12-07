import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const GRAPHICS_STORAGE_KEY = 'workshop_ai_graphics_mode';
export const GRAPHICS_MODES = ['essential', 'balanced', 'immersive'];

const MotionPreferencesContext = createContext({
  graphicsMode: 'balanced',
  effectiveMode: 'balanced',
  reducedMotion: false,
  tabVisible: true,
  allow3DTilt: true,
  allowContinuousMotion: true,
  allowWebGLScenes: false,
  setGraphicsMode: () => {},
});

export function MotionPreferencesProvider({ children }) {
  const [graphicsMode, setGraphicsModeState] = useState(() => {
    if (typeof window === 'undefined') return 'balanced';
    try {
      const saved = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
      return GRAPHICS_MODES.includes(saved) ? saved : 'balanced';
    } catch {
      return 'balanced';
    }
  });

  const [reducedMotion, setReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  const [tabVisible, setTabVisible] = useState(() =>
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setReducedMotion(Boolean(e.matches));
    setReducedMotion(Boolean(mq.matches));
    if (mq.addEventListener) {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const onVis = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, graphicsMode);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      const effective = reducedMotion ? 'essential' : graphicsMode;
      document.documentElement.setAttribute('data-graphics', effective);
      document.documentElement.setAttribute('data-reduced-motion', reducedMotion ? 'true' : 'false');
    }
  }, [graphicsMode, reducedMotion]);

  const setGraphicsMode = (nextMode) => {
    if (GRAPHICS_MODES.includes(nextMode)) {
      setGraphicsModeState(nextMode);
    }
  };

  const value = useMemo(() => {
    const effectiveMode = reducedMotion ? 'essential' : graphicsMode;
    return {
      graphicsMode,
      effectiveMode,
      reducedMotion,
      tabVisible,
      allow3DTilt: effectiveMode !== 'essential',
      allowContinuousMotion: effectiveMode !== 'essential' && tabVisible && !reducedMotion,
      allowHeroWebGL: effectiveMode !== 'essential' && !reducedMotion,
      allowWebGLScenes: effectiveMode === 'immersive' && !reducedMotion,
      setGraphicsMode,
    };
  }, [graphicsMode, reducedMotion, tabVisible]);

  return (
    <MotionPreferencesContext.Provider value={value}>
      {children}
    </MotionPreferencesContext.Provider>
  );
}

export function useMotionPreferences() {
  return useContext(MotionPreferencesContext);
}

export default MotionPreferencesProvider;
