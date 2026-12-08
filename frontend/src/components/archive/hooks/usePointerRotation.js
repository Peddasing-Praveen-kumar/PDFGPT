import { useCallback, useEffect, useRef } from 'react';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RAD_PER_DEG = Math.PI / 180;

/**
 * Exact Section 17, 19, 20, 21, 22 Spatial Camera Engine:
 * - Zero auto-rotation; responds strictly to deliberate drag + inertial decay (0.94)
 * - Pitch clamped [-32, 32] deg
 * - World transform: translateZ(camZ) rotateY(sy) rotateX(sx)
 * - Headline H1 counter-rotation: rotateX(-sx) rotateY(-sy) translateZ(R * 0.62)
 * - 16vh bounded scroll-controlled dolly + opacity falloff
 * - Per-card depth shading (CSS --d) + near-plane fade over 190px + lightbox dimming (+0.78)
 * - Only writes DOM style strings when values change
 */
export default function usePointerRotation({
  stageRef,
  worldRef,
  headlineRef,
  cardRefs,
  vectors,
  metrics,
  isRevealed,
  isGridView,
  isMenuOpen,
  isLit,
  focusedIndex,
  reducedMotion,
  active,
  onDeepChange,
  onCardClick,
}) {
  const camRef = useRef({
    spin: 0,
    tilt: -4,
    camZ: 0,
    dragX: 0,
    dragY: 0,
    velX: 0,
    velY: 0,
    lastDeep: false,
  });

  const dragRef = useRef(null);
  const lastCacheRef = useRef([]);

  // Sync volatile state into refs so rAF loop runs smoothly with zero React re-renders
  const volatileRef = useRef({
    vectors,
    metrics,
    isRevealed,
    isGridView,
    isMenuOpen,
    isLit,
    focusedIndex,
    reducedMotion,
    active,
    onDeepChange,
  });

  useEffect(() => {
    volatileRef.current = {
      vectors,
      metrics,
      isRevealed,
      isGridView,
      isMenuOpen,
      isLit,
      focusedIndex,
      reducedMotion,
      active,
      onDeepChange,
    };
  }, [vectors, metrics, isRevealed, isGridView, isMenuOpen, isLit, focusedIndex, reducedMotion, active, onDeepChange]);

  const resetMomentum = useCallback(() => {
    camRef.current.velX = 0;
    camRef.current.velY = 0;
  }, []);

  // Main requestAnimationFrame camera & depth shading loop
  useEffect(() => {
    if (!active) return undefined;
    let rafId = 0;

    const tick = () => {
      const {
        vectors: vecs,
        metrics: { R, persp },
        isRevealed: revealed,
        isGridView: gridOn,
        isMenuOpen: menuOn,
        isLit: litOn,
        focusedIndex: fIdx,
        reducedMotion: reduced,
        onDeepChange: notifyDeep,
      } = volatileRef.current;

      const cam = camRef.current;

      if (!dragRef.current && !litOn && !reduced) {
        cam.dragX += cam.velX;
        cam.dragY += cam.velY;
        cam.velX *= 0.94;
        cam.velY *= 0.94;
        if (Math.abs(cam.velX) < 0.002) cam.velX = 0;
        if (Math.abs(cam.velY) < 0.002) cam.velY = 0;
      }

      cam.dragY = clamp(cam.dragY, -32 - cam.tilt, 32 - cam.tilt);

      const maxScroll = Math.max(1, (typeof window !== 'undefined' ? window.innerHeight : 768) * 0.16);
      const currentScroll = typeof window !== 'undefined' ? window.scrollY : 0;

      if (currentScroll > maxScroll + 0.5 && revealed && !gridOn && !litOn && !menuOn) {
        window.scrollTo(0, maxScroll);
      }

      const p = clamp(currentScroll / maxScroll, 0, 1);
      const nextDeep = p > 0.08;
      if (nextDeep !== cam.lastDeep) {
        cam.lastDeep = nextDeep;
        notifyDeep?.(nextDeep);
      }

      if (!litOn) {
        const target = p * Math.min(64, R * 0.12);
        cam.camZ = reduced ? target : cam.camZ + (target - cam.camZ) * 0.075;
      }

      const sx = cam.tilt + cam.dragY;
      const sy = cam.spin + cam.dragX;

      if (worldRef.current) {
        worldRef.current.style.transform = `translateZ(${cam.camZ}px) rotateY(${sy}deg) rotateX(${sx}deg)`;
      }
      if (headlineRef.current) {
        headlineRef.current.style.transform = `rotateX(${-sx}deg) rotateY(${-sy}deg) translateZ(${R * 0.62}px)`;
        headlineRef.current.style.opacity = String(Math.max(0, 1 - p * 0.55));
      }

      const cs = Math.cos(sx * RAD_PER_DEG);
      const ss = Math.sin(sx * RAD_PER_DEG);
      const cyaw = Math.cos(sy * RAD_PER_DEG);
      const syaw = Math.sin(sy * RAD_PER_DEG);
      const shade = 1 - Math.min(1, p * 1.6);
      const near = persp * 0.66;

      for (let i = 0; i < vecs.length; i += 1) {
        const cardEl = cardRefs.current?.[i];
        if (!cardEl) continue;
        const a = vecs[i];
        const zf = clamp(-syaw * a.x + cyaw * (-a.y * ss + a.z * cs), -1, 1);
        const base = 0.14 + 0.86 * Math.pow((zf + 1) / 2, 0.85);
        const absZ = zf * R + cam.camZ;
        let dim = shade * (1 - base);
        let fade = absZ > near ? Math.max(0, 1 - (absZ - near) / 190) : 1;

        if (litOn) {
          dim = clamp(dim + 0.78, 0, 1);
          if (i === fIdx) fade = 0;
        }

        const ds = dim.toFixed(4);
        const fs = fade.toFixed(4);
        const cached = lastCacheRef.current[i] || (lastCacheRef.current[i] = { d: null, o: null });
        if (ds !== cached.d) {
          cardEl.style.setProperty('--d', ds);
          cached.d = ds;
        }
        if (fs !== cached.o) {
          cardEl.style.opacity = fs;
          cached.o = fs;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [active, worldRef, headlineRef, cardRefs]);

  // Native Pointer Events on stage
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !active) return undefined;

    const onPointerDown = (e) => {
      const { isLit: litOn, isRevealed: revealed, isGridView: gridOn, isMenuOpen: menuOn } = volatileRef.current;
      if (litOn || !revealed || gridOn || menuOn || e.button > 0 || dragRef.current) return;
      const cardEl = e.target.closest?.('.archive-card') || null;
      dragRef.current = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        lx: e.clientX,
        ly: e.clientY,
        startX: camRef.current.dragX,
        startY: camRef.current.dragY,
        cardEl,
        coarse: e.pointerType === 'touch',
        active: e.pointerType !== 'touch',
        moved: false,
      };
      camRef.current.velX = 0;
      camRef.current.velY = 0;
      if (dragRef.current.active && typeof stageEl.setPointerCapture === 'function') {
        try {
          stageEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic test events without active pointer
        }
      }
    };

    const onPointerMove = (e) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.id) return;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > (d.coarse ? 14 : 6)) {
        d.moved = true;
      }
      if (!d.active) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) {
          dragRef.current = null;
          return;
        }
        d.active = true;
        if (typeof stageEl.setPointerCapture === 'function') {
          try {
            stageEl.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
      }
      camRef.current.dragX = d.startX + dx * 0.13;
      camRef.current.dragY = clamp(d.startY + dy * 0.13, -32 - camRef.current.tilt, 32 - camRef.current.tilt);
      camRef.current.velX = (e.clientX - d.lx) * 0.13;
      camRef.current.velY = (e.clientY - d.ly) * 0.13;
      d.lx = e.clientX;
      d.ly = e.clientY;
    };

    const endDrag = (e, cancel = false) => {
      const d = dragRef.current;
      if (!d || e.pointerId !== d.id) return;
      dragRef.current = null;
      if (cancel || !d.moved) {
        camRef.current.velX = 0;
        camRef.current.velY = 0;
        if (
          !cancel &&
          d.cardEl &&
          Math.hypot(e.clientX - d.x, e.clientY - d.y) <= (d.coarse ? 14 : 6)
        ) {
          const idx = Number(d.cardEl.dataset.idx);
          if (!Number.isNaN(idx)) {
            onCardClick?.(idx, d.cardEl);
          }
        }
      }
      if (typeof stageEl.hasPointerCapture === 'function' && stageEl.hasPointerCapture(e.pointerId)) {
        try {
          stageEl.releasePointerCapture(e.pointerId);
        } catch {
          // Ignore release errors
        }
      }
    };

    const onPointerUp = (e) => endDrag(e, false);
    const onPointerCancel = (e) => endDrag(e, true);
    const onLostCapture = (e) => endDrag(e, true);

    stageEl.addEventListener('pointerdown', onPointerDown);
    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerup', onPointerUp);
    stageEl.addEventListener('pointercancel', onPointerCancel);
    stageEl.addEventListener('lostpointercapture', onLostCapture);

    return () => {
      stageEl.removeEventListener('pointerdown', onPointerDown);
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerup', onPointerUp);
      stageEl.removeEventListener('pointercancel', onPointerCancel);
      stageEl.removeEventListener('lostpointercapture', onLostCapture);
    };
  }, [active, stageRef, onCardClick]);

  return { resetMomentum };
}
