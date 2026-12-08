import React, { Suspense, lazy } from 'react';
import LayeredIllustration, { RetroStripedSunset } from './LayeredIllustration';
import { LiquidGlassSurface, LiquidWaveEdge } from './LiquidGlass';
import { useMotionPreferences } from '../motion/MotionEngine';

const IS_TEST_ENV =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));

const LazyStudioHeroScene3D = lazy(() => import('./StudioHeroScene3D'));

/**
 * Optical Liquid Glass Max Editorial Studio Banner.
 * Features:
 *  - Pointer-lit translucent LiquidGlassSurface hero plane (#FFF9EF / #FDFBF7 or smoked dark glass)
 *  - Interactive Three.js MeshPhysicalMaterial + GLSL OpticalLiquidPlane scene (with static fallback)
 *  - Space Grotesk Variable kinetic display headline with zero distortion on text nodes
 *  - Flowing LiquidWaveEdge optical meniscus crest + specular droplet horizon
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
  const isDark =
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';

  const fallbackArtwork = (
    <LayeredIllustration variant={illustration} compact={compact} />
  );

  return (
    <LiquidGlassSurface
      as="header"
      variant="hero"
      className={`retro-studio-banner ${compact ? 'retro-studio-banner--compact' : 'retro-hero-liquid-enter'} ${className}`.trim()}
      data-testid={dataTestId}
    >
      {/* Subtle static optical warmth mist (pointer-events: none) */}
      <div className="retro-banner-grain" aria-hidden="true" />

      {/* Optical Sunset & Interactive 3D Liquid Glass / SVG Artwork */}
      <div className="retro-banner-visuals" aria-hidden="true">
        <RetroStripedSunset className="retro-banner-sunset" />
        {useWebGLHero ? (
          <Suspense fallback={fallbackArtwork}>
            <LazyStudioHeroScene3D
              variant={illustration}
              fallback={fallbackArtwork}
              minHeight={176}
            />
          </Suspense>
        ) : (
          fallbackArtwork
        )}
      </div>

      {/* Sharp Display Headline (Never filtered or warped) */}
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
                  <br />
                  <span className="retro-title-orange">{titleAccent}</span>
                </>
              )}
            </span>
          </h1>
          {action && <div className="retro-banner-action">{action}</div>}
        </div>
      </div>

      {/* Optical Meniscus Wave Crest Matching Reference Liquid Horizon */}
      <LiquidWaveEdge
        position="bottom"
        dark={isDark}
        subtle={compact}
        className="retro-banner-meniscus-edge"
      />

      {/* Deep Horizon Band with Crisp Optical Summary */}
      {description && (
        <div className="retro-banner-sub-bar">
          <p className="retro-banner-desc">{description}</p>
        </div>
      )}
    </LiquidGlassSurface>
  );
}
