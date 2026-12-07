import React from 'react';
import { ExternalLink, FileText, MapPin, ShieldCheck, X } from 'lucide-react';

export default function SourceCard({ citation, onClose, compact = false }) {
  if (!citation) return null;
  const isExternal = citation.source_kind === 'external';

  return (
    <div
      className={`source-card ${compact ? 'source-card-compact' : ''} ${isExternal ? 'source-card-external' : ''}`}
      data-testid={compact ? 'mobile-source-card' : 'desktop-source-card'}
    >
      <div className="source-card-header">
        <div className="source-badges">
          <span className="citation-num-badge">Citation [{citation.citation_number}]</span>
          <span className="source-meta-badge">
            <FileText size={13} />
            <span>{citation.filename}</span>
          </span>
          <span className="source-location-badge">
            <MapPin size={13} />
            <span>{citation.location_label}</span>
          </span>
          {isExternal ? (
            <span className="external-ref-pill">
              <ExternalLink size={12} />
              <span>External Public Source</span>
            </span>
          ) : (
            citation.evidence_verified !== false && (
              <span className="verified-pill">
                <ShieldCheck size={12} />
                <span>Verified Passage</span>
              </span>
            )
          )}
        </div>

        {onClose && (
          <button
            type="button"
            className="icon-pill-btn"
            onClick={onClose}
            aria-label="Close source passage"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {citation.section_title && (
        <div className="source-section-title">
          <span className="pill-subtle">Section</span>
          <span>{citation.section_title}</span>
        </div>
      )}

      <blockquote className="source-quote" data-testid="source-supporting-text">
        {citation.supporting_text}
      </blockquote>

      <div className="source-footer">
        {isExternal ? (
          <span>
            Retrieved external reference metadata (unverified against uploaded workshop notes)
          </span>
        ) : (
          <span>Exact passage {citation.passage_id} read straight from uploaded notes</span>
        )}
      </div>
    </div>
  );
}
