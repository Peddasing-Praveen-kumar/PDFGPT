import React, { Component, Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { useMotionPreferences } from '../MotionPreferences';
import { detectWebGLSupport } from './webglCapability';

function FirstFrameSignal({ onReady }) {
  const notified = useRef(false);
  useFrame(() => {
    if (!notified.current) {
      notified.current = true;
      onReady?.();
    }
  });
  return null;
}

export { detectWebGLSupport };

export class WebGLErrorBoundary extends Component {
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

export default function SpatialCanvasWrapper({
  children,
  fallback = null,
  camera = { position: [0, 0.2, 5.4], fov: 40 },
  className = '',
  ariaLabel = 'Interactive 3D scene',
  minHeight = 220,
}) {
  const hostRef = useRef(null);
  const canvasCleanupRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [contextLost, setContextLost] = useState(false);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const { allowContinuousMotion, effectiveMode, reducedMotion, maxDpr: prefDpr } = useMotionPreferences();

  const webglSupported = detectWebGLSupport();
  const blockedByMode = effectiveMode === 'essential' || reducedMotion || !webglSupported || contextLost;

  useEffect(() => () => {
    canvasCleanupRef.current?.();
    canvasCleanupRef.current = null;
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !hostRef.current) return undefined;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) setInView(entries[0].isIntersecting);
      },
      { threshold: 0.05 }
    );
    obs.observe(hostRef.current);
    return () => obs.disconnect();
  }, []);

  if (blockedByMode) {
    return (
      <div className={`spatial-three-fallback ${className}`} data-spatial-fallback="true">
        {fallback}
      </div>
    );
  }

  const maxDpr = prefDpr || (effectiveMode === 'immersive' ? 1.75 : 1.4);
  const shouldAnimate = allowContinuousMotion && inView;

  return (
    <div
      ref={hostRef}
      className={`spatial-three-host ${className}`}
      style={{ minHeight, position: 'relative' }}
      aria-label={ariaLabel}
      data-webgl-active="true"
    >
      {!firstFrameReady && fallback && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          {fallback}
        </div>
      )}
      <WebGLErrorBoundary fallback={fallback}>
        <Suspense fallback={fallback}>
          <Canvas
            dpr={[1, maxDpr]}
            camera={camera}
            frameloop={shouldAnimate ? 'always' : 'demand'}
            style={{ position: 'relative', zIndex: 2 }}
            gl={{
              antialias: true,
              alpha: true,
              powerPreference: 'high-performance',
            }}
            onCreated={({ gl }) => {
              canvasCleanupRef.current?.();
              const canvas = gl.domElement;
              const onLost = (e) => {
                e.preventDefault();
                setContextLost(true);
              };
              const onRestored = () => setContextLost(false);
              canvas.addEventListener('webglcontextlost', onLost, false);
              canvas.addEventListener('webglcontextrestored', onRestored, false);
              canvasCleanupRef.current = () => {
                canvas.removeEventListener('webglcontextlost', onLost, false);
                canvas.removeEventListener('webglcontextrestored', onRestored, false);
              };
            }}
          >
            <FirstFrameSignal onReady={() => setFirstFrameReady(true)} />
            {children}
          </Canvas>
        </Suspense>
      </WebGLErrorBoundary>
    </div>
  );
}
