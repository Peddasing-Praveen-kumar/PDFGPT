import React, { Component, useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  GRAPHICS_MODES,
  MotionPreferencesProvider,
  OMEGA_QUALITY_TIERS,
  useMotionPreferences,
} from '../spatial/MotionPreferences';
import AnimatedCounter from '../spatial/AnimatedCounter';
import EmberButtonBase from '../spatial/EmberButton';
import SpatialCard from '../spatial/SpatialCard';
import { detectWebGLSupport } from '../spatial/SpatialLab3DScene';

const IS_TEST_ENV =
  typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.MODE === 'test';

export const MOTION_TOKENS = Object.freeze({
  attribution: 'Unslop motion hierarchy by Damir Sokolovsky (@heydamir, CC BY 4.0)',
  durations: {
    micro: 0.13,
    quick: 0.21,
    standard: 0.29,
    panel: 0.36,
    cinematic: 0.68,
  },
  easings: {
    entrance: [0.16, 1, 0.3, 1],
    overshoot: [0.34, 1.56, 0.64, 1],
    standard: [0.22, 1, 0.36, 1],
  },
  maxSimultaneousMotion: 4,
});

export {
  GRAPHICS_MODES,
  MotionPreferencesProvider,
  OMEGA_QUALITY_TIERS,
  detectWebGLSupport,
  useMotionPreferences,
};

export function MotionProvider({ children }) {
  return (
    <MotionPreferencesProvider>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </MotionPreferencesProvider>
  );
}

export function LightSweep({ trigger = 'hover', delayMs = 120, className = '' }) {
  const { allowContinuousMotion } = useMotionPreferences();
  if (IS_TEST_ENV || !allowContinuousMotion) return null;
  return (
    <span
      className={`motion-light-sweep motion-light-sweep--${trigger} ${className}`}
      style={{ '--motion-sweep-delay': `${delayMs}ms` }}
      aria-hidden="true"
    />
  );
}

