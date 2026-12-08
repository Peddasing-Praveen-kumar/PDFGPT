import React from 'react';
import LayeredIllustration, { RetroStripedSunset } from './LayeredIllustration';

/**
 * Reusable 7-Layer Retro Editorial Banner matching the supplied studio screenshots:
 * 1. Cream paper backdrop (#F7E6CC / #FFF7EB)
 * 2. Static subtle paper grain (CSS pointer-events: none)
 * 3. Striped sunset sun (#FF7918)
 * 4. Layered Ocean Blue (#355D8C) + Deep Navy (#102344) waves
 * 5. Dimensional SVG + CSS 3D educational illustration
 * 6. Real HTML bold condensed Anton headline (Navy top + Sunset Orange emphasis lines)
 * 7. Crisp Cream functional description anchored over the dark navy wave horizon
 * Collapses smoothly to compact height when active learning results are generated.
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
  return (
    <header
      className={`retro-studio-banner ${compact ? 'retro-studio-banner--compact' : ''} ${className}`.trim()}
      data-testid={dataTestId}
    >
      {/* Layer 2: Subtle static paper grain */}
      <div className="retro-banner-grain" aria-hidden="true" />

      {/* Layer 3 & 5: Striped Orange Sunset + Dimensional Artwork */}
      <div className="retro-banner-visuals" aria-hidden="true">
        <RetroStripedSunset className="retro-banner-sunset" />
        <LayeredIllustration variant={illustration} compact={compact} />
      </div>

      {/* Layer 6: Real HTML Bold Condensed Headline */}
      <div className="retro-banner-content">
        <div className="retro-banner-head-row">
          <h1 className="retro-banner-title">
            <span className="visually-hidden">
              {titleAccent ? `${titlePrimary} ${titleAccent}` : titlePrimary}
            </span>
            <span aria-hidden="true">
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

      {/* Layer 4: Layered Ocean Blue & Deep Navy Waves */}
      <svg
        className="retro-banner-waves"
        viewBox="0 0 1200 72"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M0,34 C190,6 360,54 570,26 C790,-2 980,48 1200,18 L1200,72 L0,72 Z"
          fill="#355D8C"
        />
        <path
          d="M0,48 C220,66 430,24 670,46 C890,66 1050,32 1200,48 L1200,72 L0,72 Z"
          fill="#102344"
        />
      </svg>

      {/* Layer 7: Crisp Cream Functional Summary inside Navy Horizon Band */}
      {description && (
        <div className="retro-banner-sub-bar">
          <p className="retro-banner-desc">{description}</p>
        </div>
      )}
    </header>
  );
}
