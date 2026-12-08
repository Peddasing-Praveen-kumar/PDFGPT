import { useEffect, useRef, useState } from 'react';
import { ARCHIVE_EMBLEM_SVG_URL } from '../educationalAssets';

export function getThumbCap(width = 1366) {
  if (width <= 380) return 420;
  if (width <= 640) return 520;
  if (width <= 900) return 640;
  return 760;
}

export function downscaleAsset(url, cap = 760, { timeoutMs = 8500 } = {}) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      resolve(url);
      return;
    }
    const img = new Image();
    let finished = false;
    const finish = (out) => {
      if (!finished) {
        finished = true;
        resolve(out);
      }
    };
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!img.naturalWidth || img.naturalWidth <= cap) {
        finish(url);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = cap;
        canvas.height = Math.max(1, Math.round((img.naturalHeight * cap) / img.naturalWidth));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(url);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        if (typeof canvas.toBlob !== 'function') {
          finish(url);
          return;
        }
        canvas.toBlob(
          (blob) => {
            if (blob) {
              finish(URL.createObjectURL(blob));
            } else {
              finish(url);
            }
          },
          'image/webp',
          0.88
        );
      } catch {
        finish(url);
      }
    };
    img.onerror = () => finish(url);
    img.src = url;
    window.setTimeout(() => finish(url), timeoutMs);
  });
}

export default function useAssetPreloader(items = []) {
  const [resolvedUrls, setResolvedUrls] = useState({});
  const [emblemUrl, setEmblemUrl] = useState(ARCHIVE_EMBLEM_SVG_URL);
  const [loadedCount, setLoadedCount] = useState(0);
  const totalAssets = items.length + 1;
  const cacheRef = useRef(new Map());

  useEffect(() => {
    let active = true;
    const countedIds = new Set();
    const cap = getThumbCap(typeof window !== 'undefined' ? window.innerWidth : 1366);

    const recordAttempt = (key) => {
      if (!active || countedIds.has(key)) return;
      countedIds.add(key);
      setLoadedCount(countedIds.size);
    };

    items.forEach((item) => {
      const cacheKey = `${item.id}:${cap}:${item.thumbUrl.length}`;
      const cached = cacheRef.current.get(cacheKey);
      if (cached) {
        setResolvedUrls((prev) => (prev[item.id] === cached ? prev : { ...prev, [item.id]: cached }));
        recordAttempt(item.id);
        return;
      }
      downscaleAsset(item.thumbUrl, cap).then((outUrl) => {
        if (outUrl && outUrl.startsWith('blob:')) {
          const existing = cacheRef.current.get(cacheKey);
          if (existing && existing.startsWith('blob:') && existing !== outUrl) {
            try {
              URL.revokeObjectURL(outUrl);
            } catch {
              // Ignore
            }
            if (active) {
              setResolvedUrls((prev) => ({ ...prev, [item.id]: existing }));
              recordAttempt(item.id);
            }
            return;
          }
          cacheRef.current.set(cacheKey, outUrl);
        } else {
          cacheRef.current.set(cacheKey, outUrl);
        }
        if (active) {
          setResolvedUrls((prev) => ({ ...prev, [item.id]: outUrl }));
          recordAttempt(item.id);
        }
      });
    });

    const embKey = '__emblem__:160';
    const embCached = cacheRef.current.get(embKey);
    if (embCached) {
      setEmblemUrl(embCached);
      recordAttempt('__emblem__');
    } else {
      downscaleAsset(ARCHIVE_EMBLEM_SVG_URL, 160).then((outUrl) => {
        if (!cacheRef.current.has(embKey)) {
          cacheRef.current.set(embKey, outUrl);
        } else if (outUrl && outUrl.startsWith('blob:') && cacheRef.current.get(embKey) !== outUrl) {
          try {
            URL.revokeObjectURL(outUrl);
          } catch {
            // Ignore
          }
          outUrl = cacheRef.current.get(embKey);
        }
        if (active) {
          setEmblemUrl(outUrl);
          recordAttempt('__emblem__');
        }
      });
    }

    return () => {
      active = false;
    };
  }, [items]);

  // Revoke generated blob URLs strictly on component unmount cleanly
  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      for (const u of cache.values()) {
        if (typeof u === 'string' && u.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // Ignore revoke errors
          }
        }
      }
      cache.clear();
    };
  }, []);

  return {
    resolvedUrls,
    emblemUrl,
    loadedCount,
    totalAssets,
    progress: Math.min(1, loadedCount / Math.max(1, totalAssets)),
    allAssetsAttempted: loadedCount >= totalAssets,
  };
}