export function MotionIcon({ iconKey, children, className = '' }) {
  const { allowContinuousMotion } = useMotionPreferences();
  const key = iconKey ?? 'static';

  if (IS_TEST_ENV || !allowContinuousMotion) {
    return (
      <span className={`motion-icon-frame ${className}`} data-icon-key={key}>
        {children}
      </span>
    );
  }

  return (
    <span className={`motion-icon-frame ${className}`} data-icon-key={key}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={key}
          className="motion-icon-glyph"
          initial={{ opacity: 0, scale: 0.72, rotate: -14 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.72, rotate: 14 }}
          transition={{ duration: 0.16, ease: MOTION_TOKENS.easings.overshoot }}
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const BUTTON_VARIANT_ALIASES = Object.freeze({
  graphite: 'btn-graphite ember-graphite',
  'ember-primary': 'btn-primary ember-primary',
  primary: 'btn-primary ember-primary',
  glass: 'btn-secondary ember-glass',
  ghost: 'btn-ghost ember-ghost',
  destructive: 'btn-danger ember-destructive',
});

export function MotionButton({
  variant = 'ember-primary',
  iconKey,
  icon = null,
  trailingIcon = null,
  sweep = true,
  mountSweepDelayMs = null,
  className = '',
  children,
  ...rest
}) {
  const { allowContinuousMotion } = useMotionPreferences();
  const resolvedVariant = BUTTON_VARIANT_ALIASES[variant] || variant;
  const resolvedIcon =
    icon != null ? (
      <MotionIcon iconKey={iconKey || (rest.loading ? 'loading' : rest.success ? 'success' : 'idle')}>
        {icon}
      </MotionIcon>
    ) : null;

  return (
    <EmberButtonBase
      variant={resolvedVariant}
      icon={resolvedIcon}
      trailingIcon={trailingIcon}
      className={`motion-btn ${allowContinuousMotion && !IS_TEST_ENV ? 'motion-btn--live' : ''} ${
        sweep ? 'motion-sweep-host' : ''
      } ${className}`}
      {...rest}
    >
      {children}
      {mountSweepDelayMs !== null && (
        <LightSweep trigger="mount" delayMs={mountSweepDelayMs} />
      )}
    </EmberButtonBase>
  );
}

export function MotionCard({
  popIn = true,
  staggerIndex = 0,
  className = '',
  style,
  children,
  ...rest
}) {
  const { allowContinuousMotion } = useMotionPreferences();
  const animatedOnceRef = useRef(false);
  const shouldPop = Boolean(popIn && !IS_TEST_ENV && allowContinuousMotion && !animatedOnceRef.current);

  useEffect(() => {
    animatedOnceRef.current = true;
  }, []);

  const cappedIndex = Math.min(Math.max(Number(staggerIndex) || 0, 0), 6);
  const mergedStyle = {
    '--motion-stagger-i': cappedIndex,
    ...style,
  };

  return (
    <SpatialCard
      className={`motion-card ${shouldPop ? 'motion-card-pop' : ''} ${className}`}
      style={mergedStyle}
      {...rest}
    >
      {children}
    </SpatialCard>
  );
}

export function MotionPage({
  pageKey = 'page',
  variant = 'slide',
  className = '',
  children,
}) {
  const { allowContinuousMotion } = useMotionPreferences();
  const animatedVariant =
    IS_TEST_ENV || !allowContinuousMotion ? 'static' : variant || 'slide';

  return (
    <div
      key={pageKey}
      className={`motion-page motion-page--${animatedVariant} ${className}`}
    >
      {children}
    </div>
  );
}

export const MotionModal = React.forwardRef(function MotionModal(
  { className = '', children, ...rest },
  ref
) {
  const { allowContinuousMotion } = useMotionPreferences();
  const isAnimated = !IS_TEST_ENV && allowContinuousMotion;

  return (
    <div
      ref={ref}
      className={`motion-modal ${isAnimated ? 'motion-modal-pop' : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
});

export function MotionNumber(props) {
  return <AnimatedCounter {...props} />;
}

export function MotionText({
  variant = 'mask',
  as: Tag = 'span',
  phrases = null,
  intervalMs = 3200,
  delayMs = 0,
  className = '',
  style,
  children,
}) {
  const { allowContinuousMotion, reducedMotion } = useMotionPreferences();
  const isStatic = IS_TEST_ENV || reducedMotion || !allowContinuousMotion;
  const [phraseIndex, setPhraseIndex] = useState(0);
  const [typedLen, setTypedLen] = useState(
    Array.isArray(phrases) && phrases.length > 0 ? phrases[0].length : 0
  );

  useEffect(() => {
    if (variant !== 'typewriter' || !Array.isArray(phrases) || phrases.length === 0) return;
    const current = String(phrases[phraseIndex] || '');
    if (isStatic) {
      setTypedLen(current.length);
      return;
    }

    let charIdx = 0;
    let holdTimer = null;
    setTypedLen(0);
    const stepTimer = window.setInterval(() => {
      charIdx += 1;
      setTypedLen(charIdx);
      if (charIdx >= current.length) {
        window.clearInterval(stepTimer);
        if (phrases.length > 1) {
          holdTimer = window.setTimeout(() => {
            setPhraseIndex((prev) => (prev + 1) % phrases.length);
          }, intervalMs);
        }
      }
    }, 20);

    return () => {
      window.clearInterval(stepTimer);
      if (holdTimer) window.clearTimeout(holdTimer);
    };
  }, [variant, phrases, phraseIndex, intervalMs, isStatic]);

  if (variant === 'typewriter' && Array.isArray(phrases) && phrases.length > 0) {
    const activePhrase = String(phrases[phraseIndex] || '');
    const visibleText = isStatic ? activePhrase : activePhrase.slice(0, typedLen);
    return (
      <Tag className={`motion-typewriter ${className}`} style={style}>
        <span>{visibleText}</span>
        {!isStatic && <span className="motion-typewriter-cursor" aria-hidden="true" />}
      </Tag>
    );
  }

  if (isStatic) {
    return (
      <Tag className={className} style={style}>
        {children}
      </Tag>
    );
  }

  if (variant === 'stagger' && typeof children === 'string') {
    const tokens = children.split(/(\s+)/);
    let wordIdx = 0;
    return (
      <Tag className={`motion-text-stagger ${className}`} style={style}>
        {tokens.map((tok, i) => {
          if (/^\s+$/.test(tok)) return tok;
          const idx = wordIdx++;
          return (
            <span
              key={i}
              className="motion-text-word"
              style={{ '--motion-word-i': Math.min(idx, 10) }}
            >
              {tok}
            </span>
          );
        })}
      </Tag>
    );
  }

  return (
    <Tag
      className={`motion-text-mask ${className}`}
      style={{ '--motion-text-delay': `${delayMs}ms`, ...style }}
    >
      <span className="motion-text-mask-inner">{children}</span>
    </Tag>
  );
}

export function MotionNavIndicator({ layoutId = 'ember-nav-pill', className = '' }) {
  const { allowContinuousMotion } = useMotionPreferences();
  if (IS_TEST_ENV || !allowContinuousMotion) return null;

  return (
    <motion.span
      layoutId={layoutId}
      className={`motion-nav-indicator ${className}`}
      transition={{ type: 'spring', stiffness: 420, damping: 34, mass: 0.7 }}
      aria-hidden="true"
    />
  );
}

export function MotionProgress({ value = 0, label = '', className = '' }) {
  const { allowContinuousMotion } = useMotionPreferences();
  const clamped = Math.max(0, Math.min(100, Number(value) || 0));

  return (
    <div
      className={`motion-progress-track ${
        allowContinuousMotion && !IS_TEST_ENV ? 'is-animated' : ''
      } ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label || 'Progress'}
    >
      <div
        className="motion-progress-fill"
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  );
}

export function AnimatedLine({
  d = 'M 12 0 L 12 100',
  viewBox = '0 0 24 100',
  stroke = 'var(--brand-orange, #F97316)',
  strokeWidth = 2.5,
  delayMs = 80,
  durationMs = 520,
  className = '',
  preserveAspectRatio = 'none',
}) {
  const { allowContinuousMotion } = useMotionPreferences();
  const animate = !IS_TEST_ENV && allowContinuousMotion;

  return (
    <svg
      className={`motion-animated-line ${animate ? 'is-animated' : ''} ${className}`}
      viewBox={viewBox}
      preserveAspectRatio={preserveAspectRatio}
      aria-hidden="true"
      fill="none"
    >
      <path
        d={d}
        pathLength={1}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        style={
          animate
            ? {
                '--motion-line-delay': `${delayMs}ms`,
                '--motion-line-duration': `${durationMs}ms`,
              }
            : undefined
        }
      />
    </svg>
  );
}

const SPARK_ANGLES = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330];

export function ParticleBurst({ active = false, triggerKey = 0, className = '' }) {
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active || IS_TEST_ENV || !allowContinuousMotion || effectiveMode === 'essential') {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 580);
    return () => window.clearTimeout(timer);
  }, [active, triggerKey, allowContinuousMotion, effectiveMode]);

  if (!visible) return null;

  return (
    <span className={`motion-particle-burst ${className}`} aria-hidden="true">
      {SPARK_ANGLES.map((deg, idx) => (
        <span
          key={deg}
          className="motion-particle-spark"
          style={{
            '--spark-angle': `${deg}deg`,
            '--spark-dist': `${idx % 2 === 0 ? 44 : 32}px`,
            '--spark-delay': `${(idx % 3) * 28}ms`,
          }}
        />
      ))}
    </span>
  );
}

