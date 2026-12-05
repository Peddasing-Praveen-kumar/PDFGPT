import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ClipboardPaste,
  FileUp,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import SourceCard from './SourceCard';

function renderAnswerWithClickableCitations({
  text,
  citations,
  messageId,
  messageDocId,
  selectedCitation,
  onSelectCitation,
}) {
  if (!citations || citations.length === 0) {
    return <span>{text}</span>;
  }

  const byNum = new Map(citations.map((c) => [String(c.citation_number), c]));
  const parts = text.split(/(\[\d+\])/g);

  return parts.map((part, idx) => {
    const match = part.match(/^\[(\d+)\]$/);
    if (match && byNum.has(match[1])) {
      const citation = byNum.get(match[1]);
      const isSelected =
        selectedCitation?.messageId === messageId &&
        selectedCitation?.citation?.passage_id === citation.passage_id;

      return (
        <button
          key={`${messageId}-cit-${idx}`}
          type="button"
          className={`inline-citation-btn ${isSelected ? 'selected' : ''}`}
          onClick={() => onSelectCitation(messageId, citation, messageDocId)}
          title={`View ${citation.filename} (${citation.location_label})`}
        >
          [{citation.citation_number}]
        </button>
      );
    }
    return <React.Fragment key={`${messageId}-txt-${idx}`}>{part}</React.Fragment>;
  });
}

