import React from 'react';
import { BookOpenCheck, FileSearch } from 'lucide-react';
import SourceCard from './SourceCard';

export default function SourcePanel({ activeDoc, selectedCitation }) {
  const citation = selectedCitation?.citation || null;

  return (
    <aside className="source-panel" aria-label="Cited passage viewer">
      <div className="source-panel-header">
        <div className="source-panel-title">
          <BookOpenCheck size={18} />
          <h2>Source Verification</h2>
        </div>
        {activeDoc && (
          <span className="active-handout-badge" title={activeDoc.filename}>
            Active: {activeDoc.filename}
          </span>
        )}
      </div>

      <div className="source-panel-body">
        {citation ? (
          <div className="selected-source-wrap">
            <SourceCard citation={citation} />
          </div>
        ) : (
          <div className="source-empty-state">
            <FileSearch size={28} className="empty-source-icon" />
            <h3>Click any citation to verify</h3>
            <p>
              When the assistant cites your notes with badges like <strong>[1]</strong>, click the
              citation to inspect the exact filename, page or paragraph number, and verbatim passage here.
            </p>
          </div>
        )}

        {activeDoc && activeDoc.passages && activeDoc.passages.length > 0 && (
          <div className="indexed-passages-section">
            <div className="indexed-passages-heading">
              <span>Indexed Passages ({activeDoc.passages.length})</span>
            </div>
            <div className="indexed-passages-list">
              {activeDoc.passages.map((p) => {
                const isHighlighted =
                  citation &&
                  selectedCitation?.docId === p.doc_id &&
                  citation.passage_id === p.passage_id;
                return (
                  <div
                    key={`${p.doc_id}-${p.passage_id}`}
                    className={`indexed-passage-item ${isHighlighted ? 'highlighted' : ''}`}
                  >
                    <div className="indexed-passage-meta">
                      <span className="pid-tag">{p.passage_id}</span>
                      <span>{p.location_label}</span>
                    </div>
                    <p className="indexed-passage-preview">{p.text}</p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
