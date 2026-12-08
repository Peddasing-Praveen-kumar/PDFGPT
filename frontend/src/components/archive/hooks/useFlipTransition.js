import { useCallback, useEffect, useRef, useState } from 'react';

function flipTarget(from, to) {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const ratio = Math.max(0.04, from.width / Math.max(1, to.width));
  return `translate(${dx}px, ${dy}px) scale(${ratio})`;
}

/**
 * Exact Section 27 & 28 FLIP expansion + reverse FLIP closing controller.
 */
export default function useFlipTransition({ plateRef, closeBtnRef, reducedMotion, onAfterOpen, onAfterClose }) {
  const [focusedIndex, setFocusedIndex] = useState(-1);
  const [lightClosing, setLightClosing] = useState(false);
  const [plateSrc, setPlateSrc] = useState('');
  const sourceElRef = useRef(null);
  const openTokenRef = useRef(0);
  const closeTimerRef = useRef(0);

  const openModule = useCallback(
    (index, sourceEl, item, thumbUrl) => {
      if (focusedIndex >= 0 || lightClosing || !item) return;
      const from = sourceEl?.getBoundingClientRect?.();
      sourceElRef.current = sourceEl || null;
      const token = ++openTokenRef.current;

      setFocusedIndex(index);
      setPlateSrc(thumbUrl || item.thumbUrl);
      onAfterOpen?.(index);

      window.requestAnimationFrame(() => {
        const plate = plateRef.current;
        if (!plate || openTokenRef.current !== token) return;
        plate.style.transition = 'none';
        plate.style.transform = 'none';
        plate.style.opacity = '1';
        const to = plate.getBoundingClientRect();
        if (from && to.width > 0 && !reducedMotion) {
          plate.style.transform = flipTarget(from, to);
          plate.style.opacity = '0';
          void plate.offsetWidth;
        }
        plate.style.transition = '';
        plate.style.transform = '';
        plate.style.opacity = '';
        closeBtnRef.current?.focus?.({ preventScroll: true });
      });

      if (item.fullUrl && item.fullUrl !== thumbUrl && typeof Image !== 'undefined') {
        const hi = new Image();
        hi.onload = () => {
          if (openTokenRef.current === token) {
            setPlateSrc(hi.src);
          }
        };
        hi.src = item.fullUrl;
      }
    },
    [focusedIndex, lightClosing, onAfterOpen, plateRef, closeBtnRef, reducedMotion]
  );

  const closeModule = useCallback(() => {
    if (focusedIndex < 0) return;
    const sourceEl = sourceElRef.current;
    ++openTokenRef.current;
    setFocusedIndex(-1);
    setLightClosing(true);

    const plate = plateRef.current;
    const from = sourceEl?.getBoundingClientRect?.();
    const to = plate?.getBoundingClientRect?.();

    if (plate && from && to && to.width > 0 && !reducedMotion) {
      plate.style.transform = flipTarget(from, to);
      plate.style.opacity = '0';
    }

    window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(
      () => {
        if (plate) {
          plate.style.transition = 'none';
          plate.style.transform = '';
          plate.style.opacity = '';
          void plate.offsetWidth;
          plate.style.transition = '';
        }
        setLightClosing(false);
        sourceElRef.current = null;
        if (sourceEl?.isConnected && typeof sourceEl.focus === 'function') {
          sourceEl.focus({ preventScroll: true });
        }
        onAfterClose?.();
      },
      reducedMotion ? 140 : 640
    );
  }, [focusedIndex, plateRef, reducedMotion, onAfterClose]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  return {
    focusedIndex,
    isLit: focusedIndex >= 0,
    lightClosing,
    plateSrc,
    openModule,
    closeModule,
  };
}
