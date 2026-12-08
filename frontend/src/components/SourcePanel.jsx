import React, { useEffect, useMemo, useState } from 'react';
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
import { PaperGlassEvidenceToolbar } from './ui/PaperGlass';

const PASSAGE_PREVIEW_LIMIT = 190;
const PASSAGES_PAGE_SIZE = 25;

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

function HighlightedText({ text, query }) {
  const q = String(query || '').trim();
  const str = String(text || '');
  if (!q || q.length < 2) return str;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = str.split(re);
  if (parts.length <= 1) return str;
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="ev-highlight">
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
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
  const [locationFilter, setLocationFilter] = useState('all');
  const [activeTab, setActiveTab] = useState('all');
  const [expandedKeys, setExpandedKeys] = useState({});
  const [visibleLimit, setVisibleLimit] = useState(PASSAGES_PAGE_SIZE);
  const citation = selectedCitation?.citation || null;

  useEffect(() => {
    setVisibleLimit(PASSAGES_PAGE_SIZE);
    setLocationFilter('all');
  }, [activeDoc?.doc_id]);

  useEffect(() => {
    setVisibleLimit(PASSAGES_PAGE_SIZE);
  }, [passageFilter, locationFilter]);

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

  const passages = activeDoc?.passages || [];
  const uniqueLocations = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const p of passages) {
      if (p.location_label && !seen.has(p.location_label)) {
        seen.add(p.location_label);
        list.push(p.location_label);
      }
    }
    return list;
  }, [passages]);

  React.useEffect(() => {
    if (collapsed || !selectedCitation) return undefined;
    const rafId = window.requestAnimationFrame(() => {
      const targetEl = document.querySelector('.source-panel [data-citation-active="true"]');
      if (targetEl && typeof targetEl.scrollIntoView === 'function') {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [collapsed, selectedCitation, activeTab]);

  if (collapsed) {
    return (
      <PaperGlassEvidenceToolbar
        collapsed
        className="source-panel source-panel-collapsed retro-glass retro-glass--rail"
        aria-label="Cited passage viewer"
        data-testid="source-panel"
      >
        <button
          type="button"
          className="icon-pill-btn retro-glass-icon-btn source-expand-btn"
          onClick={onToggleCollapse}
          aria-label="Expand source verification panel"
          title="Expand Source Evidence"
          data-testid="source-panel-expand"
        >
          <BookOpenCheck size={18} />
          {answerCitations.length > 0 && (
            <span className="source-rail-count mono-num">{answerCitations.length}</span>
          )}
        </button>
      </PaperGlassEvidenceToolbar>
    );
  }

  const filteredPassages = passages.filter((p) => {
    if (locationFilter !== 'all' && p.location_label !== locationFilter) return false;
    const q = passageFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      p.text.toLowerCase().includes(q) ||
      p.location_label.toLowerCase().includes(q) ||
      p.passage_id.toLowerCase().includes(q) ||
      (p.section_title || '').toLowerCase().includes(q)
    );
  });

  const visiblePassages = filteredPassages.slice(0, visibleLimit);
  const remainingCount = Math.max(0, filteredPassages.length - visiblePassages.length);

  const hasCitedTab = answerCitations.length > 0 || Boolean(citation);
  const currentTab = hasCitedTab ? activeTab : 'all';

  return (
    <PaperGlassEvidenceToolbar
      className="source-panel source-panel-expanded retro-glass retro-glass--evidence"
      aria-label="Cited passage viewer and learning actions"
      data-testid="source-panel"
    >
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
              className="icon-pill-btn retro-glass-icon-btn"
              onClick={onToggleCollapse}
              aria-label="Collapse source panel"
              title="Collapse source panel"
              data-testid="source-panel-collapse"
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
                className={`source-tab-btn motion-btn ${currentTab === 'cited' ? 'active' : ''}`}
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
              className={`source-tab-btn motion-btn ${currentTab === 'all' ? 'active' : ''}`}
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
                      data-citation-active={isHighlighted ? 'true' : undefined}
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
                <div className="source-filter-row">
                  <input
                    type="search"
                    className="text-input input-compact"
                    value={passageFilter}
                    onChange={(e) => setPassageFilter(e.target.value)}
                    placeholder="Filter stored passages..."
                    aria-label="Filter indexed passages"
                  />
                  {uniqueLocations.length > 1 && (
                    <select
                      aria-label="Filter by page or section"
                      className="select-compact source-location-select"
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                      data-testid="source-location-filter"
                    >
                      <option value="all">All locations ({uniqueLocations.length})</option>
                      {uniqueLocations.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="indexed-passages-list" data-testid="indexed-passages-list">
                  {visiblePassages.map((p) => {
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
                        data-citation-active={isHighlighted ? 'true' : undefined}
                        className={`indexed-passage-item ${isHighlighted ? 'highlighted' : ''}`}
                      >
                        <div className="indexed-passage-meta">
                          <span className="pid-tag">{p.passage_id}</span>
                          <span>
                            {p.section_title ? `${p.location_label} · ${p.section_title}` : p.location_label}
                          </span>
                        </div>
                        <p className="indexed-passage-preview">
                          <HighlightedText text={body} query={passageFilter} />
                        </p>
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
                  {remainingCount > 0 && (
                    <div className="source-pagination-bar" data-testid="source-pagination-bar">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setVisibleLimit((prev) => prev + PASSAGES_PAGE_SIZE)}
                        data-testid="show-more-passages"
                      >
                        Show {Math.min(PASSAGES_PAGE_SIZE, remainingCount)} more ({remainingCount} left)
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setVisibleLimit(filteredPassages.length)}
                      >
                        Show all ({filteredPassages.length})
                      </button>
                    </div>
                  )}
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
                className="studio-quick-pill"
                onClick={() => onNavigate('recovery')}
              >
                <GraduationCap size={13} />
                <span>Recovery</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill"
                onClick={() => onNavigate('quiz')}
              >
                <BrainCircuit size={13} />
                <span>Quiz Lab</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill"
                onClick={() => onNavigate('flashcards')}
              >
                <Layers size={13} />
                <span>Flashcards</span>
              </button>
              <button
                type="button"
                className="studio-quick-pill"
                onClick={() => onNavigate('mindmap')}
              >
                <GitBranch size={13} />
                <span>Mind Maps</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </PaperGlassEvidenceToolbar>
  );
}
