import React, { useState } from 'react';
import {
  BookOpenCheck,
  BrainCircuit,
  ChevronRight,
  FileSearch,
  GitBranch,
  GraduationCap,
  Layers,
} from 'lucide-react';
import SourceCard from './SourceCard';

export default function SourcePanel({
  activeDoc,
  selectedCitation,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}) {
  const [passageFilter, setPassageFilter] = useState('');
  const citation = selectedCitation?.citation || null;

  if (collapsed) {
    return (
      <aside className="source-panel source-panel-collapsed" aria-label="Cited passage viewer">
        <button
          type="button"
          className="icon-pill-btn"
          onClick={onToggleCollapse}
          aria-label="Expand source verification panel"
          title="Expand Source Panel"
        >
          <BookOpenCheck size={18} />
        </button>
      </aside>
    );
  }

  const passages = activeDoc?.passages || [];
  const filteredPassages = passageFilter.trim()
    ? passages.filter(
        (p) =>
          p.text.toLowerCase().includes(passageFilter.toLowerCase()) ||
          p.location_label.toLowerCase().includes(passageFilter.toLowerCase())
      )
    : passages;

  return (
    <aside className="source-panel" aria-label="Cited passage viewer and learning actions">
      <div className="source-panel-header">
        <div className="source-panel-title">
          <BookOpenCheck size={18} />
          <h2>Source Evidence</h2>
        </div>
        <div className="source-panel-header-right">
          {activeDoc && (
            <span className="active-handout-badge" title={activeDoc.filename}>
              {activeDoc.filename}
            </span>
          )}
          {onToggleCollapse && (
            <button
              type="button"
              className="icon-pill-btn"
              onClick={onToggleCollapse}
              aria-label="Collapse source panel"
              title="Collapse source panel"
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>

      <div className="source-panel-body">
        {citation ? (
          <div className="selected-source-wrap">
            <SourceCard citation={citation} />
          </div>
        ) : (
          <div className="source-empty-state">
            <FileSearch size={26} className="empty-source-icon" />
            <h3>Click any citation to verify</h3>
            <p>
              Click any <strong>[1]</strong> source pill inside an AI answer to inspect the exact
              filename, page or paragraph, and verbatim quotation from your notes.
            </p>
          </div>
        )}

        {passages.length > 0 && (
          <div className="indexed-passages-section">
            <div className="indexed-passages-heading">
              <span>Indexed Passages ({filteredPassages.length}/{passages.length})</span>
            </div>
            <input
              type="search"
              className="text-input input-compact"
              value={passageFilter}
              onChange={(e) => setPassageFilter(e.target.value)}
              placeholder="Filter stored passages..."
              aria-label="Filter indexed passages"
            />
            <div className="indexed-passages-list">
              {filteredPassages.map((p) => {
                const isHighlighted =
                  citation &&
                  (citation.doc_id || selectedCitation?.docId) === p.doc_id &&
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

        {onNavigate && activeDoc && (
          <div className="source-studio-actions">
            <span className="indexed-passages-heading">Practice These Notes</span>
            <div className="source-action-chips">
              <button
                type="button"
                className="studio-quick-pill accent-yellow"
                onClick={() => onNavigate('recovery')}
              >
                <GraduationCap size={13} />
                <span>Recovery</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill accent-orange"
                onClick={() => onNavigate('quiz')}
              >
                <BrainCircuit size={13} />
                <span>Quiz Lab</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill accent-pink"
                onClick={() => onNavigate('flashcards')}
              >
                <Layers size={13} />
                <span>Flashcards</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill accent-lavender"
                onClick={() => onNavigate('mindmap')}
              >
                <GitBranch size={13} />
                <span>Mind Maps</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
