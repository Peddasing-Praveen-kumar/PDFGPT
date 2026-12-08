import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const RAD_PER_DEG = Math.PI / 180;

/**
 * Exact Section 15 Fibonacci sphere distribution + Section 16 responsive radius calculation.
 * Never divides by zero for single-card edge cases.
 */
export function computeFibonacciVectors(count) {
  if (!count || count <= 0) return [];
  if (count === 1) {
    return [{ index: 0, x: 0, y: 0, z: 1, lat: 0, lon: 0 }];
  }
  return Array.from({ length: count }, (_, i) => {
    const y = 1 - (i / (count - 1)) * 2;
    const rad = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = i * GOLDEN_ANGLE;
    const x = Math.cos(theta) * rad;
    const z = Math.sin(theta) * rad;
    const lat = Math.asin(y) / RAD_PER_DEG;
    const lon = Math.atan2(x, z) / RAD_PER_DEG;
    return { index: i, x, y, z, lat, lon };
  });
}

export function computeResponsiveMetrics(w = 1366, h = 768) {
  const tiny = w <= 380;
  const small = w <= 640;
  const hr = tiny ? 0.38 : small ? 0.42 : 0.46;
  const wr = tiny ? 0.48 : small ? 0.52 : 0.58;
  const floor = tiny ? 108 : small ? 120 : 155;
  const R = Math.max(floor, Math.min(480, h * hr, w * wr));
  const cardScale = tiny ? 0.44 : small ? 0.46 : 0.47;
  const cardWidth = Math.round(Math.max(72, R * cardScale));
  const persp = tiny ? 620 : small ? 760 : w <= 900 ? 920 : 1150;
  return { R, cardWidth, persp, width: w, height: h };
}

export default function useSphereLayout(itemCount = 0) {
  const lastSizeRef = useRef({ w: 0, h: 0 });
  const [metrics, setMetrics] = useState(() =>
    typeof window !== 'undefined'
      ? computeResponsiveMetrics(window.innerWidth, window.innerHeight)
      : computeResponsiveMetrics(1366, 768)
  );

  const vectors = useMemo(() => computeFibonacciVectors(itemCount), [itemCount]);

  const recalc = useCallback((force = false) => {
    if (typeof window === 'undefined') return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (
      !force &&
      Math.abs(w - lastSizeRef.current.w) < 20 &&
      Math.abs(h - lastSizeRef.current.h) < 20
    ) {
      return;
    }
    lastSizeRef.current = { w, h };
    const next = computeResponsiveMetrics(w, h);
    document.documentElement.style.setProperty('--cw', `${next.cardWidth}px`);
    document.documentElement.style.setProperty('--persp', `${next.persp}px`);
    setMetrics(next);
  }, []);

  useEffect(() => {
    recalc(true);
    let orientTimer = 0;
    const onResize = () => recalc(false);
    const onOrient = () => {
      window.clearTimeout(orientTimer);
      orientTimer = window.setTimeout(() => recalc(true), 220);
    };
    const onVisualViewport = () => recalc(true);

    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onOrient);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', onVisualViewport);
      window.visualViewport.addEventListener('scroll', onVisualViewport);
    }

    return () => {
      window.clearTimeout(orientTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onOrient);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', onVisualViewport);
        window.visualViewport.removeEventListener('scroll', onVisualViewport);
      }
    };
  }, [recalc]);

  const cardTransforms = useMemo(
    () =>
      vectors.map(
        (v) =>
          `translate3d(${v.x * metrics.R}px, ${-v.y * metrics.R}px, ${v.z * metrics.R}px) rotateY(${v.lon}deg) rotateX(${v.lat}deg)`
      ),
    [vectors, metrics.R]
  );

  return { metrics, vectors, cardTransforms, recalcLayout: recalc };
}
