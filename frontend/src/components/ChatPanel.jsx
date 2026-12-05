import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  FileUp,
  History,
  Loader2,
  Mic,
  MicOff,
  PanelRightOpen,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  X,
} from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';

const EVIDENCE_BADGES = {
  supported: { label: 'Verified from Notes', cls: 'ev-supported' },
  conflicting: { label: 'Conflicting Sources', cls: 'ev-conflicting' },
  supplementary: { label: 'Includes Supplementary Note', cls: 'ev-supplementary' },
  insufficient: { label: 'Insufficient Evidence', cls: 'ev-insufficient' },
};

export default function ChatPanel({
  activeDoc,
  documents = [],
  selectedDocIds = [],
  onToggleSelectedDoc,
  messages,
  isUploading,
  isAsking,
  streamingDraft = '',
  useStreaming = false,
  onToggleStreaming,
  retrievalMode = 'hybrid_rerank',
  onChangeRetrievalMode,
  language = 'en',
  onChangeLanguage,
  conversations = [],
  onLoadConversation,
  onNewConversation,
  onFeedback,
  uploadError,
  onDismissUploadError,
  onUploadFile,
  onOpenPasteModal,
  onAskQuestion,
  onStopGeneration,
  onRetryQuestion,
  selectedCitation,
  onSelectCitation,
  onCloseMobileSource,
  sourceCollapsed,
  onExpandSource,
}) {
  const [question, setQuestion] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState(null);

  const dropFileInputRef = useRef(null);
  const messagesScrollRef = useRef(null);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const copyTimerRef = useRef(null);
  const nearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);

  const handleScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  };

  useEffect(() => {
    const addedUser = messages.length > prevMsgCountRef.current && messages[messages.length - 1]?.kind === 'user';
    prevMsgCountRef.current = messages.length;
    if (addedUser || nearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, isAsking, streamingDraft]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore speech cleanup errors
        }
      }
    };
  }, []);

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

  const handleCopyAnswer = (msgId, text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => {
          setCopiedId(msgId);
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
          copyTimerRef.current = setTimeout(() => setCopiedId(null), 1500);
        })
        .catch(() => {});
    }
  };

  const handleSpeak = (text) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setVoiceError('Text-to-speech is not supported in this browser.');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, ''));
      utter.lang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-US';
      window.speechSynthesis.speak(utter);
    } catch {
      setVoiceError('Could not play audio in this browser.');
    }
  };

  const handleToggleMic = () => {
    setVoiceError(null);
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SpeechRec =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setVoiceError('Speech recognition is unavailable in this browser; please type your question.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-US';
      rec.interimResults = false;
      rec.onresult = (evt) => {
        const transcript = evt.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setQuestion((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setVoiceError('Microphone access was denied or unavailable.');
        setListening(false);
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setVoiceError('Could not start voice input.');
      setListening(false);
    }
  };

  const visibleMessages = searchQuery.trim()
    ? messages.filter(
        (m) =>
          m.kind === 'system' ||
          (m.content || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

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
      {/* Compact Workspace Toolbar */}
      <div className="chat-toolbar">
        <div className="chat-toolbar-left">
          <button
            type="button"
            className={`btn btn-ghost btn-sm ${historyOpen ? 'active-pill' : ''}`}
            onClick={() => setHistoryOpen((o) => !o)}
            aria-expanded={historyOpen}
            title="Recent conversations"
          >
            <History size={14} />
            <span>History ({conversations.length})</span>
          </button>

          <button
            type="button"
            className={`btn btn-ghost btn-sm ${searchOpen ? 'active-pill' : ''}`}
            onClick={() => setSearchOpen((o) => !o)}
            aria-expanded={searchOpen}
            title="Search conversation"
          >
            <Search size={14} />
            <span className="hide-xs">Search</span>
          </button>

          {onNewConversation && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onNewConversation}
              title="Start new conversation thread"
            >
              <span>New Chat</span>
            </button>
          )}
        </div>

        <div className="chat-toolbar-right">
          {onChangeRetrievalMode && (
            <select
              aria-label="Retrieval mode"
              className="select-compact"
              value={retrievalMode}
              onChange={(e) => onChangeRetrievalMode(e.target.value)}
            >
              <option value="hybrid_rerank">Hybrid + Rerank</option>
              <option value="hybrid">Hybrid (FAISS+BM25)</option>
              <option value="faiss">FAISS Baseline</option>
            </select>
          )}

          {onChangeLanguage && (
            <select
              aria-label="Answer language"
              className="select-compact"
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
            >
              <option value="en">English</option>
              <option value="te">Telugu</option>
              <option value="hi">Hindi</option>
            </select>
          )}

          {onToggleStreaming && (
            <button
              type="button"
              className={`chip-toggle ${useStreaming ? 'active' : ''}`}
              onClick={onToggleStreaming}
              title="Toggle SSE response streaming"
            >
              Stream
            </button>
          )}

          {sourceCollapsed && onExpandSource && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onExpandSource}
              title="Show Source Panel"
            >
              <PanelRightOpen size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Multi-doc comparison filter pills when > 1 document exists */}
      {documents.length > 1 && onToggleSelectedDoc && (
        <div className="multi-doc-bar">
          <span className="multi-doc-label">Search scope:</span>
          {documents.map((doc) => {
            const checked =
              selectedDocIds.length > 0
                ? selectedDocIds.includes(doc.doc_id)
                : activeDoc?.doc_id === doc.doc_id;
            return (
              <button
                key={doc.doc_id}
                type="button"
                className={`doc-scope-pill ${checked ? 'selected' : ''}`}
                aria-pressed={checked}
                onClick={() => onToggleSelectedDoc(doc.doc_id)}
                title="Toggle document in search scope (select multiple to compare)"
              >
                {doc.filename} (v{doc.version || 1})
              </button>
            );
          })}
        </div>
      )}

      {searchOpen && (
        <div className="chat-search-bar">
          <Search size={14} />
          <input
            type="search"
            className="text-input input-compact"
            placeholder="Filter messages in this conversation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button type="button" className="icon-btn" onClick={() => setSearchQuery('')}>
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {historyOpen && (
        <div className="history-drawer">
          <div className="history-drawer-head">
            <strong>Recent Conversations</strong>
            <button type="button" className="icon-btn" onClick={() => setHistoryOpen(false)}>
              <X size={14} />
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="muted-sm">No saved conversations yet.</p>
          ) : (
            <div className="history-list">
              {conversations.map((c) => (
                <button
                  key={c.conv_id}
                  type="button"
                  className="history-item"
                  onClick={() => {
                    onLoadConversation?.(c.conv_id);
                    setHistoryOpen(false);
                  }}
                >
                  <span className="history-title">{c.title}</span>
                  <span className="history-meta">{c.message_count} msgs</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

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

      <div className="messages-scroll" ref={messagesScrollRef} onScroll={handleScroll}>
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
                aria-label="Choose a text-based PDF or TXT workshop handout"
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
            {visibleMessages.map((msg) => {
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

              const hasCitations = msg.citations && msg.citations.length > 0;
              const isSelectedMessage = selectedCitation?.messageId === msg.id;
              const evBadge =
                EVIDENCE_BADGES[msg.evidenceStatus] ||
                (msg.grounded ? EVIDENCE_BADGES.supported : EVIDENCE_BADGES.insufficient);

              return (
                <div key={msg.id} className="msg-row msg-row-assistant">
                  <div className="msg-bubble msg-assistant" data-testid="assistant-message">
                    <div className="msg-meta-top">
                      <div className="msg-meta-left">
                        <span className="assistant-badge">
                          <Sparkles size={12} />
                          <span>Workshop AI</span>
                        </span>
                        <span className={`evidence-badge ${evBadge.cls}`}>{evBadge.label}</span>
                        {msg.injectionFlagged && (
                          <span className="injection-badge" title="Untrusted instruction text ignored">
                            <ShieldAlert size={12} />
                            <span>Injection Guarded</span>
                          </span>
                        )}
                      </div>
                      <span className="assistant-doc-tag">{msg.filename}</span>
                    </div>

                    <div className="assistant-text" lang={language}>
                      <MarkdownRenderer
                        text={msg.content}
                        citations={msg.citations}
                        messageId={msg.id}
                        messageDocId={msg.docId}
                        selectedCitation={selectedCitation}
                        onSelectCitation={onSelectCitation}
                      />
                    </div>

                    {!msg.grounded && !hasCitations && (
                      <div className="not-found-tag" data-testid="not-found-tag">
                        Not specified in the uploaded notes
                      </div>
                    )}

                    {hasCitations && (
                      <div className="citation-chips-row">
                        <span className="sources-label">Sources:</span>
                        {msg.citations.map((cit, cIdx) => {
                          const isSelected =
                            isSelectedMessage &&
                            selectedCitation?.citation?.passage_id === cit.passage_id &&
                            (selectedCitation?.citation?.doc_id || '') === (cit.doc_id || '') &&
                            selectedCitation?.citation?.citation_number === cit.citation_number;
                          return (
                            <button
                              key={`${msg.id}-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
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

                    <div className="msg-actions-row">
                      <button
                        type="button"
                        className="icon-btn-sm"
                        onClick={() => handleCopyAnswer(msg.id, msg.content)}
                        title="Copy response"
                      >
                        {copiedId === msg.id ? <Check size={13} /> : <Copy size={13} />}
                        <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        className="icon-btn-sm"
                        onClick={() => handleSpeak(msg.content)}
                        title="Read answer aloud"
                      >
                        <Volume2 size={13} />
                        <span>Listen</span>
                      </button>

                      {msg.serverMessageId && onFeedback && (
                        <>
                          <button
                            type="button"
                            className={`icon-btn-sm ${msg.feedback === 'up' ? 'fb-active' : ''}`}
                            onClick={() => onFeedback(msg.id, msg.serverMessageId, 'up')}
                            aria-label="Helpful response"
                          >
                            <ThumbsUp size={13} />
                          </button>
                          <button
                            type="button"
                            className={`icon-btn-sm ${msg.feedback === 'down' ? 'fb-active' : ''}`}
                            onClick={() => onFeedback(msg.id, msg.serverMessageId, 'down')}
                            aria-label="Needs improvement"
                          >
                            <ThumbsDown size={13} />
                          </button>
                        </>
                      )}

                      {msg.latencyMs && (
                        <span className="latency-pill">{Math.round(msg.latencyMs)} ms</span>
                      )}
                    </div>

                    {msg.suggestedFollowups && msg.suggestedFollowups.length > 0 && (
                      <div className="followups-row">
                        {msg.suggestedFollowups.map((fq, idx) => (
                          <button
                            key={idx}
                            type="button"
                            className="followup-pill"
                            onClick={() => onAskQuestion(fq)}
                            disabled={isAsking}
                          >
                            {fq}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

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
                <div className="msg-bubble msg-assistant msg-loading-card">
                  <div className="msg-loading">
                    <Loader2 size={16} className="spin" />
                    <span>
                      {streamingDraft
                        ? 'Streaming answer (citations will be verified after completion)…'
                        : 'Searching notes via Hybrid RAG and verifying citations…'}
                    </span>
                  </div>
                  {streamingDraft && <pre className="stream-preview">{streamingDraft}</pre>}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      <form className="composer" onSubmit={handleSubmit}>
        {voiceError && <div className="voice-warning">{voiceError}</div>}
        <div className="composer-box">
          <button
            type="button"
            className={`icon-btn ${listening ? 'mic-active' : ''}`}
            onClick={handleToggleMic}
            disabled={!activeDoc || isUploading || isAsking}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            title="Optional voice input"
          >
            {listening ? <MicOff size={16} /> : <Mic size={16} />}
          </button>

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

          {isAsking && onStopGeneration ? (
            <button
              type="button"
              className="btn btn-secondary composer-send"
              onClick={onStopGeneration}
            >
              <Square size={14} />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              className="btn btn-primary composer-send"
              disabled={!activeDoc || !question.trim() || isUploading || isAsking}
              data-testid="ask-button"
            >
              <Send size={15} />
              <span>Ask</span>
            </button>
          )}
        </div>
        <div className="privacy-footnote">
          Retrieved passages from your selected handouts are sent to Groq ({activeDoc ? 'active notes only' : 'when uploaded'}) solely to answer your request.
        </div>
      </form>
    </section>
  );
}
