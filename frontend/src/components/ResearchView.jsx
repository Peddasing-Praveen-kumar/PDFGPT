import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Loader2,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { defineGlossaryTerm, searchPublicResearch } from '../api';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';

const PROVIDERS = [
  { id: 'crossref', label: 'Crossref' },
  { id: 'openalex', label: 'OpenAlex' },
  { id: 'arxiv', label: 'arXiv' },
  { id: 'openlibrary', label: 'Open Library' },
];

export default function ResearchView({ activeDoc }) {
  const [query, setQuery] = useState(() => {
    const clean = (activeDoc?.filename || '').replace(/\.[^.]+$/, '').replace(/[_()-]+/g, ' ').trim();
    return clean && clean.length >= 3 ? clean : 'linear regression';
  });
  const [selectedProviders, setSelectedProviders] = useState(['crossref', 'openalex']);
  const [researchData, setResearchData] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [term, setTerm] = useState('');
  const [glossaryRes, setGlossaryRes] = useState(null);
  const [glossaryLoading, setGlossaryLoading] = useState(false);
  const [glossaryError, setGlossaryError] = useState(null);

  const toggleProvider = (id) => {
    setSelectedProviders((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((p) => p !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleResearchSubmit = async (e) => {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await searchPublicResearch({ query: q, providers: selectedProviders, limit: 5 });
      setResearchData(res);
    } catch (err) {
      setSearchError(err.message || 'External research lookup failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleGlossarySubmit = async (e) => {
    e.preventDefault();
    const cleanTerm = term.trim();
    if (!cleanTerm || glossaryLoading) return;
    setGlossaryLoading(true);
    setGlossaryError(null);
    try {
      const res = await defineGlossaryTerm({ term: cleanTerm, docId: activeDoc?.doc_id });
      setGlossaryRes(res);
    } catch (err) {
      setGlossaryError(err.message || 'Could not look up glossary term.');
    } finally {
      setGlossaryLoading(false);
    }
  };

  const handleCopyRef = (item) => {
    const authors = (item.authors || []).slice(0, 3).join(', ') || 'Unknown Author';
    const refText = `${authors} (${item.year || 'n.d.'}). ${item.title}. ${item.venue || item.provider}.${item.doi ? ` DOI: ${item.doi}` : ''}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(refText).then(() => {
        setCopiedId(item.canonical_id);
        setTimeout(() => setCopiedId(null), 1500);
      }).catch(() => {});
    }
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Research &"
          titleAccent="Glossary Explorer"
          description="Search peer-reviewed DOIs, preprints, and textbooks via official scholarly APIs."
          illustration="notes"
          compact
        />

        <div className="bento-card research-boundary-banner" role="note" data-testid="external-boundary-notice">
          <Globe2 size={16} />
          <span>
            <strong>Source Separation Policy:</strong> Public API results (Crossref, OpenAlex, arXiv, Open Library, DictionaryAPI) are{' '}
            <em>external supplementary references</em> and are never mixed unverified into citations from your uploaded handouts.
          </span>
        </div>

        <div className="diag-two-col">
          {/* Literature & Books Search */}
          <section className="bento-card">
            <h2>Academic &amp; Textbook Search</h2>
            <form onSubmit={handleResearchSubmit} className="studio-form-card" style={{ marginTop: 12 }}>
              <div className="form-inline-row">
                <input
                  type="search"
                  className="text-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Topic, protocol, algorithm, or author..."
                  aria-label="Academic search query"
                  data-testid="research-query-input"
                />
                <LiquidWaveButton
                  type="submit"
                  size="sm"
                  disabled={searching || !query.trim()}
                  loading={searching}
                  initialLabel="Search"
                  hoverLabel="Find Papers"
                  loadingLabel="Searching…"
                  icon={<Search size={15} />}
                />
              </div>

              <div className="doc-selector-row" aria-label="Research providers">
                {PROVIDERS.map((p) => {
                  const active = selectedProviders.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`chip-toggle ${active ? 'active' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleProvider(p.id)}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </form>

            {searchError && <div className="inline-alert-error" style={{ marginTop: 12 }}>{searchError}</div>}

            {researchData && (
              <div className="research-results-list" style={{ marginTop: 14 }} data-testid="research-results-list">
                <div className="indexed-passages-heading mono-num">
                  {researchData.total_results} unique external references · Providers: {researchData.providers_checked.join(', ')}
                  {researchData.cache_hit ? ' · Cached' : ''}
                </div>
                {researchData.results.length === 0 ? (
                  <p className="muted-sm">No external records matched that query.</p>
                ) : (
                  researchData.results.map((item) => (
                    <article key={item.canonical_id} className="research-result-card">
                      <div className="research-card-meta">
                        <span className="external-ref-pill">{item.provider}</span>
                        {item.year && <span className="mini-badge mono-num">{item.year}</span>}
                        {item.doi && <span className="mini-badge mono-num">DOI: {item.doi}</span>}
                      </div>
                      <h3>{item.title}</h3>
                      {item.authors?.length > 0 && (
                        <small className="muted-sm">{item.authors.join(', ')}{item.venue ? ` · ${item.venue}` : ''}</small>
                      )}
                      {item.summary && <p className="research-summary">{item.summary}</p>}
                      <div className="research-card-actions">
                        {item.url && item.url.startsWith('https://') && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="retro-glass-btn btn-sm"
                          >
                            <ExternalLink size={13} />
                            <span>Open Record</span>
                          </a>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handleCopyRef(item)}
                        >
                          {copiedId === item.canonical_id ? <Check size={13} /> : <Copy size={13} />}
                          <span>{copiedId === item.canonical_id ? 'Copied Ref' : 'Copy Reference'}</span>
                        </button>
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}
          </section>

          {/* Note-First Technical Glossary */}
          <section className="bento-card">
            <h2>Smart Technical Glossary</h2>
            <p className="muted-sm">
              Checks {activeDoc ? <strong>{activeDoc.filename}</strong> : 'uploaded workshop notes'} first before consulting DictionaryAPI.
            </p>
            <form onSubmit={handleGlossarySubmit} className="studio-form-card" style={{ marginTop: 12 }}>
              <div className="form-inline-row">
                <input
                  type="text"
                  className="text-input"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder="Enter term (e.g., OSPF, dropna, regression)..."
                  aria-label="Glossary term"
                  data-testid="glossary-term-input"
                />
                <LiquidWaveButton
                  type="submit"
                  size="sm"
                  disabled={glossaryLoading || !term.trim()}
                  loading={glossaryLoading}
                  initialLabel="Define"
                  hoverLabel="Look Up"
                  loadingLabel="Defining…"
                  icon={<BookOpen size={15} />}
                />
              </div>
            </form>

            {glossaryError && <div className="inline-alert-error" style={{ marginTop: 12 }}>{glossaryError}</div>}

            {glossaryRes && (
              <div className="glossary-results-wrap" style={{ marginTop: 14 }} data-testid="glossary-results">
                <div className="glossary-source-section">
                  <div className="indexed-passage-meta">
                    <span className={glossaryRes.grounded_in_notes ? 'verified-pill' : 'mini-badge'}>
                      <ShieldCheck size={12} />
                      <span>
                        {glossaryRes.grounded_in_notes
                          ? 'Found in Uploaded Notes'
                          : 'Not Directly Defined in Active Notes'}
                      </span>
                    </span>
                  </div>
                  {glossaryRes.note_citations.map((hit, idx) => (
                    <div key={`${hit.passage_id}-${idx}`} className="indexed-passage-item highlighted">
                      <div className="indexed-passage-meta">
                        <span className="pid-tag">{hit.passage_id}</span>
                        <span>{hit.filename} · {hit.location_label}</span>
                      </div>
                      <p className="indexed-passage-preview">{hit.excerpt}</p>
                    </div>
                  ))}
                </div>

                {glossaryRes.dictionary_entries?.length > 0 && (
                  <div className="glossary-dict-section" style={{ marginTop: 12 }}>
                    <span className="external-ref-pill">External Dictionary ({glossaryRes.dictionary_source})</span>
                    {glossaryRes.dictionary_entries.map((entry, idx) => (
                      <div key={idx} className="glossary-dict-item">
                        <strong>{entry.part_of_speech || 'term'}:</strong> {entry.definition}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