export default function ChatPanel({
  activeDoc,
  messages,
  isUploading,
  isAsking,
  uploadError,
  onDismissUploadError,
  onUploadFile,
  onOpenPasteModal,
  onAskQuestion,
  onRetryQuestion,
  selectedCitation,
  onSelectCitation,
  onCloseMobileSource,
}) {
  const [question, setQuestion] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const dropFileInputRef = useRef(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isAsking]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !activeDoc || isAsking || isUploading) return;
    setQuestion('');
    onAskQuestion(trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  return (
    <section
      className={`chat-panel ${isDragging ? 'dragging' : ''}`}
      aria-label="Workshop notes chat"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
    >
      {uploadError && (
        <div className="upload-error-banner" role="alert" data-testid="upload-error-banner">
          <AlertTriangle size={18} className="banner-icon" />
          <div className="banner-content">
            <strong>Upload failed</strong>
            <p>{uploadError}</p>
            {activeDoc && (
              <p className="banner-note">
                Your previous handout (<strong>{activeDoc.filename}</strong>) is still active and ready for questions.
              </p>
            )}
            <div className="banner-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenPasteModal}>
                <ClipboardPaste size={14} />
                <span>Paste Notes Instead</span>
              </button>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onDismissUploadError}
            aria-label="Dismiss upload error"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="messages-scroll">
        {!activeDoc && messages.length === 0 ? (
          <div className="empty-upload-state">
            <div className="empty-upload-card">
              <div className="upload-icon-ring">
                <FileUp size={26} />
              </div>
              <h2>Upload your workshop handout</h2>
              <p>
                Drop a text-based <strong>.pdf</strong> or <strong>.txt</strong> file here, or paste your notes.
                Once indexed, ask questions in your own words and click any citation to verify the source passage.
              </p>

              <input
                ref={dropFileInputRef}
                type="file"
                accept=".pdf,.txt,application/pdf,text/plain"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) onUploadFile(file);
                  e.target.value = '';
                }}
                className="visually-hidden"
                data-testid="dropzone-file-input"
              />

              <div className="empty-upload-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => dropFileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  <FileUp size={16} />
                  <span>Choose PDF or TXT</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={onOpenPasteModal}
                  disabled={isUploading}
                >
                  <ClipboardPaste size={16} />
                  <span>Paste Notes</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="messages-list">
            {activeDoc && messages.length === 0 && (
              <div className="system-divider" data-testid="system-divider">
                <span>
                  Loaded {activeDoc.filename} ({activeDoc.passage_count} passages) — Ready for questions.
                </span>
              </div>
            )}
            {messages.map((msg) => {
              if (msg.kind === 'system') {
                return (
                  <div key={msg.id} className="system-divider" data-testid="system-divider">
                    <span>{msg.content}</span>
                  </div>
                );
              }

              if (msg.kind === 'user') {
                return (
                  <div key={msg.id} className="msg-row msg-row-user">
                    <div className="msg-bubble msg-user">{msg.content}</div>
                  </div>
                );
              }

              if (msg.kind === 'error') {
                return (
                  <div key={msg.id} className="msg-row msg-row-assistant">
                    <div className="api-error-card" role="alert" data-testid="groq-error-card">
                      <div className="api-error-head">
                        <AlertCircle size={17} />
                        <span>Answer Service Error ({msg.errorType || 'unavailable'})</span>
                      </div>
                      <p>{msg.content}</p>
                      {msg.failedQuestion && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => onRetryQuestion(msg.failedQuestion)}
                          disabled={isAsking || !activeDoc}
                        >
                          <RefreshCw size={13} />
                          <span>Retry Question</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              // Assistant answer
              const hasCitations = msg.citations && msg.citations.length > 0;
              const isSelectedMessage = selectedCitation?.messageId === msg.id;

              return (
                <div key={msg.id} className="msg-row msg-row-assistant">
                  <div className="msg-bubble msg-assistant" data-testid="assistant-message">
                    <div className="msg-meta-top">
                      <span className="assistant-badge">
                        <Sparkles size={12} />
                        <span>Notes Assistant</span>
                      </span>
                      <span className="assistant-doc-tag">{msg.filename}</span>
                    </div>

                    <div className="assistant-text">
                      {renderAnswerWithClickableCitations({
                        text: msg.content,
                        citations: msg.citations,
                        messageId: msg.id,
                        messageDocId: msg.docId,
                        selectedCitation,
                        onSelectCitation,
                      })}
                    </div>

                    {!msg.grounded && !hasCitations && (
                      <div className="not-found-tag" data-testid="not-found-tag">
                        Not specified in the uploaded notes
                      </div>
                    )}

                    {hasCitations && (
                      <div className="citation-chips-row">
                        <span className="sources-label">Sources:</span>
                        {msg.citations.map((cit) => {
                          const isSelected =
                            isSelectedMessage &&
                            selectedCitation?.citation?.passage_id === cit.passage_id;
                          return (
                            <button
                              key={`${msg.id}-${cit.passage_id}`}
                              type="button"
                              className={`citation-chip ${isSelected ? 'selected' : ''}`}
                              onClick={() => onSelectCitation(msg.id, cit, msg.docId)}
                              data-testid="citation-chip"
                            >
                              <span className="chip-index">[{cit.citation_number}]</span>
                              <span>{cit.filename}</span>
                              <span className="chip-dot">·</span>
                              <span>{cit.location_label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Mobile-only inline source beneath the answer */}
                  {isSelectedMessage && selectedCitation?.citation && (
                    <div className="mobile-source-inline">
                      <SourceCard
                        citation={selectedCitation.citation}
                        compact
                        onClose={onCloseMobileSource}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {isAsking && (
              <div className="msg-row msg-row-assistant">
                <div className="msg-bubble msg-assistant msg-loading">
                  <Loader2 size={16} className="spin" />
                  <span>Searching your active notes and verifying citations…</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <form className="composer" onSubmit={handleSubmit}>
        <div className="composer-box">
          <textarea
            rows={1}
            className="composer-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              activeDoc
                ? `Ask a question about ${activeDoc.filename}...`
                : 'Upload or paste your workshop notes first to ask a question...'
            }
            disabled={!activeDoc || isUploading || isAsking}
            aria-label="Ask a question about your workshop notes"
            data-testid="question-input"
          />
          <button
            type="submit"
            className="btn btn-primary composer-send"
            disabled={!activeDoc || !question.trim() || isUploading || isAsking}
            data-testid="ask-button"
          >
            <Send size={15} />
            <span>Ask</span>
          </button>
        </div>
      </form>
    </section>
  );
}
