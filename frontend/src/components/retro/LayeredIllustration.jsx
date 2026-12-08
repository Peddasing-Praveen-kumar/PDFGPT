import React from 'react';

/**
 * Pastel sun highlight stub kept for backwards-compatible named imports.
 */
export function RetroStripedSunset({ className = '', size = 180 }) {
  return (
    <svg
      viewBox="0 0 180 180"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <circle cx="90" cy="90" r="64" fill="#FACC15" fillOpacity="0.45" stroke="#000000" strokeWidth="3" />
    </svg>
  );
}

/**
 * Dimensional Uilora Paper Glass Educational Artwork.
 * Features thick 3px black outlines (#000000), hard black offset drop shapes,
 * and cheerful Paper Glass pastels (#60A5FA blue, #F472B6 pink, #FACC15 yellow, #FF7918 orange, #FFFFFF white).
 */
export function LayeredIllustration({ variant = 'mindmap', compact = false, className = '' }) {
  const wrapClass = `retro-3d-art pg-illustration retro-art--${variant} ${compact ? 'is-compact' : ''} ${className}`.trim();

  switch (variant) {
    case 'mindmap':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <path d="M140 100L56 54" stroke="#000000" strokeWidth="5.5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L230 50" stroke="#000000" strokeWidth="5.5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L62 142" stroke="#000000" strokeWidth="5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L226 144" stroke="#000000" strokeWidth="5" strokeLinecap="round" className="retro-link-line" />
            <path d="M140 100L140 168" stroke="#000000" strokeWidth="5" strokeLinecap="round" className="retro-link-line" />

            <circle cx="59" cy="57" r="21" fill="#000000" />
            <circle cx="56" cy="54" r="21" fill="#60A5FA" stroke="#000000" strokeWidth="3.2" />

            <circle cx="233" cy="53" r="25" fill="#000000" />
            <circle cx="230" cy="50" r="25" fill="#F472B6" stroke="#000000" strokeWidth="3.2" />

            <circle cx="65" cy="145" r="18" fill="#000000" />
            <circle cx="62" cy="142" r="18" fill="#FACC15" stroke="#000000" strokeWidth="3" />

            <circle cx="229" cy="147" r="19" fill="#000000" />
            <circle cx="226" cy="144" r="19" fill="#EFF6FF" stroke="#000000" strokeWidth="3" />

            <circle cx="143" cy="171" r="16" fill="#000000" />
            <circle cx="140" cy="168" r="16" fill="#FDF2F8" stroke="#000000" strokeWidth="3" />

            <circle cx="144" cy="104" r="36" fill="#000000" />
            <circle cx="140" cy="100" r="36" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
            <circle cx="140" cy="100" r="16" fill="#FF7918" stroke="#000000" strokeWidth="2.5" />
          </svg>
        </div>
      );

    case 'lessons':
      return (
        <div className={wrapClass} aria-hidden="true">
          <div className="retro-exploded-boards">
            <svg viewBox="0 0 280 210" fill="none" className="retro-3d-svg retro-boards-svg">
              <path d="M40 164L118 114L254 146L176 196Z" fill="#000000" />
              <path d="M36 160L114 110L250 142L172 192Z" fill="#FACC15" stroke="#000000" strokeWidth="3" strokeLinejoin="round" />

              <path d="M36 126L118 74L260 106L178 158Z" fill="#000000" />
              <path d="M32 122L114 70L256 102L174 154Z" fill="#60A5FA" stroke="#000000" strokeWidth="3" strokeLinejoin="round" />
              <path d="M126 92L168 101L146 115L104 106Z" stroke="#FFFFFF" strokeWidth="2.2" strokeDasharray="4 3" />

              <path d="M58 76V122M176 108V154M240 58V102" stroke="#000000" strokeWidth="2.2" strokeDasharray="4 4" />

              <path d="M32 76L114 20L264 52L182 108Z" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" strokeLinejoin="round" className="retro-board-top" />
              <path d="M122 38L172 48L150 64L100 54Z" fill="#F472B6" stroke="#000000" strokeWidth="2.5" />
              <path d="M70 68L108 76L90 89L52 81Z" fill="#EFF6FF" stroke="#000000" strokeWidth="2.5" />
              <path d="M122 79L160 87L142 100L104 92Z" fill="#FEFCE8" stroke="#000000" strokeWidth="2.5" />
              <path d="M174 90L212 98L194 111L156 103Z" fill="#FF7918" stroke="#000000" strokeWidth="2.5" />
            </svg>
          </div>
        </div>
      );

    case 'flashcards':
      return (
        <div className={wrapClass} aria-hidden="true">
          <div className="retro-card-stack-3d">
            <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-stack-svg">
              <rect x="76" y="34" width="166" height="110" rx="18" transform="rotate(9 160 90)" fill="#60A5FA" stroke="#000000" strokeWidth="3.5" />
              <rect x="60" y="42" width="166" height="110" rx="18" transform="rotate(3 145 96)" fill="#FACC15" stroke="#000000" strokeWidth="3.5" />
              <rect x="46" y="55" width="174" height="114" rx="18" transform="rotate(-5 132 112)" fill="#000000" />
              <g transform="rotate(-5 130 107)">
                <rect x="42" y="49" width="174" height="114" rx="18" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
                <path d="M60 84H194" stroke="#000000" strokeWidth="4.2" strokeLinecap="round" />
                <path d="M60 104H174" stroke="#60A5FA" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M60 122H160" stroke="#F472B6" strokeWidth="3.2" strokeLinecap="round" />
                <path d="M60 140H138" stroke="#000000" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.65" />
                <circle cx="182" cy="70" r="12" fill="#F472B6" stroke="#000000" strokeWidth="2.5" />
              </g>
            </svg>
          </div>
        </div>
      );

    case 'quiz':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="66" y="42" width="164" height="126" rx="18" transform="rotate(4 149 106)" fill="#60A5FA" stroke="#000000" strokeWidth="3.2" />
            <rect x="52" y="34" width="166" height="130" rx="18" fill="#000000" />
            <rect x="48" y="29" width="166" height="130" rx="18" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
            <rect x="66" y="48" width="90" height="10" rx="5" fill="#000000" />
            <rect x="66" y="72" width="130" height="22" rx="8" fill="#FEFCE8" stroke="#000000" strokeWidth="2.5" />
            <circle cx="80" cy="83" r="6.5" fill="#FF7918" stroke="#000000" strokeWidth="2" />
            <path d="M94 83H172" stroke="#000000" strokeWidth="3" strokeLinecap="round" />
            <rect x="66" y="102" width="130" height="22" rx="8" fill="#EFF6FF" stroke="#000000" strokeWidth="2.2" />
            <circle cx="80" cy="113" r="6" fill="#FFFFFF" stroke="#000000" strokeWidth="2" />
            <path d="M94 113H154" stroke="#334155" strokeWidth="2.8" strokeLinecap="round" />
            <rect x="66" y="132" width="96" height="14" rx="7" fill="#FACC15" stroke="#000000" strokeWidth="2" />
            <circle cx="206" cy="52" r="24" fill="#000000" />
            <circle cx="202" cy="48" r="23" fill="#FF7918" stroke="#000000" strokeWidth="3.5" />
            <path d="M192 48L199 55L214 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );

    case 'recovery':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <path
              d="M46 146C74 102 106 132 140 94C170 60 200 68 232 48"
              stroke="#000000"
              strokeWidth="6"
              strokeLinecap="round"
              strokeDasharray="10 8"
              className="retro-link-line"
            />
            <circle cx="49" cy="148" r="20" fill="#000000" />
            <circle cx="46" cy="144" r="19" fill="#60A5FA" stroke="#000000" strokeWidth="3.2" />
            <text x="46" y="150" textAnchor="middle" fill="#000000" fontSize="14" fontWeight="800">1</text>

            <circle cx="143" cy="98" r="22" fill="#000000" />
            <circle cx="140" cy="94" r="21" fill="#FACC15" stroke="#000000" strokeWidth="3.2" />
            <text x="140" y="100" textAnchor="middle" fill="#000000" fontSize="15" fontWeight="800">2</text>

            <circle cx="235" cy="52" r="24" fill="#000000" />
            <circle cx="232" cy="48" r="23" fill="#FF7918" stroke="#000000" strokeWidth="3.2" />
            <path d="M222 48L229 55L243 40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      );

    case 'tutor':
    case 'notes':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="44" y="42" width="194" height="128" rx="18" fill="#000000" />
            <rect x="40" y="37" width="96" height="128" rx="16" fill="#FFFFFF" stroke="#000000" strokeWidth="3.2" />
            <rect x="136" y="37" width="98" height="128" rx="16" fill="#EFF6FF" stroke="#000000" strokeWidth="3.2" />
            <path d="M58 64H116M58 84H112M58 104H118M58 124H98" stroke="#000000" strokeWidth="3.2" strokeLinecap="round" />
            <rect x="152" y="56" width="66" height="36" rx="10" fill="#FACC15" stroke="#000000" strokeWidth="2.5" />
            <circle cx="185" cy="74" r="10" fill="#F472B6" stroke="#000000" strokeWidth="2.2" />
            <path d="M154 112H216M154 130H202" stroke="#000000" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
      );

    case 'voice':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <circle cx="140" cy="96" r="68" fill="#FDF2F8" stroke="#000000" strokeWidth="2.8" strokeDasharray="6 6" />
            <rect x="116" y="40" width="52" height="82" rx="26" fill="#000000" />
            <rect x="112" y="36" width="52" height="80" rx="26" fill="#F472B6" stroke="#000000" strokeWidth="3.2" />
            <path d="M124 62H150M124 76H150M124 90H150" stroke="#000000" strokeWidth="3" strokeLinecap="round" />
            <path d="M90 92C90 124 112 144 138 144C164 144 186 124 186 92" stroke="#000000" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M138 144V168M112 168H164" stroke="#000000" strokeWidth="4.5" strokeLinecap="round" />
          </svg>
        </div>
      );

    case 'labs':
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <polygon points="140,28 214,68 140,108 66,68" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="66,68 140,108 140,174 66,134" fill="#FACC15" stroke="#000000" strokeWidth="3.5" strokeLinejoin="round" />
            <polygon points="214,68 140,108 140,174 214,134" fill="#60A5FA" stroke="#000000" strokeWidth="3.5" strokeLinejoin="round" />
            <circle cx="140" cy="68" r="16" fill="#FF7918" stroke="#000000" strokeWidth="3" />
          </svg>
        </div>
      );

    default:
      return (
        <div className={wrapClass} aria-hidden="true">
          <svg viewBox="0 0 280 200" fill="none" className="retro-3d-svg retro-svg-float">
            <rect x="52" y="38" width="176" height="122" rx="18" fill="#000000" />
            <rect x="48" y="33" width="176" height="122" rx="18" fill="#FFFFFF" stroke="#000000" strokeWidth="3.5" />
            <rect x="70" y="96" width="24" height="38" rx="6" fill="#60A5FA" stroke="#000000" strokeWidth="2.4" />
            <rect x="106" y="74" width="24" height="60" rx="6" fill="#F472B6" stroke="#000000" strokeWidth="2.4" />
            <rect x="142" y="54" width="24" height="80" rx="6" fill="#FACC15" stroke="#000000" strokeWidth="2.4" />
            <rect x="178" y="82" width="24" height="52" rx="6" fill="#FF7918" stroke="#000000" strokeWidth="2.4" />
          </svg>
        </div>
      );
  }
}

export default LayeredIllustration;
