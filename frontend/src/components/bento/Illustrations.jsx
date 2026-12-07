import React from 'react';

/* Original Workshop AI — Ember architectural educational SVG illustrations
 * Palette: #F97316 brand orange, #C2410C burnt orange, #FFB86B amber, #FFF0E5 peach,
 * #F5F3EF ivory, #242321 graphite, #E8E3DC stone hairline, #161616 obsidian.
 */

export function DocsToKnowledgeIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 280 200" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="20" y="28" width="110" height="142" rx="18" fill="#F5F3EF" stroke="#242321" strokeWidth="1.75" />
      <rect x="36" y="48" width="52" height="9" rx="4.5" fill="#F97316" />
      <rect x="36" y="68" width="76" height="7" rx="3.5" fill="#E8E3DC" />
      <rect x="36" y="84" width="62" height="7" rx="3.5" fill="#E8E3DC" />
      <rect x="36" y="100" width="72" height="7" rx="3.5" fill="#FFB86B" />
      <rect x="36" y="116" width="48" height="7" rx="3.5" fill="#E8E3DC" />
      <rect x="36" y="138" width="38" height="14" rx="7" fill="#242321" />
      <circle cx="48" cy="145" r="2.5" fill="#F97316" />

      <path d="M134 100C152 100 156 72 174 72" stroke="#65605B" strokeWidth="1.75" strokeLinecap="round" strokeDasharray="4 4" />
      <path d="M134 110C152 110 158 136 176 136" stroke="#F97316" strokeWidth="1.75" strokeLinecap="round" />

      <rect x="174" y="28" width="88" height="68" rx="16" fill="#FFF0E5" stroke="#242321" strokeWidth="1.75" />
      <path d="M192 52h44M192 67h28" stroke="#242321" strokeWidth="2.1" strokeLinecap="round" />
      <circle cx="238" cy="67" r="9.5" fill="#F97316" />
      <path d="M234 67l2.8 2.8 5.2-5.4" stroke="#161616" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

      <rect x="174" y="110" width="88" height="64" rx="16" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <circle cx="204" cy="142" r="13" fill="#242321" stroke="#242321" strokeWidth="1.6" />
      <circle cx="234" cy="132" r="7.5" fill="#FFB86B" stroke="#242321" strokeWidth="1.6" />
      <circle cx="234" cy="154" r="6.5" fill="#FF934D" stroke="#242321" strokeWidth="1.6" />
      <path d="M217 138l10-4M217 146l10 5" stroke="#242321" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function ConnectedNetworkIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 140 96" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <path d="M70 48L28 24M70 48L112 24M70 48L32 76M70 48L110 74" stroke="#65605B" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="70" cy="48" r="15" fill="#F97316" stroke="#242321" strokeWidth="1.75" />
      <circle cx="70" cy="48" r="5" fill="#161616" />
      <circle cx="28" cy="24" r="9.5" fill="#FFF0E5" stroke="#242321" strokeWidth="1.65" />
      <circle cx="112" cy="24" r="9.5" fill="#242321" stroke="#242321" strokeWidth="1.65" />
      <circle cx="32" cy="76" r="8.5" fill="#F5F3EF" stroke="#242321" strokeWidth="1.65" />
      <circle cx="110" cy="74" r="8.5" fill="#FFB86B" stroke="#242321" strokeWidth="1.65" />
    </svg>
  );
}

export function RecoveryJourneyIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 140 96" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <path
        d="M22 72C34 40 58 64 74 38C86 19 102 22 118 26"
        stroke="#65605B"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />
      <circle cx="22" cy="72" r="9.5" fill="#FFF0E5" stroke="#242321" strokeWidth="1.7" />
      <circle cx="70" cy="42" r="9.5" fill="#FFB86B" stroke="#242321" strokeWidth="1.7" />
      <circle cx="118" cy="26" r="11" fill="#F97316" stroke="#242321" strokeWidth="1.7" />
      <path d="M113 26l3.2 3.2 6.2-6.4" stroke="#161616" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function QuizTrophyIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 120 88" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="20" y="14" width="80" height="60" rx="14" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <circle cx="42" cy="36" r="9" fill="#F97316" stroke="#242321" strokeWidth="1.6" />
      <path d="M38 36l2.8 2.8 5-5.2" stroke="#161616" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="57" y="32" width="28" height="6.5" rx="3.25" fill="#242321" />
      <rect x="33" y="52" width="54" height="6.5" rx="3.25" fill="#FFB86B" />
    </svg>
  );
}

