import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardPaste,
  Cpu,
  Loader2,
  Menu,
  Moon,
  Sparkles,
  Sun,
  Upload,
} from 'lucide-react';

export default function HeaderBar({
  activeDoc,
  isUploading,
  modelId,
  defaultModelId,
  onModelChange,
  groqKeyConfigured,
  onUploadFile,
  onOpenPasteModal,
  theme,
  onToggleTheme,
  onToggleMobileMenu,
  onOpenLanding,
  activeView,
}) {
  const fileInputRef = useRef(null);
  const modelWrapperRef = useRef(null);
  const [modelEditorOpen, setModelEditorOpen] = useState(false);
  const [draftModel, setDraftModel] = useState(modelId);

  useEffect(() => {
    setDraftModel(modelId);
  }, [modelId]);

  useEffect(() => {
    if (!modelEditorOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setModelEditorOpen(false);
      }
    };
    const handleOutsideClick = (e) => {
      if (modelWrapperRef.current && !modelWrapperRef.current.contains(e.target)) {
        setModelEditorOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [modelEditorOpen]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    event.target.value = '';
  };

  const handleSaveModel = (e) => {
    e.preventDefault();
    const trimmed = draftModel.trim();
    onModelChange(trimmed || defaultModelId);
    setModelEditorOpen(false);
  };

  const docStats = activeDoc
    ? activeDoc.source_type === 'pdf'
      ? `${activeDoc.page_count || 1} page${activeDoc.page_count === 1 ? '' : 's'} · ${activeDoc.passage_count} passage${activeDoc.passage_count === 1 ? '' : 's'}`
      : `${activeDoc.paragraph_count || activeDoc.passage_count} paragraph${(activeDoc.paragraph_count || activeDoc.passage_count) === 1 ? '' : 's'} · ${activeDoc.passage_count} passage${activeDoc.passage_count === 1 ? '' : 's'}`
    : null;

  return (
    <header className="top-bar">
      <div className="brand-block">
        <button
          type="button"
          className="icon-btn mobile-only-btn"
          onClick={onToggleMobileMenu}
          aria-label="Open navigation menu"
        >
          <Menu size={20} />
        </button>

        <button
          type="button"
          className="brand-button"
          onClick={onOpenLanding}
          title="View Workshop AI platform overview"
        >
          <div className="brand-icon" aria-hidden="true">
            <Brain size={20} />
          </div>
          <div className="brand-copy">
            <h1 className="brand-title">Workshop AI</h1>
            <p className="brand-subtitle">Miss a workshop, not the knowledge.</p>
          </div>
        </button>
      </div>

      <div className="header-controls">
        <div
          className={`status-pill ${activeDoc ? 'status-ready' : 'status-empty'} ${isUploading ? 'status-loading' : ''}`}
          data-testid="document-status-pill"
        >
          {isUploading ? (
            <>
              <Loader2 size={15} className="spin" />
              <span>Processing handout…</span>
            </>
          ) : activeDoc ? (
            <>
              <CheckCircle2 size={15} />
              <span className="status-filename" title={activeDoc.filename}>
                {activeDoc.filename}
              </span>
              <span className="status-sep">·</span>
              <span className="status-ready-label">Ready for questions</span>
              {docStats && <span className="status-meta">({docStats})</span>}
            </>
          ) : (
            <span>No handout loaded</span>
          )}
        </div>

        {groqKeyConfigured === false && (
          <div
            className="key-warning-pill"
            title="Set GROQ_API_KEY in backend .env to enable live answer generation"
          >
            <AlertTriangle size={14} />
            <span>Groq key missing on backend</span>
          </div>
        )}

        <div className="action-buttons">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={handleFileChange}
            className="visually-hidden"
            aria-label="Upload PDF or TXT workshop notes"
            data-testid="header-file-input"
          />

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
          >
            <Upload size={15} />
            <span>{activeDoc ? 'Replace Handout' : 'Upload Handout'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={onOpenPasteModal}
            disabled={isUploading}
          >
            <ClipboardPaste size={15} />
            <span>Paste Notes</span>
          </button>

          <button
            type="button"
            className={`btn btn-ghost ${activeView === 'landing' ? 'active-pill' : ''}`}
            onClick={onOpenLanding}
            title="How Workshop AI works"
          >
            <Sparkles size={14} />
            <span className="hide-xs">Tour</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon-only"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <div className="model-wrapper" ref={modelWrapperRef}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setDraftModel(modelId);
                setModelEditorOpen((open) => !open);
              }}
              title="Configure Groq model ID"
            >
              <Cpu size={14} />
              <span className="model-label">{modelId}</span>
            </button>

            {modelEditorOpen && (
              <form className="model-popover" onSubmit={handleSaveModel}>
                <label htmlFor="model-id-input" className="popover-label">
                  Groq Model ID
                </label>
                <input
                  id="model-id-input"
                  type="text"
                  value={draftModel}
                  onChange={(e) => setDraftModel(e.target.value)}
                  placeholder={defaultModelId}
                  className="text-input"
                />
                <div className="popover-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setDraftModel(defaultModelId);
                      onModelChange(defaultModelId);
                      setModelEditorOpen(false);
                    }}
                  >
                    Reset default
                  </button>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Apply
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
