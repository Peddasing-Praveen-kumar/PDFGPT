import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AudioLines, FileUp, MessageSquareText, Mic, MicOff } from 'lucide-react';
import { useMotionPreferences } from '../spatial/MotionPreferences';
import { detectWebGLSupport } from '../spatial/three/webglCapability';
import { ORB_STATE_LABELS, normalizeOrbState } from '../spatial/OrbStateController';
import AudioVisualizer from './AudioVisualizer';

const ThreeIntelligenceOrb = lazy(() => import('../spatial/three/ThreeIntelligenceOrb'));

/**
 * Dimensional Intelligence Orb with translucent glass rings, specular highlight,
 * GLSL Shader Core in WebGL, live audio meter, and strict state/motion gating.
 */
export default function AIOrb({
  state = 'idle',
  size = 'lg',
  caption = 'Hi! How can I help you?',
  modelLabel = '',
  canListen = true,
  listening = false,
  disabled = false,
  audioLevel = 0,
  frequencyBins = null,
  signalSource = 'state',
  retrievedCount = 0,
  showWaveform = false,
  onVoiceClick,
  onUploadClick,
  onOpenChatClick,
  onOpenVoiceTutorClick,
}) {
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [tabVisible, setTabVisible] = useState(
    typeof document !== 'undefined' ? document.visibilityState === 'visible' : true
  );

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !containerRef.current) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const handleVisibility = () => setTabVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const { allowContinuousMotion, allowHeroWebGL, effectiveMode } = useMotionPreferences();
  const omegaState = normalizeOrbState(state);
  const rawStateKey = String(state || 'idle').toLowerCase();
  const isPaused = !inView || !tabVisible || state === 'disabled' || omegaState === 'PAUSED' || !allowContinuousMotion;
  const showControls = Boolean(onVoiceClick || onUploadClick || onOpenChatClick || onOpenVoiceTutorClick);
  const useThreeOrb = (size === 'lg' || size === 'xl') && allowHeroWebGL && detectWebGLSupport();

  const svgOrbCore = (
    <div className="orb-core-wrap">
      <div className="orb-glow" />
      <div className="orb-3d-orbit o1" />
      <div className="orb-3d-orbit o2" />
      <svg viewBox="0 0 180 180" className="orb-ribbons-svg" fill="none">
        <defs>
          <radialGradient id="orbInnerGrad" cx="42%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="65%" stopColor="#EEF3FE" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#97B5FA" stopOpacity="0.24" />
          </radialGradient>
        </defs>
        <circle cx="90" cy="90" r="46" fill="url(#orbInnerGrad)" />
        <ellipse
          cx="90"
          cy="90"
          rx="62"
          ry="34"
          transform="rotate(-24 90 90)"
          stroke="#FFFFFF"
          strokeOpacity="0.88"
          strokeWidth="4.2"
          className="orb-ring ring-a"
        />
        <ellipse
          cx="90"
          cy="90"
          rx="58"
          ry="36"
          transform="rotate(34 90 90)"
          stroke="#FFFFFF"
          strokeOpacity="0.76"
          strokeWidth="3.6"
          className="orb-ring ring-b"
        />
        <ellipse
          cx="90"
          cy="90"
          rx="50"
          ry="42"
          transform="rotate(82 90 90)"
          stroke="#E8DDFB"
          strokeOpacity="0.82"
          strokeWidth="2.6"
          className="orb-ring ring-c"
        />
      </svg>
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`ai-orb-card ai-orb-${size} orb-state-${rawStateKey} orb-omega-${omegaState.toLowerCase()} orb-graphics-${effectiveMode} ${isPaused ? 'orb-paused' : ''}`}
      data-orb-state={rawStateKey}
      data-omega-orb-state={omegaState}
    >
      {modelLabel && (
        <div className="ai-orb-top-meta">
          <span className="orb-model-pill" title={`Configured Groq model: ${modelLabel}`}>
            {modelLabel}
          </span>
          {retrievedCount > 0 && (
            <span className="orb-retrieved-pill" title="Retrieved verified passages">
              {retrievedCount} sources
            </span>
          )}
        </div>
      )}

      <div className="ai-orb-stage" aria-hidden="true">
        {(listening || omegaState === 'LISTENING' || omegaState === 'SPEAKING') && (
          <div className="orb-ripples">
            <span className="orb-ripple r1" />
            <span className="orb-ripple r2" />
          </div>
        )}
        <div className="orb-ambient-dots">
          <span className="orb-dot d1" />
          <span className="orb-dot d2" />
          <span className="orb-dot d3" />
          <span className="orb-dot d4" />
          <span className="orb-spark s1" />
          <span className="orb-spark s2" />
          <span className="orb-spark s3" />
          <span className="orb-spark s4" />
        </div>

        {useThreeOrb ? (
          <Suspense fallback={svgOrbCore}>
            <ThreeIntelligenceOrb
              state={omegaState}
              audioLevel={audioLevel}
              minHeight={size === 'xl' ? 236 : 148}
              fallback={svgOrbCore}
            />
          </Suspense>
        ) : (
          svgOrbCore
        )}
      </div>

      {(showWaveform || omegaState !== 'IDLE') && (
        <AudioVisualizer
          orbState={omegaState}
          audioLevel={audioLevel}
          frequencyBins={frequencyBins}
          signalSource={signalSource}
          compact={size !== 'xl'}
        />
      )}

      {(caption || omegaState !== 'IDLE') && (
        <div className="ai-orb-caption" role="status" aria-live="polite">
          <span key={`${omegaState}:${caption || ''}`} className="orb-status-swap">
            {caption || ORB_STATE_LABELS[omegaState]}
          </span>
        </div>
      )}

      {showControls && (
        <div className="ai-orb-controls">
          {onUploadClick && (
            <button
              type="button"
              className="orb-circle-btn orb-circle-light"
              onClick={onUploadClick}
              disabled={disabled}
              aria-label="Upload workshop notes"
              title="Upload PDF or TXT notes"
            >
              <FileUp size={18} />
            </button>
          )}

          {onVoiceClick && (
            <button
              type="button"
              className={`orb-circle-btn ${listening ? 'orb-circle-active' : 'orb-circle-dark'}`}
              onClick={onVoiceClick}
              disabled={disabled || !canListen}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={canListen ? 'Speak a question' : 'Upload notes first to ask by voice'}
            >
              {listening ? <MicOff size={19} /> : <Mic size={19} />}
            </button>
          )}

          {onOpenChatClick && (
            <button
              type="button"
              className="orb-circle-btn orb-circle-light"
              onClick={onOpenChatClick}
              aria-label="Open full AI Chat studio"
              title="Open AI Chat"
            >
              <MessageSquareText size={18} />
            </button>
          )}

          {onOpenVoiceTutorClick && (
            <button
              type="button"
              className="orb-circle-btn orb-circle-light"
              onClick={onOpenVoiceTutorClick}
              aria-label="Open Live Voice Tutor"
              title="Live Voice Tutor"
            >
              <AudioLines size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
