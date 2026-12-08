import React, { useCallback, useEffect, useRef, useState } from 'react';
import useReducedMotion from './hooks/useReducedMotion';

const SESSION_INTRO_KEY = 'workshop_ai_archive_intro_seen';

/**
 * Section 13 Exact Cinematic Introductory Film & Procedural Educational Sequence:
 * - Supports optional external muted/playsInline video (playbackRate = 2, early reveal timing, autoplay fallback)
 * - Uses lightweight procedural obsidian + amber orbital Canvas2D sequence when no video source is supplied
 * - Visible 44px Skip pill bottom-right, #000000 closing veil (1150ms), 2600ms autoplay fallback, 14000ms backstop
 * - Never blocks application authentication or normal routes
 */
export default function CinematicIntro({
  active = false,
  videoSrc = '',
  onVideoReady,
  onReveal,
}) {
  const reducedMotion = useReducedMotion();
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const [closing, setClosing] = useState(false);
  const [gone, setGone] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (import.meta?.env?.MODE === 'test') return true;
    try {
      return window.sessionStorage?.getItem(SESSION_INTRO_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [noVideoFallback, setNoVideoFallback] = useState(!videoSrc);
  const doneRef = useRef(false);
  const timersRef = useRef({ backstop: 0, gesture: 0, film: 0, veil: 0 });

  const triggerReveal = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    try {
      window.sessionStorage?.setItem(SESSION_INTRO_KEY, '1');
    } catch {
      // Ignore storage errors
    }
    window.clearTimeout(timersRef.current.backstop);
    window.clearTimeout(timersRef.current.gesture);
    window.clearTimeout(timersRef.current.film);
    setClosing(true);

    const delay = reducedMotion ? 0 : 1000;
    window.setTimeout(() => {
      onReveal?.();
      setGone(true);
    }, delay);
  }, [onReveal, reducedMotion]);

  // Procedural obsidian + amber geometric film canvas (runs only while intro is visible and active)
  useEffect(() => {
    if (gone || !active || !noVideoFallback || reducedMotion) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    const start = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const renderFrame = (now) => {
      const t = (now - start) * 0.001;
      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const baseR = Math.min(w, h) * 0.24;

      ctx.fillStyle = '#FAF4EC';
      ctx.fillRect(0, 0, w, h);

      const grad = ctx.createRadialGradient(cx, cy * 0.94, baseR * 0.08, cx, cy, baseR * 2.2);
      grad.addColorStop(0, 'rgba(249, 115, 22, 0.22)');
      grad.addColorStop(0.45, 'rgba(253, 186, 116, 0.24)');
      grad.addColorStop(1, 'rgba(250, 244, 236, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(cx, cy);
      for (let i = 0; i < 3; i += 1) {
        ctx.save();
        ctx.rotate(t * (0.35 + i * 0.14) * (i % 2 === 0 ? 1 : -1));
        ctx.strokeStyle = i === 1 ? 'rgba(234, 88, 12, 0.65)' : 'rgba(28, 25, 23, 0.20)';
        ctx.lineWidth = Math.max(1, w / 960);
        ctx.beginPath();
        ctx.ellipse(0, 0, baseR * (0.76 + i * 0.2), baseR * (0.32 + i * 0.14), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [gone, active, noVideoFallback, reducedMotion]);

  // Playback controller & exact fallback timers (2600ms autoplay, 14000ms backstop, 1300ms procedural reveal)
  useEffect(() => {
    if (gone) {
      onReveal?.();
      return undefined;
    }
    if (!active) return undefined;
    if (reducedMotion) {
      triggerReveal();
      return undefined;
    }

    timersRef.current.backstop = window.setTimeout(triggerReveal, 14000);

    const v = videoRef.current;
    if (!videoSrc || !v) {
      onVideoReady?.();
      timersRef.current.film = window.setTimeout(triggerReveal, 1300);
      return () => {
        window.clearTimeout(timersRef.current.backstop);
        window.clearTimeout(timersRef.current.film);
      };
    }

    v.muted = true;
    v.defaultMuted = true;
    v.playsInline = true;
    v.playbackRate = 2;

    const attempt = () => {
      v.play().catch(() => {});
    };
    attempt();

    const evs = ['pointerdown', 'keydown', 'touchstart'];
    evs.forEach((ev) => window.addEventListener(ev, attempt, { once: true, passive: true }));

    timersRef.current.gesture = window.setTimeout(() => {
      if (v.paused && !doneRef.current) {
        setNoVideoFallback(true);
        triggerReveal();
      }
    }, 2600);

    const onPlaying = () => {
      window.clearTimeout(timersRef.current.gesture);
      window.clearTimeout(timersRef.current.film);
      if (Number.isFinite(v.duration)) {
        const ms = Math.max(300, ((v.duration - v.currentTime - 0.45) / 2) * 1000);
        timersRef.current.film = window.setTimeout(triggerReveal, ms);
      }
    };
    const onEnded = () => triggerReveal();
    const onErr = () => {
      setNoVideoFallback(true);
      onVideoReady?.();
      window.setTimeout(triggerReveal, 1300);
    };

    v.addEventListener('playing', onPlaying);
    v.addEventListener('ended', onEnded);
    v.addEventListener('error', onErr);

    return () => {
      evs.forEach((ev) => window.removeEventListener(ev, attempt));
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('ended', onEnded);
      v.removeEventListener('error', onErr);
      window.clearTimeout(timersRef.current.backstop);
      window.clearTimeout(timersRef.current.gesture);
      window.clearTimeout(timersRef.current.film);
    };
  }, [active, gone, videoSrc, reducedMotion, triggerReveal, onVideoReady, onReveal]);

  if (gone) return null;

  return (
    <div
      id="archive-intro"
      className={`${closing ? 'closing' : ''} ${noVideoFallback ? 'novideo' : ''}`.trim()}
      data-testid="archive-intro"
    >
      {videoSrc ? (
        <video
          ref={videoRef}
          id="archive-film"
          src={videoSrc}
          muted
          playsInline
          autoPlay
          preload="auto"
          disablePictureInPicture
          onLoadedData={() => onVideoReady?.()}
        />
      ) : (
        <canvas ref={canvasRef} id="archive-film-canvas" aria-hidden="true" />
      )}
      <div className="archive-intro-fallback" aria-hidden="true" />
      <div className="archive-intro-veil" aria-hidden="true" />
      <button
        type="button"
        className="archive-intro-skip"
        data-testid="archive-intro-skip"
        onClick={triggerReveal}
      >
        Skip
      </button>
    </div>
  );
}