export function LiquidTransition({
  active = false,
  mode = 'zoom-through',
  durationMs = 680,
  onComplete,
  className = '',
}) {
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!active) {
      setMounted(false);
      return;
    }
    if (IS_TEST_ENV || !allowContinuousMotion || effectiveMode === 'essential') {
      onComplete?.();
      return;
    }
    setMounted(true);
    const timer = window.setTimeout(() => {
      setMounted(false);
      onComplete?.();
    }, durationMs);
    return () => window.clearTimeout(timer);
  }, [active, durationMs, allowContinuousMotion, effectiveMode, onComplete]);

  if (!mounted) return null;

  return (
    <div
      className={`motion-liquid-transition motion-liquid-transition--${mode} ${className}`}
      style={{ '--motion-liquid-duration': `${durationMs}ms` }}
      aria-hidden="true"
    >
      <svg
        className="motion-liquid-wave"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
      >
        <defs>
          <radialGradient id="emberLiquidGlow" cx="50%" cy="46%" r="58%">
            <stop offset="0%" stopColor="#FFB86B" stopOpacity="0.95" />
            <stop offset="45%" stopColor="#F97316" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#F5F3EF" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="720" cy="450" r="540" fill="url(#emberLiquidGlow)" />
      </svg>
    </div>
  );
}

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

export function SpatialScene({ fallback = null, className = '', children }) {
  const { allowHeroWebGL } = useMotionPreferences();
  const webglReady = !IS_TEST_ENV && allowHeroWebGL && detectWebGLSupport();

  if (!webglReady) {
    return fallback ? <div className={className}>{fallback}</div> : null;
  }

  return (
    <SceneErrorBoundary fallback={fallback ? <div className={className}>{fallback}</div> : null}>
      <div className={className}>{children}</div>
    </SceneErrorBoundary>
  );
}

export function ReducedMotionFallback({ fallback = null, children }) {
  const { allowContinuousMotion, reducedMotion } = useMotionPreferences();
  if (IS_TEST_ENV || reducedMotion || !allowContinuousMotion) {
    return fallback;
  }
  return children;
}
