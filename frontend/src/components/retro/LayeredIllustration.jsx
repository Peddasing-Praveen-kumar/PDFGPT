import React, { useId } from 'react';

/**
 * Dimensional Retro SVG + CSS 3D Educational Artwork for Module Banners.
 * Reproduces the cream, deep navy (#102344), ocean blue (#355D8C), and sunset orange (#FF7918)
 * dimensional illustrations shown across the reference studio banners.
 * Pure presentation layer; all decorative SVGs are hidden from assistive technology.
 */
export function RetroStripedSunset({ className = '', size = 220 }) {
  const uid = useId();
  const safeId = uid.replace(/[^a-zA-Z0-9_-]/g, '');
  const maskId = `retro-sun-stripes-${safeId}`;
  const gradId = `retro-sun-amber-${safeId}`;
  return (
    <svg
      viewBox="0 0 260 220"
      width={size}
      height={Math.round((size * 220) / 260)}
      fill="none"
      aria-hidden="true"
      className={`retro-banner-sun ${className}`.trim()}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFB86B" />
          <stop offset="52%" stopColor="#FF7918" />
          <stop offset="100%" stopColor="#C84A0A" />
        </linearGradient>
        <mask id={maskId}>
          <rect width="260" height="220" fill="#fff" />
          <rect x="0" y="122" width="260" height="6" fill="#000" />
          <rect x="0" y="138" width="260" height="7" fill="#000" />
          <rect x="0" y="155" width="260" height="9" fill="#000" />
          <rect x="0" y="174" width="260" height="11" fill="#000" />
          <rect x="0" y="195" width="260" height="13" fill="#000" />
        </mask>
      </defs>
      <circle
        cx="130"
        cy="112"
        r="102"
        fill={`url(#${gradId})`}
        mask={`url(#${maskId})`}
      />
      <circle
        cx="96"
        cy="74"
        r="34"
        fill="rgba(255, 249, 239, 0.24)"
        mask={`url(#${maskId})`}
      />
    </svg>
  );
}

