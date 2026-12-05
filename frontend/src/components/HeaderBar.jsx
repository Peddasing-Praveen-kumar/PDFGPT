import React, { useRef, useState } from 'react';
import { BookOpen, CheckCircle2, ClipboardPaste, Cpu, Loader2, Upload, AlertTriangle } from 'lucide-react';

export default function HeaderBar({
  activeDoc,
  isUploading,
  modelId,
  defaultModelId,
  onModelChange,
  groqKeyConfigured,
  onUploadFile,
  onOpenPasteModal,
}) {
  const fileInputRef = useRef(null);
  const [modelEditorOpen, setModelEditorOpen] = useState(false);
  const [draftModel, setDraftModel] = useState(modelId);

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
        <div className="brand-icon" aria-hidden="true">
          <BookOpen size={20} />
        </div>
        <div>
          <h1 className="brand-title">Chat with Your Workshop Notes</h1>
          <p className="brand-subtitle">Upload a handout, ask in your own words, verify every answer by source.</p>
        </div>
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
          <div className="key-warning-pill" title="Set GROQ_API_KEY in backend .env to enable live answer generation">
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

          <div className="model-wrapper">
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
