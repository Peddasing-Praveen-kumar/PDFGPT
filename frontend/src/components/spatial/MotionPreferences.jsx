import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const GRAPHICS_STORAGE_KEY = 'workshop_ai_graphics_mode';
const QUALITY_TIER_KEY = 'workshop_omega_quality_tier';

export const GRAPHICS_MODES = ['essential', 'balanced', 'immersive'];
export const OMEGA_QUALITY_TIERS = ['auto', 'low', 'medium', 'high', 'ultra'];

function tierToBaseMode(tier) {
  if (tier === 'low') return 'essential';
  if (tier === 'high' || tier === 'ultra') return 'immersive';
  return 'balanced';
}

const MotionPreferencesContext = createContext({
  graphicsMode: 'balanced',
  effectiveMode: 'balanced',
  qualityTier: 'auto',
  measuredFps: 60,
  reducedMotion: false,
  tabVisible: true,
  allow3DTilt: true,
  allowContinuousMotion: true,
  allowHeroWebGL: true,
  allowWebGLScenes: false,
  maxDpr: 1.5,
  particleCount: 48,
  setGraphicsMode: () => {},
  setQualityTier: () => {},
});

export function MotionPreferencesProvider({ children }) {
  const [qualityTier, setQualityTierState] = useState(() => {
    if (typeof window === 'undefined') return 'auto';
    try {
      const saved = window.localStorage.getItem(QUALITY_TIER_KEY);
      return OMEGA_QUALITY_TIERS.includes(saved) ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });

  const [graphicsMode, setGraphicsModeState] = useState(() => {
    if (typeof window === 'undefined') return 'balanced';
    try {
      const saved = window.localStorage.getItem(GRAPHICS_STORAGE_KEY);
      return GRAPHICS_MODES.includes(saved) ? saved : 'balanced';
    } catch {
      return 'balanced';
    }
  });

  const [measuredFps, setMeasuredFps] = useState(60);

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

  // Honest lightweight startup frame-pacing probe for AUTO graphics tuning
  useEffect(() => {
    if (
      qualityTier !== 'auto' ||
      reducedMotion ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    ) {
      return undefined;
    }
    let frames = 0;
    let rafId = 0;
    const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const sample = () => {
      frames += 1;
      const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTs;
      if (elapsed >= 450 || frames >= 32) {
        const fps = elapsed > 0 ? Math.min(120, Math.round((frames * 1000) / elapsed)) : 60;
        setMeasuredFps(fps);
        return;
      }
      rafId = window.requestAnimationFrame(sample);
    };
    rafId = window.requestAnimationFrame(sample);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [qualityTier, reducedMotion]);

  useEffect(() => {
    try {
      window.localStorage.setItem(GRAPHICS_STORAGE_KEY, graphicsMode);
      window.localStorage.setItem(QUALITY_TIER_KEY, qualityTier);
    } catch {
      // Ignore storage errors
    }
    if (typeof document !== 'undefined') {
      const effective = reducedMotion ? 'essential' : graphicsMode;
      document.documentElement.setAttribute('data-graphics', effective);
      document.documentElement.setAttribute('data-quality-tier', reducedMotion ? 'low' : qualityTier);
      document.documentElement.setAttribute('data-reduced-motion', reducedMotion ? 'true' : 'false');
    }
  }, [graphicsMode, qualityTier, reducedMotion]);

  const setGraphicsMode = (nextMode) => {
    if (GRAPHICS_MODES.includes(nextMode)) {
      setGraphicsModeState(nextMode);
      if (nextMode === 'essential') setQualityTierState('low');
      else if (nextMode === 'balanced') setQualityTierState('medium');
      else if (nextMode === 'immersive') setQualityTierState('high');
    }
  };

  const setQualityTier = (nextTier) => {
    if (OMEGA_QUALITY_TIERS.includes(nextTier)) {
      setQualityTierState(nextTier);
      if (nextTier !== 'auto') {
        setGraphicsModeState(tierToBaseMode(nextTier));
      } else {
        setGraphicsModeState(measuredFps < 28 ? 'essential' : measuredFps >= 48 ? 'balanced' : 'balanced');
      }
    }
  };

  const value = useMemo(() => {
    const autoAdaptiveSoft = qualityTier === 'auto' && measuredFps < 28;
    const effectiveMode = reducedMotion ? 'essential' : graphicsMode;
    const maxDpr =
      effectiveMode === 'essential'
        ? 1
        : autoAdaptiveSoft
          ? 1
          : qualityTier === 'ultra'
            ? 2
            : effectiveMode === 'immersive'
              ? 1.75
              : 1.4;
    const particleCount =
      effectiveMode === 'essential'
        ? 0
        : autoAdaptiveSoft
          ? 16
          : qualityTier === 'ultra'
            ? 72
            : effectiveMode === 'immersive'
              ? 56
              : 36;

    return {
      graphicsMode,
      effectiveMode,
      qualityTier,
      measuredFps,
      reducedMotion,
      tabVisible,
      allow3DTilt: effectiveMode !== 'essential',
      allowContinuousMotion: effectiveMode !== 'essential' && tabVisible && !reducedMotion,
      allowHeroWebGL: effectiveMode !== 'essential' && !reducedMotion,
      allowWebGLScenes: effectiveMode !== 'essential' && !reducedMotion,
      allowOpticalShaders: effectiveMode !== 'essential' && !reducedMotion,
      allowMaxOptical: effectiveMode === 'immersive' && !reducedMotion,
      maxDpr,
      particleCount,
      setGraphicsMode,
      setQualityTier,
    };
  }, [graphicsMode, qualityTier, measuredFps, reducedMotion, tabVisible]);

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