export function LayeredIllustration({ variant = 'mindmap', compact = false, className = '' }) {
  const wrapClass = `retro-3d-art retro-art--${variant} ${compact ? 'is-compact' : ''} ${className}`.trim();

  switch (variant) {
    case 'mindmap':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            {/* Connecting edges with animated line-draw class */}
            <path d="M140 100L56 54" stroke="#102344" strokeWidth="6" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L234 50" stroke="#102344" strokeWidth="6" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L62 142" stroke="#102344" strokeWidth="5.5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L226 144" stroke="#102344" strokeWidth="5.5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L138 170" stroke="#102344" strokeWidth="5.5" strokeLinecap="round" className="retro-link-line" />

            {/* Extruded navy 3D rims behind cream nodes */}
            <circle cx="56" cy="59" r="22" fill="#102344" />
            <circle cx="56" cy="54" r="21" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />

            <circle cx="234" cy="55" r="28" fill="#102344" />
            <circle cx="234" cy="50" r="27" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />

            <circle cx="62" cy="147" r="19" fill="#102344" />
            <circle cx="62" cy="142" r="18" fill="#FFF7EB" stroke="#102344" strokeWidth="3.2" />

            <circle cx="226" cy="149" r="20" fill="#102344" />
            <circle cx="226" cy="144" r="19" fill="#FFF7EB" stroke="#102344" strokeWidth="3.2" />

            <circle cx="138" cy="174" r="17" fill="#102344" />
            <circle cx="138" cy="170" r="16" fill="#FFF7EB" stroke="#102344" strokeWidth="3.2" />

            {/* Central hub sphere */}
            <circle cx="140" cy="107" r="39" fill="#102344" />
            <circle cx="140" cy="100" r="38" fill="#FFF9F1" stroke="#102344" strokeWidth="4" />
            <circle cx="129" cy="89" r="10" fill="#FFE3BF" opacity="0.65" />
          </svg>
        </div>
      );

    case 'lessons':
      return (
        <div className={wrapClass} aria-hidden="true">
          <div className="retro-exploded-boards">
            {/* Layer 3 Bottom Warm Amber Plate */}
            <svg viewBox="0 0 280 210" fill="none" className="retro-3d-svg retro-boards-svg">
              <path
                d="M36 164L114 114L254 146L176 196Z"
                fill="#E8B97E"
                stroke="#102344"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              {/* Layer 2 Middle Deep Navy Plate with Dashed Nodes */}
              <path
                d="M32 126L114 74L260 106L178 158Z"
                fill="#1D3E6E"
                stroke="#102344"
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <path
                d="M32 126L178 158L178 164L32 132Z"
                fill="#102344"
              />
              <path d="M126 94L168 103L146 117L104 108Z" stroke="#FFF7EB" strokeWidth="2" strokeDasharray="4 3" />
              <path d="M74 122L108 129L90 140L56 133Z" stroke="#FFF7EB" strokeWidth="2" strokeDasharray="4 3" />
              <path d="M122 132L156 139L138 150L104 143Z" stroke="#FFF7EB" strokeWidth="2" strokeDasharray="4 3" />
              <path d="M170 142L204 149L186 160L152 153Z" stroke="#FFF7EB" strokeWidth="2" strokeDasharray="4 3" />

              {/* Vertical dashed registration guides between planes */}
              <path d="M58 76V122M176 108V154M240 58V102" stroke="#102344" strokeWidth="2.2" strokeDasharray="4 4" />

              {/* Layer 1 Top Warm Cream Interactive Flowchart Plane */}
              <path
                d="M32 76L114 20L264 52L182 108Z"
                fill="#FFF7EB"
                stroke="#102344"
                strokeWidth="3.2"
                strokeLinejoin="round"
                className="retro-board-top"
              />
              <path d="M122 38L172 48L150 64L100 54Z" fill="#FF7918" fillOpacity="0.22" stroke="#102344" strokeWidth="2.4" />
              <path d="M70 68L108 76L90 89L52 81Z" fill="#FFF9F1" stroke="#102344" strokeWidth="2.4" />
              <path d="M122 79L160 87L142 100L104 92Z" fill="#FFF9F1" stroke="#102344" strokeWidth="2.4" />
              <path d="M174 90L212 98L194 111L156 103Z" fill="#FFE3BF" stroke="#102344" strokeWidth="2.4" />
              <path d="M126 60L90 72M138 61L136 82M148 62L184 92" stroke="#102344" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      );

    case 'flashcards':
      return (
        <div className={wrapClass} aria-hidden="true">
          <div className="retro-card-stack-3d">
            <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-stack-svg">
              {/* Back ocean-blue layer */}
              <rect
                x="76"
                y="34"
                width="170"
                height="112"
                rx="14"
                transform="rotate(9 160 90)"
                fill="#355D8C"
                stroke="#102344"
                strokeWidth="3.5"
              />
              {/* Middle amber cream card */}
              <rect
                x="62"
                y="40"
                width="170"
                height="112"
                rx="14"
                transform="rotate(3 147 96)"
                fill="#FFC27D"
                stroke="#102344"
                strokeWidth="3.5"
              />
              {/* Front ruled paper card with navy extruded base shadow */}
              <rect
                x="44"
                y="54"
                width="176"
                height="116"
                rx="14"
                transform="rotate(-5 132 112)"
                fill="#102344"
              />
              <g transform="rotate(-5 130 107)">
                <rect
                  x="42"
                  y="49"
                  width="176"
                  height="116"
                  rx="14"
                  fill="#FFF7EB"
                  stroke="#102344"
                  strokeWidth="3.5"
                />
                <path d="M58 84H198" stroke="#102344" strokeWidth="4" strokeLinecap="round" />
                <path d="M58 104H178" stroke="#355D8C" strokeWidth="2.8" strokeLinecap="round" strokeOpacity="0.6" />
                <path d="M58 122H164" stroke="#355D8C" strokeWidth="2.8" strokeLinecap="round" strokeOpacity="0.45" />
                <path d="M58 140H142" stroke="#102344" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.7" />
                {/* Signature navy starburst glyph on corner */}
                <path
                  d="M178 68L182 78L192 75L185 83L193 90L182 88L178 98L174 88L163 90L171 83L164 75L174 78Z"
                  fill="#102344"
                />
              </g>
            </svg>
          </div>
        </div>
      );

    case 'quiz':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="66" y="42" width="166" height="128" rx="14" transform="rotate(4 149 106)" fill="#355D8C" stroke="#102344" strokeWidth="3.2" />
            <rect x="52" y="34" width="168" height="132" rx="14" fill="#102344" />
            <rect x="48" y="29" width="168" height="132" rx="14" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />
            <rect x="66" y="48" width="90" height="10" rx="5" fill="#102344" />
            <rect x="66" y="72" width="132" height="22" rx="7" fill="#FFE3BF" stroke="#102344" strokeWidth="2.4" />
            <circle cx="80" cy="83" r="6.5" fill="#FF7918" stroke="#102344" strokeWidth="2" />
            <path d="M94 83H172" stroke="#102344" strokeWidth="3" strokeLinecap="round" />
            <rect x="66" y="102" width="132" height="22" rx="7" fill="#FFFFFF" stroke="#102344" strokeWidth="2.2" />
            <circle cx="80" cy="113" r="6" fill="#FFF7EB" stroke="#102344" strokeWidth="2" />
            <path d="M94 113H154" stroke="#53647A" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="66" y="132" width="96" height="14" rx="7" fill="#FF7918" />
            {/* Dimensional verified checkmark badge */}
            <circle cx="204" cy="52" r="24" fill="#102344" />
            <circle cx="202" cy="48" r="23" fill="#FF7918" stroke="#102344" strokeWidth="3.5" />
            <path d="M192 48L199 55L214 40" stroke="#FFF7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );

    case 'recovery':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <path
              d="M46 146C74 102 106 132 140 94C170 60 200 68 232 48"
              stroke="#102344"
              strokeWidth="6.5"
              strokeLinecap="round"
              strokeDasharray="10 8"
              className="retro-link-line"
            />
            <circle cx="48" cy="149" r="20" fill="#102344" />
            <circle cx="46" cy="144" r="19" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />
            <text x="46" y="150" textAnchor="middle" fill="#102344" fontSize="14" fontWeight="800">1</text>

            <circle cx="142" cy="99" r="22" fill="#102344" />
            <circle cx="140" cy="94" r="21" fill="#FFC27D" stroke="#102344" strokeWidth="3.5" />
            <text x="140" y="100" textAnchor="middle" fill="#102344" fontSize="15" fontWeight="800">2</text>

            <circle cx="234" cy="53" r="25" fill="#102344" />
            <circle cx="232" cy="48" r="24" fill="#FF7918" stroke="#102344" strokeWidth="3.5" />
            <path d="M222 48L229 55L243 40" stroke="#FFF7EB" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );

    case 'tutor':
    case 'notes':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="44" y="42" width="194" height="128" rx="14" fill="#102344" />
            <rect x="40" y="37" width="96" height="128" rx="12" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />
            <rect x="136" y="37" width="98" height="128" rx="12" fill="#FFF9F1" stroke="#102344" strokeWidth="3.5" />
            <path d="M58 64H116M58 84H112M58 104H118M58 124H98" stroke="#102344" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="152" y="56" width="66" height="36" rx="8" fill="#FFE3BF" stroke="#102344" strokeWidth="2.5" />
            <circle cx="185" cy="74" r="10" fill="#FF7918" stroke="#102344" strokeWidth="2.2" />
            <path d="M154 112H216M154 130H202" stroke="#355D8C" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      );

    case 'voice':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <circle cx="140" cy="96" r="68" fill="#FFF7EB" fillOpacity="0.65" stroke="#102344" strokeWidth="2.5" strokeDasharray="6 6" />
            <rect x="114" y="40" width="52" height="82" rx="26" fill="#102344" />
            <rect x="112" y="36" width="52" height="80" rx="26" fill="#FF7918" stroke="#102344" strokeWidth="3.5" />
            <path d="M124 62H150M124 76H150M124 90H150" stroke="#FFF7EB" strokeWidth="3" strokeLinecap="round" />
            <path d="M90 92C90 124 112 144 138 144C164 144 186 124 186 92" stroke="#102344" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M138 144V168M112 168H164" stroke="#102344" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
        </div>
      );

    case 'labs':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            {/* Isometric Prism & Calibrated Circuit Nodes */}
            <polygon points="140,28 214,68 140,108 66,68" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="66,68 140,108 140,174 66,134" fill="#FFE3BF" stroke="#102344" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="214,68 140,108 140,174 214,134" fill="#355D8C" stroke="#102344" strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="140" cy="68" r="16" fill="#FF7918" stroke="#102344" strokeWidth="3" />
          </svg>
        </div>
      );

    default:
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="52" y="38" width="176" height="122" rx="14" fill="#102344" />
            <rect x="48" y="33" width="176" height="122" rx="14" fill="#FFF7EB" stroke="#102344" strokeWidth="3.5" />
            <rect x="70" y="96" width="24" height="38" rx="4" fill="#355D8C" />
            <rect x="106" y="74" width="24" height="60" rx="4" fill="#FFC27D" stroke="#102344" strokeWidth="2.5" />
            <rect x="142" y="54" width="24" height="80" rx="4" fill="#FF7918" stroke="#102344" strokeWidth="2.5" />
            <rect x="178" y="82" width="24" height="52" rx="4" fill="#102344" />
          </svg>
        </div>
      );
  }
}

export default LayeredIllustration;
