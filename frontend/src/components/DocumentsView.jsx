import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  Eye,
  FileText,
  FileUp,
  GraduationCap,
  MessageSquareText,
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
  onDocumentsChanged,
  onOpenChat,
  onNavigate,
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [isDragging, setIsDragging] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [renamingId, setRenamingId] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState(null);
  const [busyDocId, setBusyDocId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const fileRef = useRef(null);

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
    const matchesType = typeFilter === 'all' || d.source_type === typeFilter;
    return matchesSearch && matchesType;
  });

  const handleActivate = async (docId) => {
    if (busyDocId) return;
    setBusyDocId(docId);
    setActionError(null);
    try {
      const updated = await activateDocument(docId);
      await onDocumentsChanged(updated);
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
      await onDocumentsChanged(updated?.is_active ? updated : null);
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

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header surface-white-soft">
          <div>
            <span className="page-kicker">Documents &amp; Library</span>
            <h2>Document Library</h2>
            <p className="muted-sm">
              Manage uploaded PDF, TXT, and pasted notes, inspect cached duplicates, and select multiple versions for comparison.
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
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileRef.current?.click()}
              disabled={isUploading}
            >
              <FileUp size={15} />
              <span>{isUploading ? 'Indexing…' : 'Add Handout'}</span>
            </button>
            {onOpenPasteModal && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onOpenPasteModal}
                disabled={isUploading}
              >
                <ClipboardPaste size={15} />
                <span>Paste Notes</span>
              </button>
            )}
          </div>
        </div>

        {/* Clean Dropzone Strip */}
        <div
          className={`docs-drop-bento ${isDragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          <EmptyLibraryIllustration className="docs-drop-art" />
          <div className="docs-drop-copy">
            <strong>Drop a workshop handout here to index or replace</strong>
            <span>Supports text-based .pdf and .txt files with automatic SHA-256 deduplication and passage mapping.</span>
          </div>
          <div className="docs-workflow-pills">
            <button type="button" className="studio-quick-pill accent-periwinkle" onClick={onOpenChat}>
              <MessageSquareText size={13} />
              <span>AI Chat</span>
              <ArrowRight size={12} />
            </button>
            <button
              type="button"
              className="studio-quick-pill accent-yellow"
              onClick={() => onNavigate?.('recovery')}
            >
              <GraduationCap size={13} />
              <span>Recovery</span>
            </button>
            <button
              type="button"
              className="studio-quick-pill accent-orange"
              onClick={() => onNavigate?.('quiz')}
            >
              <BrainCircuit size={13} />
              <span>Quiz Lab</span>
            </button>
          </div>
        </div>

        {isUploading && (
          <div className="progress-banner">
            <span>Parsing and indexing handout into FAISS &amp; BM25…</span>
            <div className="indeterminate-bar" />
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
            <option value="all">All types</option>
            <option value="pdf">PDF only</option>
            <option value="txt">TXT only</option>
            <option value="pasted">Pasted only</option>
          </select>
        </div>

        <div className="docs-split">
          <div className="docs-list-col">
            {filtered.length === 0 ? (
              <div className="empty-bento-card">
                <EmptyLibraryIllustration className="empty-art-lg" />
                <h3>No matching handouts</h3>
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
              filtered.map((doc) => {
                const isActive = activeDoc?.doc_id === doc.doc_id;
                const isSelectedForMulti =
                  selectedDocIds.length > 0 ? selectedDocIds.includes(doc.doc_id) : isActive;
                const dateLabel = formatDateLabel(doc.uploaded_at);
                return (
                  <div key={doc.doc_id} className={`doc-card ${isActive ? 'doc-active' : ''}`}>
                    <div className="doc-card-top">
                      <div className="doc-title-row">
                        <FileText size={17} />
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
                        <span className="pill-subtle">v{doc.version || 1}</span>
                        <span className="pill-subtle">{doc.source_type.toUpperCase()}</span>
                        {isActive && (
                          <span className="verified-pill">
                            <CheckCircle2 size={12} />
                            <span>Active</span>
                          </span>
                        )}
                      </div>

                      <div className="doc-meta-row">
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
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setRenamingId(doc.doc_id);
                            setRenameDraft(doc.filename);
                          }}
                        >
                          <Edit3 size={14} />
                          <span>Rename</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm btn-danger-ghost"
                          onClick={() => setConfirmDeleteDoc(doc)}
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {previewDoc && (
            <div className="doc-preview-col">
              <div className="doc-preview-head">
                <h3>Preview: {previewDoc.filename}</h3>
                <button
                  type="button"
                  className="icon-pill-btn"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close document preview"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="doc-preview-passages">
                {(previewDoc.passages || []).map((p) => (
                  <div key={`${previewDoc.doc_id}-${p.passage_id}`} className="indexed-passage-item">
                    <div className="indexed-passage-meta">
                      <span className="pid-tag">{p.passage_id}</span>
                      <span>{p.location_label}</span>
                    </div>
                    <p className="indexed-passage-preview">{p.text}</p>
                  </div>
                ))}
              </div>
              <button type="button" className="btn btn-primary btn-sm" onClick={onOpenChat}>
                Ask Questions in Chat
              </button>
            </div>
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
            <div className="modal-card">
              <div className="modal-header">
                <h3 id="delete-modal-title">Delete Handout?</h3>
                <button
                  type="button"
                  className="icon-pill-btn"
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
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setConfirmDeleteDoc(null)}
                  disabled={Boolean(busyDocId)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={handleConfirmDelete}
                  disabled={Boolean(busyDocId)}
                >
                  {busyDocId === confirmDeleteDoc.doc_id ? 'Deleting…' : 'Confirm Delete'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
