import React, { useEffect, useState } from 'react';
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

const PASSAGE_PREVIEW_LIMIT = 190;

function formatExcerpt(text, expanded) {
  const clean = String(text || '');
  if (expanded || clean.length <= PASSAGE_PREVIEW_LIMIT) {
    return { body: clean, truncated: false };
  }
  return {
    body: `${clean.slice(0, PASSAGE_PREVIEW_LIMIT).trimEnd()}…`,
    truncated: true,
  };
}

export default function SourcePanel({
  activeDoc,
  selectedCitation,
  answerCitations = [],
  latestAssistantMessageId = null,
  onSelectCitation,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}) {
  const [passageFilter, setPassageFilter] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [expandedKeys, setExpandedKeys] = useState({});
  const citation = selectedCitation?.citation || null;

  useEffect(() => {
    if (selectedCitation?.citation) {
      setActiveTab('cited');
    } else if (answerCitations.length > 0) {
      setActiveTab('cited');
    } else {
      setActiveTab('all');
    }
  }, [
    activeDoc?.doc_id,
    answerCitations.length,
    selectedCitation?.citation?.passage_id,
    selectedCitation?.citation?.citation_number,
  ]);

  const toggleExpand = (key, e) => {
    if (e) e.stopPropagation();
    setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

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
          p.location_label.toLowerCase().includes(passageFilter.toLowerCase()) ||
          p.passage_id.toLowerCase().includes(passageFilter.toLowerCase())
      )
    : passages;

  const hasCitedTab = answerCitations.length > 0 || Boolean(citation);
  const currentTab = hasCitedTab ? activeTab : 'all';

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
        {(hasCitedTab || passages.length > 0) && (
          <div className="source-tabs" role="tablist" aria-label="Evidence view switcher">
            {hasCitedTab && (
              <button
                type="button"
                role="tab"
                aria-selected={currentTab === 'cited'}
                className={`source-tab-btn ${currentTab === 'cited' ? 'active' : ''}`}
                onClick={() => setActiveTab('cited')}
                data-testid="source-tab-cited"
              >
                Answer Sources ({answerCitations.length || (citation ? 1 : 0)})
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={currentTab === 'all'}
              className={`source-tab-btn ${currentTab === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTab('all')}
              data-testid="source-tab-all"
            >
              All Passages ({passages.length})
            </button>
          </div>
        )}

        {currentTab === 'cited' && (
          <>
            {citation ? (
              <div className="selected-source-wrap">
                <SourceCard citation={citation} />
              </div>
            ) : (
              <div className="source-empty-state">
                <FileSearch size={24} className="empty-source-icon" />
                <h3>Click any citation to verify</h3>
                <p>
                  Select any <strong>[1]</strong> pill inside the answer or click a cited passage
                  below to inspect exact verbatim context.
                </p>
              </div>
            )}

            {answerCitations.length > 0 && (
              <div className="source-cited-list" data-testid="answer-sources-list">
                {answerCitations.map((cit, idx) => {
                  const key = `cit-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${idx}`;
                  const isHighlighted =
                    citation &&
                    citation.passage_id === cit.passage_id &&
                    (citation.doc_id || '') === (cit.doc_id || '') &&
                    citation.citation_number === cit.citation_number;
                  const expanded = Boolean(expandedKeys[key]);
                  const { body, truncated } = formatExcerpt(
                    cit.supporting_text || cit.quote || '',
                    expanded
                  );
                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      className={`source-cited-card ${isHighlighted ? 'highlighted' : ''}`}
                      onClick={() =>
                        onSelectCitation?.(
                          selectedCitation?.messageId || latestAssistantMessageId,
                          cit,
                          cit.doc_id || activeDoc?.doc_id
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectCitation?.(
                            selectedCitation?.messageId || latestAssistantMessageId,
                            cit,
                            cit.doc_id || activeDoc?.doc_id
                          );
                        }
                      }}
                    >
                      <div className="indexed-passage-meta">
                        <span className="pid-tag">
                          [{cit.citation_number}] {cit.passage_id}
                        </span>
                        <span>{cit.location_label}</span>
                      </div>
                      <p className="indexed-passage-preview">{body}</p>
                      {(truncated || expanded) && (
                        <button
                          type="button"
                          className="source-expand-btn"
                          onClick={(e) => toggleExpand(key, e)}
                        >
                          {expanded ? 'Show less' : 'Expand'}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {currentTab === 'all' && (
          <>
            {!citation && answerCitations.length === 0 && (
              <div className="source-empty-state">
                <FileSearch size={26} className="empty-source-icon" />
                <h3>Click any citation to verify</h3>
                <p>
                  Click any <strong>[1]</strong> source pill inside an AI answer to inspect the
                  exact filename, page or paragraph, and verbatim quotation from your notes.
                </p>
              </div>
            )}

            {passages.length > 0 && (
              <div className="indexed-passages-section">
                <div className="indexed-passages-heading">
                  <span>
                    Indexed Passages ({filteredPassages.length}/{passages.length})
                  </span>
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
                    const key = `${p.doc_id}-${p.passage_id}`;
                    const isHighlighted =
                      citation &&
                      (citation.doc_id || selectedCitation?.docId) === p.doc_id &&
                      citation.passage_id === p.passage_id;
                    const expanded = Boolean(expandedKeys[key]);
                    const { body, truncated } = formatExcerpt(p.text, expanded);
                    return (
                      <div
                        key={key}
                        className={`indexed-passage-item ${isHighlighted ? 'highlighted' : ''}`}
                      >
                        <div className="indexed-passage-meta">
                          <span className="pid-tag">{p.passage_id}</span>
                          <span>{p.location_label}</span>
                        </div>
                        <p className="indexed-passage-preview">{body}</p>
                        {(truncated || expanded) && (
                          <button
                            type="button"
                            className="source-expand-btn"
                            onClick={(e) => toggleExpand(key, e)}
                            data-testid="toggle-passage-expand"
                          >
                            {expanded ? 'Show less' : 'Expand'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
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
