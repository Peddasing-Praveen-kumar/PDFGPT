import React, { Suspense, lazy } from 'react';
import LayeredIllustration from './LayeredIllustration';
import { HybridCard } from '../ui/PaperGlass';
import { useMotionPreferences } from '../motion/MotionEngine';

const IS_TEST_ENV =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));

const LazyStudioHeroScene3D = lazy(() => import('./StudioHeroScene3D'));

/**
 * Uilora Paper Glass StudioHero Banner.
 * Features HybridCard translucent white/pastel surface, 3px black border, hard 6px offset shadow,
 * Fredoka display title, Gochi Hand handwritten sub-label accent, and draggable Paper Glass Sticker.
 * Automatically simplifies when `compact` after generation results appear.
 */
export default function StudioEditorialBanner({
  titlePrimary,
  titleAccent = '',
  description,
  illustration = 'mindmap',
  compact = false,
  action = null,
  className = '',
  'data-testid': dataTestId,
}) {
  const { allowHeroWebGL, reducedMotion } = useMotionPreferences();
  const useWebGLHero = !compact && allowHeroWebGL && !reducedMotion && !IS_TEST_ENV;

  const fallbackArtwork = (
    <LayeredIllustration variant={illustration} compact={compact} />
  );

  return (
    <HybridCard
      as="header"
      interactive={false}
      delay={0.04}
      className={`retro-studio-banner pg-studio-hero ${compact ? 'retro-studio-banner--compact' : ''} ${className}`.trim()}
      data-testid={dataTestId}
    >
      {/* Dimensional Paper Glass SVG / Optional Three.js Sculpture */}
      <div className="retro-banner-visuals" aria-hidden="true">
        {useWebGLHero ? (
          <Suspense fallback={fallbackArtwork}>
            <LazyStudioHeroScene3D
              variant={illustration}
              fallback={fallbackArtwork}
              minHeight={156}
            />
          </Suspense>
        ) : (
          fallbackArtwork
        )}
      </div>

      {/* Sharp Fredoka Display Headline */}
      <div className="retro-banner-content">
        <div className="retro-banner-head-row">
          <h1 className="retro-banner-title">
            <span className="visually-hidden">
              {titleAccent ? `${titlePrimary} ${titleAccent}` : titlePrimary}
            </span>
            <span aria-hidden="true" className="retro-banner-title-visual">
              <span className="retro-title-navy">{titlePrimary}</span>
              {titleAccent && (
                <>
                  {' '}
                  <span className="retro-title-orange">{titleAccent}</span>
                </>
              )}
            </span>
          </h1>
          {action && <div className="retro-banner-action">{action}</div>}
        </div>
        {description && (
          <p className="mt-1.5 max-w-2xl text-sm md:text-[15px] leading-relaxed font-medium text-slate-700 dark:text-slate-200">
            {description}
          </p>
        )}
      </div>
    </HybridCard>
  );
}
