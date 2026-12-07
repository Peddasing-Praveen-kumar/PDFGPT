import React from 'react';
import { Award, CheckCircle2, FileText } from 'lucide-react';

/**
 * Dimensional CSS 3D floating document stack & A+ score badge used across Login, Dashboard, and Library.
 */
export function FloatingDocumentStack({ compact = false, countLabel = 'PDF', className = '' }) {
  return (
    <div
      className={`floating-doc-stack ${compact ? 'compact' : ''} ${className}`.trim()}
      aria-hidden="true"
    >
      <div className="doc-sheet sheet-back" />
      <div className="doc-sheet sheet-mid">
        <span className="doc-sheet-tag">NOTES</span>
      </div>
      <div className="doc-sheet sheet-front">
        <div className="doc-front-fold" />
        <div className="doc-front-icon">
          <FileText size={compact ? 14 : 18} />
        </div>
        <span className="doc-front-badge">{countLabel}</span>
        <div className="doc-front-lines">
          <span />
          <span className="short" />
        </div>
      </div>
    </div>
  );
}

export function FloatingScoreTile({ label = 'A+', caption = 'Quiz score', className = '' }) {
  return (
    <div className={`floating-score-tile ${className}`.trim()} aria-hidden="true">
      <div className="score-tile-face">
        <strong>{label}</strong>
        <span>
          <Award size={12} /> {caption}
        </span>
      </div>
    </div>
  );
}

export function FloatingVerifiedPill({ label = 'Verified citations', className = '' }) {
  return (
    <div className={`floating-verified-tile ${className}`.trim()} aria-hidden="true">
      <CheckCircle2 size={14} />
      <span>{label}</span>
    </div>
  );
}

export default FloatingDocumentStack;