export function FlashcardDeckIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 120 88" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="26" y="18" width="74" height="50" rx="12" transform="rotate(-5 26 18)" fill="#FFF0E5" stroke="#242321" strokeWidth="1.6" />
      <rect x="24" y="20" width="74" height="50" rx="12" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <rect x="36" y="33" width="38" height="7" rx="3.5" fill="#F97316" />
      <rect x="36" y="47" width="48" height="5.5" rx="2.75" fill="#E8E3DC" />
    </svg>
  );
}

export function OpenNotebookIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 130 90" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="18" y="16" width="46" height="58" rx="9" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <rect x="64" y="16" width="46" height="58" rx="9" fill="#F5F3EF" stroke="#242321" strokeWidth="1.75" />
      <path d="M29 32h24M29 44h24M29 56h16" stroke="#C2410C" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="87" cy="40" r="10" fill="#FFF0E5" stroke="#242321" strokeWidth="1.6" />
      <path d="M84 40h6M87 37v6" stroke="#C2410C" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyLibraryIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 140 108" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="22" y="26" width="76" height="62" rx="14" fill="#FFF0E5" stroke="#242321" strokeWidth="1.75" />
      <rect x="38" y="16" width="76" height="62" rx="14" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <rect x="52" y="33" width="42" height="7" rx="3.5" fill="#F97316" />
      <rect x="52" y="47" width="48" height="5.5" rx="2.75" fill="#E8E3DC" />
      <circle cx="104" cy="70" r="13.5" fill="#161616" />
      <path d="M104 64v12M98 70h12" stroke="#F97316" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  );
}

export function MilestoneStarIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 88 88" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <circle cx="44" cy="44" r="32" stroke="rgba(255,147,77,0.34)" strokeWidth="1.5" strokeDasharray="4 4" />
      <circle cx="44" cy="44" r="20" fill="#242321" stroke="#F97316" strokeWidth="1.6" />
      <path d="M44 26v36M26 44h36M31.5 31.5l25 25M56.5 31.5l-25 25" stroke="#FFB86B" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="44" cy="44" r="4.5" fill="#F97316" />
    </svg>
  );
}

export function VisualLessonIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 130 90" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="18" y="16" width="94" height="58" rx="12" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <circle cx="46" cy="45" r="13" fill="#FFB86B" stroke="#242321" strokeWidth="1.6" />
      <rect x="70" y="32" width="28" height="26" rx="6" fill="#FFF0E5" stroke="#242321" strokeWidth="1.6" />
      <path d="M59 45h11" stroke="#F97316" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function AudioVoiceIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 130 90" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="24" y="16" width="82" height="58" rx="14" fill="#FFFFFF" stroke="#242321" strokeWidth="1.75" />
      <circle cx="65" cy="45" r="15" fill="#FFF0E5" stroke="#F97316" strokeWidth="1.75" />
      <path d="M44 45h8M78 45h8M65 26v6M65 58v6" stroke="#C2410C" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ConceptLabIllustration({ className = '' }) {
  return (
    <svg viewBox="0 0 130 90" fill="none" className={`bento-svg-art ${className}`} aria-hidden="true">
      <rect x="20" y="18" width="90" height="54" rx="13" fill="#F5F3EF" stroke="#242321" strokeWidth="1.75" />
      <polygon points="65,28 84,60 46,60" fill="#FFF0E5" stroke="#F97316" strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx="65" cy="48" r="5" fill="#242321" />
    </svg>
  );
}
