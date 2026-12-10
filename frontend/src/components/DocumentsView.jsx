import React, { useEffect, useRef, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Eye,
  FileText,
  FileUp,
  GraduationCap,
  Layers,
  LayoutGrid,
  List,
  MessageSquareText,
  MoreHorizontal,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  activateDocument,
  deleteDocument,
  fetchDocumentById,
  renameDocument,
} from '../api';
import { EmptyLibraryIllustration } from './bento/Illustrations';
import LayeredIllustration from './retro/LayeredIllustration';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { GlassButton } from './retro/LiquidGlass';
import { FloatingDocumentStack } from './spatial/FloatingDocument';
import { MotionModal } from './motion/MotionEngine';

const PREVIEW_PAGE_SIZE = 20;

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDateLabel(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function DocumentsView({
  documents,
  activeDoc,
  selectedDocIds,
  onToggleSelectedDoc,
  onUploadFile,
  onOpenPasteModal,
  isUploading,
  uploadProgress = null,
  onDocumentsChanged,
  onOpenChat,
  onNavigate,
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [layoutMode, setLayoutMode] = useState('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [previewLimit, setPreviewLimit] = useState(PREVIEW_PAGE_SIZE);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [openMenuDocId, setOpenMenuDocId] = useState(null);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);
  const [busyDocId, setBusyDocId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    setPreviewLimit(PREVIEW_PAGE_SIZE);
  }, [previewDoc?.doc_id, activeDoc?.doc_id]);

  useEffect(() => {
    if (!openMenuDocId) return undefined;
    const handleDocClick = (e) => {
      if (!e.target?.closest?.('.doc-more-menu-wrap')) {
        setOpenMenuDocId(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setOpenMenuDocId(null);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleDocClick);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuDocId]);

  useEffect(() => {
    if (!confirmDeleteDoc) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !busyDocId) {
        setConfirmDeleteDoc(null);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [confirmDeleteDoc, busyDocId]);

  const filtered = documents.filter((d) => {
    const matchesSearch = !search.trim() || d.filename.toLowerCase().includes(search.toLowerCase());
    const matchesType =
      typeFilter === 'all' ||
      (typeFilter === 'active' ? activeDoc?.doc_id === d.doc_id : d.source_type === typeFilter);
    return matchesSearch && matchesType;
  });

  const inspectedDoc =
    previewDoc ||
    filtered.find((d) => d.doc_id === activeDoc?.doc_id) ||
    filtered[0] ||
    null;

  const inspectedPassages =
    inspectedDoc?.passages && inspectedDoc.passages.length > 0
      ? inspectedDoc.passages
      : inspectedDoc?.doc_id && activeDoc?.doc_id && inspectedDoc.doc_id === activeDoc.doc_id
        ? activeDoc.passages || []
        : [];

  const handleActivate = async (docId) => {
    if (busyDocId) return;
    setBusyDocId(docId);
    setActionError(null);
    try {
      const updated = await activateDocument(docId);
      await onDocumentsChanged(updated);
      setPreviewDoc(updated);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handlePreview = async (docId) => {
    if (busyDocId) return;
    setBusyDocId(docId);
    setActionError(null);
    try {
      const full = await fetchDocumentById(docId);
      setPreviewDoc(full);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleRenameSubmit = async (docId) => {
    if (!renameDraft.trim() || busyDocId) return;
    setBusyDocId(docId);
    setActionError(null);
    try {
      const updated = await renameDocument(docId, renameDraft.trim());
      setRenamingId(null);
      await onDocumentsChanged(updated?.is_active ? updated : activeDoc);
      if (previewDoc?.doc_id === docId) setPreviewDoc(updated);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteDoc || busyDocId) return;
    setBusyDocId(confirmDeleteDoc.doc_id);
    setActionError(null);
    try {
      const res = await deleteDocument(confirmDeleteDoc.doc_id);
      if (previewDoc?.doc_id === confirmDeleteDoc.doc_id) setPreviewDoc(null);
      setConfirmDeleteDoc(null);
      await onDocumentsChanged(res.active_document || null);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) onUploadFile(file);
  };

  const visiblePreviewPassages = inspectedPassages.slice(0, previewLimit);
  const remainingPreviewCount = Math.max(0, inspectedPassages.length - visiblePreviewPassages.length);

  return (
    <div className="view-scroll">
      <div className="page-container">
        {/* Compact Unified Header Toolbar + Expand-on-Drag Dropzone */}
        <header
          className={`docs-compact-header pg-hybrid-card ${isDragging ? 'is-drag-active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <div className="docs-header-title-block">
            <div className="docs-header-title-row">
              <h1>Document Library</h1>
              <span className="pill-subtle mono-num" title="Indexed documents">
                {documents.length} {documents.length === 1 ? 'handout' : 'handouts'}
              </span>
            </div>
            <p className="muted-sm">
              {isDragging
                ? 'Release your PDF or TXT file to index it into your workspace.'
                : 'Drag and drop a PDF/TXT file here, inspect indexed passages, or choose handouts for chat.'}
            </p>
          </div>
          <div className="page-head-actions">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              aria-label="Add PDF or TXT workshop handout"
              className="visually-hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = '';
              }}
            />
            <LiquidWaveButton
              size="sm"
              initialLabel="Add Handout"
              hoverLabel="Upload"
              loadingLabel="Indexing…"
              loading={isUploading}
              disabled={isUploading}
              icon={<FileUp size={15} />}
              onClick={() => fileRef.current?.click()}
            />
            {onOpenPasteModal && (
              <GlassButton
                type="button"
                size="sm"
                onClick={onOpenPasteModal}
                disabled={isUploading}
              >
                <ClipboardPaste size={15} />
                <span>Paste Notes</span>
              </GlassButton>
            )}
          </div>
        </header>

        {isUploading && (
          <div className="progress-banner" role="status" aria-live="polite">
            <div className="global-upload-progress-row" style={{ width: '100%' }}>
              <span>{uploadProgress?.stageLabel || 'Parsing and indexing handout into FAISS & BM25…'}</span>
              {uploadProgress?.progressPct ? (
                <strong className="mono-num">{Math.round(uploadProgress.progressPct)}%</strong>
              ) : null}
            </div>
            {uploadProgress?.progressPct ? (
              <div className="global-upload-progress-track">
                <div
                  className="global-upload-progress-fill"
                  style={{ width: `${Math.max(8, Math.min(100, Number(uploadProgress.progressPct) || 10))}%` }}
                />
              </div>
            ) : (
              <div className="indeterminate-bar" />
            )}
          </div>
        )}

        {actionError && (
          <div className="inline-alert-error" role="alert">
            <span>{actionError}</span>
          </div>
        )}

        <div className="filter-bar">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="search"
              className="text-input"
              placeholder="Search documents by filename..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="select-compact"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by file type"
          >
            <option value="all">All documents</option>
            <option value="pdf">PDF only</option>
            <option value="txt">TXT only</option>
            <option value="pasted">Pasted notes</option>
            <option value="active">Active document</option>
          </select>
          <div className="layout-toggle-group" role="group" aria-label="Library layout">
            <button
              type="button"
              className={`icon-pill-btn ${layoutMode === 'grid' ? 'active' : ''}`}
              onClick={() => setLayoutMode('grid')}
              aria-pressed={layoutMode === 'grid'}
              aria-label="Grid view"
              title="Dimensional Cover Grid"
            >
              <LayoutGrid size={15} />
            </button>
            <button
              type="button"
              className={`icon-pill-btn ${layoutMode === 'list' ? 'active' : ''}`}
              onClick={() => setLayoutMode('list')}
              aria-pressed={layoutMode === 'list'}
              aria-label="List view"
              title="Compact List"
            >
              <List size={15} />
            </button>
          </div>
        </div>

        <div className={`docs-split ${inspectedDoc ? 'has-inspector' : ''}`}>
          <div
            className={`docs-list-col ${
              layoutMode === 'grid' && !inspectedDoc && filtered.length > 1 ? 'docs-grid-layout' : ''
            }`}
          >
            {filtered.length === 0 ? (
              <div className="empty-bento-card">
                <EmptyLibraryIllustration className="empty-art-lg" />
                <h2>No matching handouts</h2>
                <p>Upload a text-based PDF, TXT handout, or paste your notes to populate your workspace library.</p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => fileRef.current?.click()}
                  disabled={isUploading}
                >
                  <FileUp size={14} />
                  <span>Choose PDF or TXT</span>
                </button>
              </div>
            ) : (
              filtered.map((doc, docIdx) => {
                const isActive = activeDoc?.doc_id === doc.doc_id;
                const isInspected = inspectedDoc?.doc_id === doc.doc_id;
                const isSelectedForMulti =
                  selectedDocIds.length > 0 ? selectedDocIds.includes(doc.doc_id) : isActive;
                const dateLabel = formatDateLabel(doc.uploaded_at);
                return (
                  <div
                    key={doc.doc_id}
                    style={{ '--motion-stagger-i': Math.min(docIdx, 6) }}
                    className={`doc-card motion-card-pop ${isActive ? 'doc-active doc-card-ember-active' : ''} ${isInspected ? 'doc-inspected' : ''} ${openMenuDocId === doc.doc_id ? 'doc-card-menu-open' : ''}`}
                  >
                    <div className="doc-card-top">
                      <div className="doc-title-row">
                        <span className={`doc-ext-badge ext-${doc.source_type || 'txt'}`}>
                          {doc.source_type.toUpperCase()}
                        </span>
                        {renamingId === doc.doc_id ? (
                          <div className="rename-row">
                            <input
                              type="text"
                              className="text-input input-compact"
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleRenameSubmit(doc.doc_id);
                                } else if (e.key === 'Escape') {
                                  setRenamingId(null);
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleRenameSubmit(doc.doc_id)}
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setRenamingId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <strong>{doc.filename}</strong>
                        )}
                        <span className="pill-subtle mono-num">v{doc.version || 1}</span>
                        {isActive && (
                          <span className="verified-pill">
                            <CheckCircle2 size={12} />
                            <span>Active</span>
                          </span>
                        )}
                      </div>

                      <div className="doc-meta-row mono-num">
                        <span>{doc.passage_count} passages</span>
                        <span>·</span>
                        <span>{formatBytes(doc.size_bytes)}</span>
                        {dateLabel && (
                          <>
                            <span>·</span>
                            <span>{dateLabel}</span>
                          </>
                        )}
                        {doc.duplicate_of && (
                          <span className="warning-pill">Duplicate content of {doc.duplicate_of} (cached)</span>
                        )}
                      </div>
                    </div>

                    <div className="doc-actions-row">
                      <label className="checkbox-label">
                        <input
                          type="checkbox"
                          checked={isSelectedForMulti}
                          onChange={() => onToggleSelectedDoc(doc.doc_id)}
                        />
                        <span>Include in multi-doc chat</span>
                      </label>

                      <div className="doc-btn-group">
                        {!isActive && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleActivate(doc.doc_id)}
                          >
                            Set Active
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => handlePreview(doc.doc_id)}
                        >
                          <Eye size={14} />
                          <span>Preview</span>
                        </button>
                        <div className="doc-more-menu-wrap">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm doc-more-trigger"
                            aria-haspopup="menu"
                            aria-expanded={openMenuDocId === doc.doc_id}
                            aria-label={`More actions for ${doc.filename}`}
                            onClick={() =>
                              setOpenMenuDocId((cur) => (cur === doc.doc_id ? null : doc.doc_id))
                            }
                          >
                            <MoreHorizontal size={15} />
                          </button>
                          {openMenuDocId === doc.doc_id && (
                            <div className="doc-more-popover retro-glass retro-glass--menu" role="menu">
                              <button
                                type="button"
                                role="menuitem"
                                className="dropdown-item-btn"
                                onClick={() => {
                                  setOpenMenuDocId(null);
                                  setRenamingId(doc.doc_id);
                                  setRenameDraft(doc.filename);
                                }}
                              >
                                <Edit3 size={13} />
                                <span>Rename</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                className="dropdown-item-btn btn-danger-ghost"
                                onClick={() => {
                                  setOpenMenuDocId(null);
                                  setConfirmDeleteDoc(doc);
                                }}
                              >
                                <Trash2 size={13} />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {inspectedDoc && (
            <aside className="doc-preview-col retro-glass retro-glass--card" aria-label="Document inspector and passage preview">
              <span className="retro-glass-bevel" aria-hidden="true" />
              <div className="doc-preview-head">
                <div className="docs-head-with-art">
                  <FloatingDocumentStack compact countLabel={inspectedDoc.source_type?.toUpperCase() || 'PDF'} />
                  <div>
                    <span className="bento-sub-label">Handout inspector</span>
                    <h2>{inspectedDoc.filename}</h2>
                  </div>
                </div>
                {previewDoc && (
                  <button
                    type="button"
                    className="icon-pill-btn"
                    onClick={() => setPreviewDoc(null)}
                    aria-label="Close document preview"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              <div className="doc-inspector-meta-compact mono-num">
                <span>{inspectedDoc.source_type?.toUpperCase()} · v{inspectedDoc.version || 1}</span>
                <span>·</span>
                <span>
                  {inspectedDoc.page_count ? `${inspectedDoc.page_count} pages · ` : ''}
                  {inspectedDoc.passage_count} passages · {formatBytes(inspectedDoc.size_bytes)}
                </span>
              </div>

              {inspectedDoc.content_hash && (
                <details className="inspector-tech-details">
                  <summary>Technical details</summary>
                  <div className="diag-kv-list" style={{ marginTop: 8 }}>
                    <div className="diag-kv-row">
                      <span>Document ID</span>
                      <span><code>{inspectedDoc.doc_id}</code></span>
                    </div>
                    <div className="diag-kv-row">
                      <span>Content hash (SHA-256)</span>
                      <span><code>{inspectedDoc.content_hash.slice(0, 18)}…</code></span>
                    </div>
                  </div>
                </details>
              )}

              <div className="doc-inspector-launchers">
                <LiquidWaveButton
                  type="button"
                  size="sm"
                  initialLabel="Ask in AI Chat"
                  hoverLabel="Open Chat"
                  icon={<MessageSquareText size={14} />}
                  onClick={onOpenChat}
                />
                <GlassButton size="sm" icon={<GraduationCap size={14} />} onClick={() => onNavigate?.('recovery')}>
                  Recovery Roadmap
                </GlassButton>
                <GlassButton size="sm" icon={<BrainCircuit size={14} />} onClick={() => onNavigate?.('quiz')}>
                  Practice Quiz
                </GlassButton>
                <GlassButton size="sm" icon={<Layers size={14} />} onClick={() => onNavigate?.('flashcards')}>
                  Study Flashcards
                </GlassButton>
              </div>

              {inspectedPassages.length > 0 ? (
                <div className="doc-preview-passages">
                  <div className="indexed-passages-heading mono-num">
                    Previewing {visiblePreviewPassages.length}/{inspectedPassages.length} passages
                  </div>
                  {visiblePreviewPassages.map((p) => (
                    <div key={`${inspectedDoc.doc_id}-${p.passage_id}`} className="indexed-passage-item">
                      <div className="indexed-passage-meta">
                        <span className="pid-tag">{p.passage_id}</span>
                        <span>{p.location_label}</span>
                      </div>
                      <p className="indexed-passage-preview">{p.text}</p>
                    </div>
                  ))}
                  {remainingPreviewCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setPreviewLimit((n) => n + PREVIEW_PAGE_SIZE)}
                    >
                      Load {Math.min(PREVIEW_PAGE_SIZE, remainingPreviewCount)} more ({remainingPreviewCount} remaining)
                    </button>
                  )}
                </div>
              ) : (
                <div className="bento-empty-mini">
                  <p>Select <strong>Preview</strong> on this document card to load all indexed passage text.</p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePreview(inspectedDoc.doc_id)}
                  >
                    <Eye size={14} />
                    <span>Load Full Passages</span>
                  </button>
                </div>
              )}
            </aside>
          )}
        </div>

        {confirmDeleteDoc && (
          <div
            className="modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            onClick={(e) => {
              if (e.target === e.currentTarget && !busyDocId) {
                setConfirmDeleteDoc(null);
              }
            }}
          >
            <MotionModal className="modal-card retro-glass retro-glass--dialog">
              <span className="retro-glass-bevel" aria-hidden="true" />
              <div className="modal-header">
                <h2 id="delete-modal-title">Delete Handout?</h2>
                <button
                  type="button"
                  className="icon-pill-btn motion-btn retro-glass-icon-btn"
                  onClick={() => setConfirmDeleteDoc(null)}
                  disabled={Boolean(busyDocId)}
                  aria-label="Close confirmation modal"
                >
                  <X size={16} />
                </button>
              </div>
              <p>
                Are you sure you want to delete <strong>{confirmDeleteDoc.filename}</strong>? This
                removes it from your document library and search index.
              </p>
              <div className="modal-actions">
                <GlassButton
                  onClick={() => setConfirmDeleteDoc(null)}
                  disabled={Boolean(busyDocId)}
                >
                  Cancel
                </GlassButton>
                <button
                  type="button"
                  className="btn btn-danger motion-btn"
                  onClick={handleConfirmDelete}
                  disabled={Boolean(busyDocId)}
                >
                  {busyDocId === confirmDeleteDoc.doc_id ? 'Deleting…' : 'Confirm Delete'}
                </button>
              </div>
            </MotionModal>
          </div>
        )}
      </div>
    </div>
  );
}
