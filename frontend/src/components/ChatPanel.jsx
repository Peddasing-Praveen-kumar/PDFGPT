import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  useSpeechRecognition,
  useSpeechSynthesis,
  useWhisperRecorder,
} from '../utils/speechController';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  AudioLines,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Download,
  Edit3,
  FileText,
  FileUp,
  FolderOpen,
  History,
  Loader2,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightOpen,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';
import AIOrb from './bento/AIOrb';
import { MotionIcon } from './motion/MotionEngine';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { GlassButton } from './retro/LiquidGlass';
import { PaperGlassChatComposer } from './ui/PaperGlass';
const VisualExplanationRenderer = lazy(() => import('./visuals/VisualExplanationRenderer'));
import { fetchDocumentSuggestions, generateVisualExplanation } from '../api';

function deriveGroundedStarterQuestions(activeDoc) {
  if (!activeDoc) return [];
  const docName = activeDoc.filename || 'these notes';
  const passages = Array.isArray(activeDoc.passages) ? activeDoc.passages : [];
  const out = [`Summarize the key topics covered in ${docName}`];
  const seen = new Set([out[0].toLowerCase()]);

  const pushUnique = (q) => {
    const clean = String(q || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length > 96 || out.length >= 3) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
    }
  };

  for (const p of passages) {
    if (out.length >= 3) break;
    const sec = (p.section_title || '').trim();
    if (sec && sec.length >= 5 && !/gmail|register|roll/i.test(sec)) {
      pushUnique(`What is covered in ${sec.replace(/^#+\s*/, '')}?`);
    }
  }

  const sampleText = passages
    .slice(0, 35)
    .map((p) => p.text || '')
    .join('\n')
    .toLowerCase();
  if (/dropna|linearregression|plt\.scatter|import pandas/i.test(sampleText)) {
    pushUnique('What preprocessing or Python code steps are shown in the notes?');
  }
  if (/ospf|vlan|subnet|cidr|wireshark|router/i.test(sampleText)) {
    pushUnique('What networking protocols or commands are configured in this manual?');
  }
  if (/submit\s|results\.csv|summary\.pdf|deliverable/i.test(sampleText)) {
    pushUnique('What files or outputs are required to be submitted?');
  }
  for (const p of passages) {
    if (out.length >= 3) break;
    const rawLines = String(p.text || '').split('\n');
    for (const ln of rawLines) {
      if (out.length >= 3) break;
      const cleanLine = ln.replace(/^[-*•\d.)]+\s*/, '').trim();
      if (cleanLine.length < 14 || /gmail|register|roll/i.test(cleanLine)) continue;
      if (cleanLine.includes(':')) {
        const term = cleanLine.split(':', 1)[0].trim();
        if (term.length >= 4 && term.length <= 42) {
          pushUnique(`Explain ${term} and how it applies in ${docName}.`);
          continue;
        }
      }
      const firstSentence = cleanLine.split('.')[0].trim();
      if (firstSentence.split(/\s+/).length >= 3 && firstSentence.length <= 64) {
        pushUnique(`What do the notes state about ${firstSentence}?`);
      }
    }
  }
  if (out.length < 3 && passages[0]?.location_label) {
    pushUnique(`Give an applied example from ${passages[0].location_label}.`);
  }
  return out.slice(0, 3);
}

const EVIDENCE_BADGES = {
  supported: { label: 'Verified from Notes', cls: 'ev-supported' },
  conflicting: { label: 'Conflicting Sources', cls: 'ev-conflicting' },
  supplementary: { label: 'Includes Supplementary Note', cls: 'ev-supplementary' },
  insufficient: { label: 'Insufficient Evidence', cls: 'ev-insufficient' },
};

function formatStreamingPreview(rawDraft) {
  const text = String(rawDraft || '');
  const trimmed = text.trimStart();
  if (!trimmed.startsWith('{')) return text;

  const keyIdx = trimmed.indexOf('"answer"');
  if (keyIdx === -1) return 'Drafting verified answer…';
  const colonIdx = trimmed.indexOf(':', keyIdx + 8);
  const startQuote = colonIdx === -1 ? -1 : trimmed.indexOf('"', colonIdx + 1);
  if (startQuote === -1) return 'Drafting verified answer…';

  let out = '';
  let escaped = false;
  for (let i = startQuote + 1; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (escaped) {
      if (ch === 'n') out += '\n';
      else if (ch === 't') out += '\t';
      else out += ch;
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (ch === '"') {
      break;
    } else {
      out += ch;
    }
  }
  return out || 'Drafting verified answer…';
}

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
  responseLength = 'balanced',
  onChangeResponseLength,
  answerMode = 'default',
  onChangeAnswerMode,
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
  const [sourcesRailOpen, setSourcesRailOpen] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [chatOptionsOpen, setChatOptionsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [showJumpLatest, setShowJumpLatest] = useState(false);
  const [docSuggestions, setDocSuggestions] = useState([]);
  const [inlineVisuals, setInlineVisuals] = useState({});
  const [inlineVisualError, setInlineVisualError] = useState(null);
  const [visualLoadingId, setVisualLoadingId] = useState(null);

  const handleVisualizeResponse = async (msg) => {
    if (!msg?.content) return;
    setVisualLoadingId(msg.id);
    setInlineVisualError(null);
    try {
      const idx = messages.findIndex((m) => m.id === msg.id);
      const prevUser = idx > 0 ? [...messages.slice(0, idx)].reverse().find((m) => m.kind === 'user') : null;
      const spec = await generateVisualExplanation({
        question: prevUser?.content || msg.content.slice(0, 120),
        answer_text: msg.content,
        doc_ids: msg.docId ? [msg.docId] : activeDoc?.doc_id ? [activeDoc.doc_id] : [],
        language,
      });
      setInlineVisuals((prev) => ({ ...prev, [msg.id]: spec }));
    } catch (err) {
      setInlineVisualError({
        msgId: msg.id,
        message: err?.message || 'Could not generate diagram right now.',
      });
    } finally {
      setVisualLoadingId(null);
    }
  };

  const handleExportChatMarkdown = () => {
    if (!messages.length || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
    const lines = [`# PDFGPT Chat Export (${activeDoc?.filename || 'Workspace'})\n`];
    messages.forEach((m) => {
      if (m.kind === 'user') lines.push(`## Student\n${m.content}\n`);
      if (m.kind === 'assistant') lines.push(`## PDFGPT\n${m.content}\n`);
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `workshop-chat-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    let active = true;
    const docId = activeDoc?.doc_id;
    if (!docId) {
      setDocSuggestions([]);
      return undefined;
    }
    const localStarters = deriveGroundedStarterQuestions(activeDoc);
    setDocSuggestions(localStarters);
    if (typeof fetch === 'function') {
      Promise.resolve(fetchDocumentSuggestions(docId))
        .then((res) => {
          if (active && Array.isArray(res?.suggestions) && res.suggestions.length > 0) {
            setDocSuggestions(res.suggestions);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [activeDoc?.doc_id]);

  const dropFileInputRef = useRef(null);
  const composerFileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const composingRef = useRef(false);
  const messagesScrollRef = useRef(null);
  const messagesEndRef = useRef(null);
  const copyTimerRef = useRef(null);
  const nearBottomRef = useRef(true);
  const prevMsgCountRef = useRef(0);
  const chatOptionsWrapRef = useRef(null);

  useEffect(() => {
    if (!chatOptionsOpen && !historyOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setChatOptionsOpen(false);
        setHistoryOpen(false);
      }
    };
    const onPointerDown = (e) => {
      if (
        chatOptionsOpen &&
        chatOptionsWrapRef.current &&
        !chatOptionsWrapRef.current.contains(e.target)
      ) {
        setChatOptionsOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [chatOptionsOpen, historyOpen]);

  const tts = useSpeechSynthesis({ language });
  const mic = useSpeechRecognition({
    language,
    onBeforeStart: () => tts.stop(),
    onFinalTranscript: (transcript) => {
      if (!transcript) return;
      if (autoSendVoice && activeDoc && !isAsking && !isUploading) {
        const combined = question.trim() ? `${question.trim()} ${transcript}` : transcript;
        setQuestion('');
        if (textareaRef.current) textareaRef.current.style.height = '';
        nearBottomRef.current = true;
        setShowJumpLatest(false);
        Promise.resolve(onAskQuestion(combined)).then((ok) => {
          if (ok === false) {
            setQuestion((prev) => (prev ? prev : combined));
          }
        });
      } else {
        setQuestion((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
      }
    },
  });
  const whisper = useWhisperRecorder({
    language,
    onBeforeStart: () => {
      tts.stop();
      mic.stop();
    },
    onTranscriptReady: (transcript) => {
      if (!transcript) return;
      setQuestion((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
    },
  });

  const handleScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distFromBottom < 96;
    nearBottomRef.current = near;
    const isScrollable = el.scrollHeight - el.clientHeight > 60;
    setShowJumpLatest(!near && isScrollable);
  };

  const scrollToLatest = (behavior = 'smooth') => {
    const el = messagesScrollRef.current;
    nearBottomRef.current = true;
    setShowJumpLatest(false);
    if (messagesEndRef.current?.scrollIntoView) {
      messagesEndRef.current.scrollIntoView({ behavior, block: 'end' });
    } else if (el) {
      el.scrollTop = el.scrollHeight;
    }
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!question) {
      el.style.height = '';
      return;
    }
    el.style.height = 'auto';
    if (el.scrollHeight > 0) {
      el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
    }
  }, [question]);

  useEffect(() => {
    const prevCount = prevMsgCountRef.current;
    prevMsgCountRef.current = messages.length;
    if (messages.length === 0) {
      nearBottomRef.current = true;
      setShowJumpLatest(false);
      return;
    }
    const addedUser = messages.length > prevCount && messages[messages.length - 1]?.kind === 'user';
    if (addedUser || nearBottomRef.current) {
      scrollToLatest(isAsking && streamingDraft ? 'auto' : 'smooth');
    } else {
      const el = messagesScrollRef.current;
      if (el && el.scrollHeight - el.clientHeight > 60) {
        setShowJumpLatest(true);
      }
    }
  }, [messages.length, isAsking, streamingDraft]);

  useEffect(() => {
    tts.stop();
  }, [activeDoc?.doc_id, language]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      tts.stop();
      mic.stop();
      whisper.cancel();
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (!trimmed || !activeDoc || isAsking || isUploading) return;
    setQuestion('');
    if (textareaRef.current) textareaRef.current.style.height = '';
    nearBottomRef.current = true;
    setShowJumpLatest(false);
    const ok = await onAskQuestion(trimmed);
    if (ok === false) {
      setQuestion((prev) => (prev ? prev : trimmed));
    }
  };

  const handleKeyDown = (e) => {
    if (e.nativeEvent?.isComposing || composingRef.current || e.keyCode === 229) {
      return;
    }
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

  const orbState = !activeDoc
    ? 'disabled'
    : whisper.recording
      ? 'recording'
      : whisper.transcribing
        ? 'transcribing'
        : mic.listening
          ? 'listening'
          : tts.isSpeaking
            ? 'speaking'
            : isAsking && Boolean(streamingDraft)
              ? 'generating'
              : isAsking || mic.status === 'processing'
                ? 'retrieving'
                : mic.error || whisper.error || tts.voiceWarning
                  ? 'error'
                  : 'idle';

  const orbCaption = whisper.recording
    ? `Recording audio clip (${whisper.elapsedSeconds}s)…`
    : whisper.transcribing
      ? 'Transcribing audio via Groq Whisper…'
      : mic.listening
        ? mic.interimTranscript
          ? `Listening: “${mic.interimTranscript}”`
          : 'Listening to your question…'
        : tts.isSpeaking
          ? 'Reading verified answer aloud…'
          : isAsking && streamingDraft
            ? 'Generating cited answer…'
            : isAsking
              ? 'Retrieving notes via Hybrid RAG…'
              : activeDoc
                ? `What are we learning today from ${activeDoc.filename}?`
                : 'Upload or paste your workshop notes first';

  const voiceNotice = mic.error || whisper.error || tts.voiceWarning;

  const visibleMessages = searchQuery.trim()
    ? messages.filter(
        (m) =>
          m.kind === 'system' ||
          (m.content || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : messages;

  const starterQuestions = activeDoc
    ? (docSuggestions.length > 0 ? docSuggestions : deriveGroundedStarterQuestions(activeDoc))
    : [];

  return (
    <div className={`chat-knowledge-layout ${sourcesRailOpen ? 'with-sources-rail' : 'rail-collapsed'}`}>
      {/* Region 1 (Left Desktop Rail): Translucent Optical Glass Documents & Threads */}
      {sourcesRailOpen && (
        <aside className="chat-sources-rail retro-glass-rail-surface" aria-label="Handout sources and threads">
          <div className="rail-head">
            <div className="rail-title">
              <FolderOpen size={16} />
              <span>Notes &amp; Scope</span>
            </div>
            <button
              type="button"
              className="icon-pill-btn retro-glass-icon-btn"
              onClick={() => setSourcesRailOpen(false)}
              aria-label="Hide sources sidebar"
              title="Collapse sources list"
            >
              <PanelLeftClose size={15} />
            </button>
          </div>

          <div className="rail-upload-actions">
            <LiquidWaveButton
              type="button"
              size="sm"
              initialLabel={activeDoc ? 'Replace' : 'Upload'}
              hoverLabel="Add File"
              onClick={() => dropFileInputRef.current?.click()}
              disabled={isUploading}
              icon={<Upload size={13} />}
            />
            <GlassButton
              size="sm"
              onClick={onOpenPasteModal}
              disabled={isUploading}
              icon={<ClipboardPaste size={13} />}
            >
              Paste
            </GlassButton>
          </div>

          <div className="rail-docs-list">
            {documents.length === 0 ? (
              <div className="rail-empty">
                <p>No handouts indexed yet. Add notes to enable scoped search.</p>
              </div>
            ) : (
              documents.map((doc) => {
                const isActive = activeDoc?.doc_id === doc.doc_id;
                const checked =
                  selectedDocIds.length > 0 ? selectedDocIds.includes(doc.doc_id) : isActive;
                return (
                  <button
                    key={doc.doc_id}
                    type="button"
                    className={`rail-doc-pill ${checked ? 'selected' : ''}`}
                    aria-pressed={checked}
                    onClick={() => onToggleSelectedDoc?.(doc.doc_id)}
                    title="Include/exclude document in chat scope"
                  >
                    <span className="rail-doc-icon">
                      {checked ? <CheckCircle2 size={14} /> : <FileText size={14} />}
                    </span>
                    <span className="rail-doc-meta">
                      <strong>{doc.filename}</strong>
                      <small>
                        v{doc.version || 1} · {doc.passage_count} passages
                      </small>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {conversations.length > 0 && (
            <div className="rail-history-block">
              <div className="rail-subhead">
                <History size={13} />
                <span>Saved Threads ({conversations.length})</span>
              </div>
              <div className="rail-threads-list">
                {(() => {
                  const titleCounts = {};
                  conversations.slice(0, 6).forEach((cv) => {
                    const key = String(cv.title || '').trim().toLowerCase();
                    titleCounts[key] = (titleCounts[key] || 0) + 1;
                  });
                  const seenIdx = {};
                  return conversations.slice(0, 6).map((c) => {
                    const key = String(c.title || '').trim().toLowerCase();
                    seenIdx[key] = (seenIdx[key] || 0) + 1;
                    const displayTitle =
                      titleCounts[key] > 1 ? `${c.title} (#${seenIdx[key]})` : c.title;
                    return (
                      <button
                        key={c.conv_id}
                        type="button"
                        className="rail-thread-btn"
                        onClick={() => onLoadConversation?.(c.conv_id)}
                        title={displayTitle}
                      >
                        <span className="thread-title">{displayTitle}</span>
                        <small>{c.message_count}</small>
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          )}

          <div className="memory-depth-widget" aria-label="Follow-up conversation memory">
            <div className="memory-depth-head">
              <span>Follow-up memory</span>
              <strong>
                {Math.min(6, messages.filter((m) => m.kind === 'user' || m.kind === 'assistant').length)} / 6 turns
              </strong>
            </div>
            <div className="memory-depth-bars" aria-hidden="true">
              {[0, 1, 2].map((barIdx) => {
                const turns = messages.filter((m) => m.kind === 'user' || m.kind === 'assistant').length;
                return <i key={barIdx} className={turns > barIdx * 2 ? 'active' : ''} />;
              })}
            </div>
          </div>
        </aside>
      )}

      {/* Region 2 (Center): AI Conversation */}
      <section
        className={`chat-panel ${isDragging ? 'dragging' : ''}`}
        aria-label="PDFGPT notes chat"
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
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

        {/* Compact Workspace Toolbar */}
        <div className="chat-toolbar">
          <div className="chat-toolbar-left">
            {!sourcesRailOpen && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSourcesRailOpen(true)}
                aria-label="Show sources sidebar"
                title="Show Notes & Scope"
              >
                <PanelLeftOpen size={14} />
              </button>
            )}

            <button
              type="button"
              className={`btn btn-ghost btn-sm ${historyOpen ? 'active-pill' : ''}`}
              onClick={() => {
                setChatOptionsOpen(false);
                setHistoryOpen((o) => !o);
              }}
              aria-expanded={historyOpen}
              title="Recent conversations"
            >
              <History size={14} />
              <span>History ({conversations.length})</span>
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
            {onChangeAnswerMode && (
              <select
                aria-label="OMEGA answer mode"
                className="select-compact"
                value={answerMode}
                onChange={(e) => onChangeAnswerMode(e.target.value)}
                data-testid="chat-answer-mode-select"
              >
                <option value="default">Standard Mode</option>
                <option value="quick">Quick Answer</option>
                <option value="detailed">Detailed</option>
                <option value="beginner">Beginner Mode</option>
                <option value="exam">Exam Prep</option>
                <option value="five_mark">5-Mark Answer</option>
                <option value="ten_mark">10-Mark Answer</option>
                <option value="visual">Visual Mode</option>
                <option value="step_by_step">Step-by-Step</option>
                <option value="interview">Interview Pitch</option>
              </select>
            )}

            <div className="chat-options-popover-wrap" ref={chatOptionsWrapRef}>
              <button
                type="button"
                className={`btn btn-ghost btn-sm ${chatOptionsOpen ? 'active-pill' : ''}`}
                aria-expanded={chatOptionsOpen}
                aria-haspopup="dialog"
                onClick={() => {
                  setHistoryOpen(false);
                  setChatOptionsOpen((o) => !o);
                }}
                title="Retrieval, Language, Length, Stream & Export options"
                data-testid="chat-options-trigger"
              >
                <SlidersHorizontal size={14} />
                <span className="chat-options-label">
                  {language.toUpperCase()} · {responseLength === 'concise' ? 'Short' : responseLength === 'detailed' ? 'Deep' : 'Balanced'}
                </span>
              </button>

              {chatOptionsOpen && (
                <div className="chat-options-popover retro-glass retro-glass--menu motion-modal-pop" role="dialog" aria-label="Chat and RAG options">
                  {onChangeRetrievalMode && (
                    <label className="chat-opt-field">
                      <span>Retrieval Mode</span>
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
                    </label>
                  )}

                  {onChangeLanguage && (
                    <label className="chat-opt-field">
                      <span>Answer Language</span>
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
                    </label>
                  )}

                  {onChangeResponseLength && (
                    <div className="chat-opt-field">
                      <span>Detail Level</span>
                      <div className="response-length-switch" role="group" aria-label="Response detail level">
                        {[
                          { id: 'concise', label: 'Concise' },
                          { id: 'balanced', label: 'Balanced' },
                          { id: 'detailed', label: 'Detailed' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`chip-toggle ${responseLength === opt.id ? 'active' : ''}`}
                            aria-pressed={responseLength === opt.id}
                            onClick={() => onChangeResponseLength(opt.id)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="chat-opt-actions">
                    {onToggleStreaming && (
                      <button
                        type="button"
                        className={`chip-toggle ${useStreaming ? 'active' : ''}`}
                        onClick={onToggleStreaming}
                        title="Toggle SSE response streaming"
                      >
                        Stream {useStreaming ? 'On' : 'Off'}
                      </button>
                    )}

                    <button
                      type="button"
                      className={`btn btn-ghost btn-sm ${searchOpen ? 'active-pill' : ''}`}
                      onClick={() => {
                        setSearchOpen((o) => !o);
                        setChatOptionsOpen(false);
                      }}
                    >
                      <Search size={13} />
                      <span>Filter Messages</span>
                    </button>

                    {messages.length > 0 && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => {
                          handleExportChatMarkdown();
                          setChatOptionsOpen(false);
                        }}
                        data-testid="export-chat-btn"
                      >
                        <Download size={13} />
                        <span>Export .md</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <span
              className={`voice-orb-status state-${orbState} ${orbState === 'disabled' || orbState === 'idle' ? 'visually-hidden' : ''}`}
              data-testid="voice-orb-status"
              data-orb-state={orbState}
              aria-live="polite"
              title={`Assistant status: ${orbState}`}
            >
              {orbState}
            </span>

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

        {/* Multi-doc comparison bar on compact screens when >1 document exists */}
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
              <button type="button" className="icon-pill-btn" onClick={() => setSearchQuery('')}>
                <X size={14} />
              </button>
            )}
          </div>
        )}

        {historyOpen && (
          <div className="history-drawer">
            <div className="history-drawer-head">
              <strong>Recent Conversations</strong>
              <button type="button" className="icon-pill-btn" onClick={() => setHistoryOpen(false)}>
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
              className="icon-pill-btn"
              onClick={onDismissUploadError}
              aria-label="Dismiss upload error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="messages-scroll" ref={messagesScrollRef} onScroll={handleScroll}>
          {!(!activeDoc && messages.length === 0) && (
            <h1 className="visually-hidden">PDFGPT Chat</h1>
          )}
          {!activeDoc && messages.length === 0 ? (
            <div className="empty-upload-state">
              <div className="empty-upload-bento-card">
                <div className="empty-upload-icon-badge" aria-hidden="true">
                  <FileUp size={24} />
                </div>
                <h1>What are we learning today?</h1>
                <p>
                  Upload a text-based <strong>.pdf</strong> or <strong>.txt</strong> file or paste notes.
                  Every answer comes with clickable verbatim passages so you can verify facts fast.
                </p>

                <div className="empty-upload-actions">
                  <LiquidWaveButton
                    size="sm"
                    initialLabel="Choose PDF or TXT"
                    hoverLabel="Upload Notes"
                    loadingLabel="Indexing…"
                    loading={isUploading}
                    disabled={isUploading}
                    icon={<FileUp size={16} />}
                    onClick={() => dropFileInputRef.current?.click()}
                  />
                  <GlassButton
                    type="button"
                    size="sm"
                    onClick={onOpenPasteModal}
                    disabled={isUploading}
                  >
                    <ClipboardPaste size={16} />
                    <span>Paste Notes</span>
                  </GlassButton>
                </div>
              </div>
            </div>
          ) : (
            <div className="messages-list chat-reading-column">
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
                    <div key={msg.id} className="msg-row msg-row-user omega-bubble-in">
                      <div className="msg-bubble msg-user">
                        <span>{msg.content}</span>
                        {!isAsking && (
                          <button
                            type="button"
                            className="icon-btn-sm user-edit-btn"
                            onClick={() => {
                              setQuestion(msg.content);
                              textareaRef.current?.focus();
                            }}
                            title="Load back into input to edit and resubmit"
                            aria-label="Edit message"
                          >
                            <Edit3 size={11} />
                          </button>
                        )}
                      </div>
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
                        {msg.partialDraft && (
                          <div className="partial-stream-box" data-testid="partial-stream-draft">
                            <span className="partial-stream-label">
                              Incomplete unverified output received before interruption:
                            </span>
                            <pre className="stream-preview">{formatStreamingPreview(msg.partialDraft)}</pre>
                          </div>
                        )}
                        {msg.failedQuestion && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              const failedText = msg.failedQuestion;
                              if (question.trim() === failedText.trim()) {
                                setQuestion('');
                              }
                              const ok = await onRetryQuestion(failedText);
                              if (ok === false) {
                                setQuestion((prev) => (prev ? prev : failedText));
                              }
                            }}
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
                  <div key={msg.id} className="msg-row msg-row-assistant omega-bubble-in">
                    <div className="msg-bubble msg-assistant" data-testid="assistant-message">
                      <div className="msg-meta-top">
                        <div className="msg-meta-left">
                          <span className="assistant-badge">
                            <CheckCircle2 size={12} />
                            <span>Verified Notes</span>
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
                                className={`citation-chip motion-btn ${isSelected ? 'selected' : ''}`}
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
                          className="icon-btn-sm motion-btn"
                          onClick={() => handleCopyAnswer(msg.id, msg.content)}
                          title="Copy response"
                        >
                          <MotionIcon iconKey={copiedId === msg.id ? 'copied' : 'copy'}>
                            {copiedId === msg.id ? <Check size={13} /> : <Copy size={13} />}
                          </MotionIcon>
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          className="icon-btn-sm motion-btn"
                          onClick={() => {
                            if (tts.activeMessageId === msg.id && (tts.isSpeaking || tts.isPaused)) {
                              tts.stop();
                            } else {
                              tts.speakMessage(msg.id, msg.content);
                            }
                          }}
                          title={
                            tts.activeMessageId === msg.id && (tts.isSpeaking || tts.isPaused)
                              ? 'Stop reading aloud'
                              : 'Read answer aloud'
                          }
                          data-testid="listen-btn"
                        >
                          {tts.activeMessageId === msg.id && (tts.isSpeaking || tts.isPaused) ? (
                            <>
                              <MotionIcon iconKey="tts-stop">
                                <VolumeX size={13} />
                              </MotionIcon>
                              <span>Stop Audio</span>
                            </>
                          ) : (
                            <>
                              <MotionIcon iconKey="tts-play">
                                <Volume2 size={13} />
                              </MotionIcon>
                              <span>Listen</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          className="icon-btn-sm motion-btn"
                          onClick={() => handleVisualizeResponse(msg)}
                          disabled={visualLoadingId === msg.id}
                          title="Generate interactive visual diagram from this explanation"
                          data-testid="visualize-answer-btn"
                        >
                          {visualLoadingId === msg.id ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
                          <span>Visualize</span>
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

                      {tts.activeMessageId === msg.id && (tts.isSpeaking || tts.isPaused) && (
                        <div className="tts-player-bar motion-modal-pop" data-testid="tts-player-bar">
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => (tts.isSpeaking ? tts.pause() : tts.resume())}
                            data-testid="tts-pause-resume"
                          >
                            {tts.isSpeaking ? <Pause size={12} /> : <Play size={12} />}
                            <span>{tts.isSpeaking ? 'Pause' : 'Resume'}</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => tts.replay()}
                            data-testid="tts-replay"
                          >
                            <RotateCcw size={12} />
                            <span>Replay</span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => tts.prevSentence?.()}
                            title="Previous sentence"
                            aria-label="Previous sentence"
                          >
                            <SkipBack size={12} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => tts.nextSentence?.()}
                            title="Next sentence"
                            aria-label="Next sentence"
                          >
                            <SkipForward size={12} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn-sm"
                            onClick={() => tts.stop()}
                            data-testid="tts-stop"
                          >
                            <Square size={12} />
                            <span>Stop</span>
                          </button>
                          <select
                            aria-label="Speech playback speed"
                            className="select-compact tts-speed-select"
                            value={String(tts.rate)}
                            onChange={(e) => {
                              const nextRate = Number(e.target.value);
                              tts.setRate(nextRate);
                              tts.speakMessage(msg.id, msg.content, { rateOverride: nextRate });
                            }}
                          >
                            <option value="0.85">0.85x</option>
                            <option value="1">1.0x</option>
                            <option value="1.15">1.15x</option>
                            <option value="1.3">1.3x</option>
                          </select>
                          <label className="tts-code-toggle">
                            <input
                              type="checkbox"
                              checked={tts.readCode}
                              onChange={(e) => {
                                const next = e.target.checked;
                                tts.setReadCode(next);
                                tts.speakMessage(msg.id, msg.content, { readCodeOverride: next });
                              }}
                            />
                            <span>Read code</span>
                          </label>
                          {tts.voices && tts.voices.length > 0 && (
                            <select
                              aria-label="TTS voice selection"
                              className="select-compact tts-speed-select"
                              value={tts.selectedVoiceURI}
                              onChange={(e) => tts.setSelectedVoiceURI(e.target.value)}
                            >
                              <option value="">Auto voice</option>
                              {tts.voices.slice(0, 12).map((v) => (
                                <option key={v.voiceURI || v.name} value={v.voiceURI || v.name}>
                                  {v.name} ({v.lang})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      )}

                      {(inlineVisuals[msg.id] || msg.visualSpec) && (
                        <div className="chat-inline-visual-wrap motion-modal-pop">
                          {inlineVisualError?.msgId === msg.id && (
                            <div className="inline-alert-error" role="status" style={{ marginBottom: 8 }}>
                              {inlineVisualError.message}
                            </div>
                          )}
                          <Suspense fallback={<div className="view-skeleton">Loading visual diagram…</div>}>
                            <VisualExplanationRenderer
                              visualSpec={inlineVisuals[msg.id] || msg.visualSpec}
                              onSelectVisualType={async (nextType) => {
                                setInlineVisualError(null);
                                try {
                                  const spec = await generateVisualExplanation({
                                    question: msg.content.slice(0, 120),
                                    answer_text: msg.content,
                                    doc_ids: msg.docId ? [msg.docId] : [],
                                    preferred_type: nextType,
                                    language,
                                  });
                                  setInlineVisuals((prev) => ({ ...prev, [msg.id]: spec }));
                                } catch (err) {
                                  setInlineVisualError({
                                    msgId: msg.id,
                                    message: err?.message || 'Could not switch diagram view right now.',
                                  });
                                }
                              }}
                            />
                          </Suspense>
                        </div>
                      )}

                      {msg.suggestedFollowups && msg.suggestedFollowups.length > 0 && (
                        <div className="followups-row">
                          {msg.suggestedFollowups.map((fq, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="followup-pill"
                              onClick={() => onAskQuestion(fq)}
                              disabled={isAsking || !activeDoc || isUploading}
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
                          ? 'Streaming unverified draft (citations verified once complete)…'
                          : 'Searching notes via Hybrid RAG and verifying citations'}
                      </span>
                      {!streamingDraft && (
                        <span className="omega-dots" aria-hidden="true">
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                    </div>
                    {streamingDraft && <pre className="stream-preview">{formatStreamingPreview(streamingDraft)}</pre>}
                  </div>
                </div>
              )}

              {activeDoc && !isAsking && !messages.some((m) => m.kind !== 'system') && starterQuestions.length > 0 && (
                <div className="chat-loaded-welcome">
                  <div className="welcome-starter-box">
                    <p className="welcome-starter-hint">
                      Ask a specific question or explore a grounded topic from your notes:
                    </p>
                    <div className="starter-chips-row">
                      {starterQuestions.map((sq) => (
                        <button
                          key={sq}
                          type="button"
                          className="followup-pill"
                          onClick={() => onAskQuestion(sq)}
                          disabled={isAsking || !activeDoc || isUploading}
                        >
                          {sq}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <form className="composer" onSubmit={handleSubmit}>
          {voiceNotice && (
            <div className="voice-warning" role="status" data-testid="voice-warning">
              <span>{voiceNotice}</span>
              <button
                type="button"
                className="icon-btn-sm"
                onClick={() => {
                  mic.clearError();
                  whisper.clearError();
                  tts.clearWarning();
                }}
                aria-label="Dismiss voice notice"
              >
                <X size={12} />
              </button>
            </div>
          )}
          {(whisper.recording || whisper.transcribing) && (
            <div className="mic-status-banner whisper-banner" role="status" data-testid="whisper-status-banner">
              <span>
                {whisper.transcribing
                  ? 'Transcribing audio via Groq Whisper…'
                  : `Recording ${Math.floor(whisper.elapsedSeconds / 60)}:${String(whisper.elapsedSeconds % 60).padStart(2, '0')} · Audio sent to Groq Whisper only when stopped`}
              </span>
              {whisper.recording && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={whisper.stopAndTranscribe}
                    data-testid="whisper-stop-btn"
                  >
                    <span>Stop &amp; Transcribe</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn-sm"
                    onClick={whisper.cancel}
                    data-testid="whisper-cancel-btn"
                  >
                    <X size={11} />
                    <span>Cancel</span>
                  </button>
                </div>
              )}
            </div>
          )}
          {(mic.listening || mic.status === 'requesting_permission') && (
            <div className="mic-status-banner" role="status" data-testid="mic-status-banner">
              <span>
                {mic.status === 'requesting_permission' ? 'Starting microphone…' : 'Listening…'}
              </span>
              {mic.interimTranscript && (
                <span className="mic-status-interim">“{mic.interimTranscript}”</span>
              )}
              <button
                type="button"
                className="icon-btn-sm"
                onClick={mic.stop}
                data-testid="mic-cancel-btn"
              >
                <Square size={11} />
                <span>Cancel</span>
              </button>
            </div>
          )}
          {showJumpLatest && (
            <button
              type="button"
              className="jump-latest-btn"
              onClick={() => scrollToLatest('smooth')}
              data-testid="jump-latest-btn"
              aria-label="Jump to latest messages"
            >
              <ArrowDown size={14} />
              <span>Jump to latest</span>
            </button>
          )}
          <div className="composer-context-bar">
            <span className="composer-context-pill" title={activeDoc?.filename || 'No handout loaded'}>
              {selectedDocIds.length > 1
                ? `Searching ${selectedDocIds.length} selected handouts`
                : activeDoc
                ? `Context: ${activeDoc.filename}`
                : 'No active handout'}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className={`auto-send-toggle ${autoSendVoice ? 'active' : ''}`}
                aria-pressed={autoSendVoice}
                onClick={() => setAutoSendVoice((v) => !v)}
                data-testid="auto-send-voice-toggle"
                title="When enabled, voice dictation automatically submits once finalized"
              >
                Auto-send voice: {autoSendVoice ? 'On' : 'Off'}
              </button>
              <span className="composer-shortcut-hint">Enter to send · Shift+Enter for new line</span>
            </div>
          </div>
          <PaperGlassChatComposer className="composer-box retro-glass retro-glass--composer">
            <input
              ref={composerFileInputRef}
              type="file"
              accept=".pdf,.txt,application/pdf,text/plain"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadFile(file);
                e.target.value = '';
              }}
              className="visually-hidden"
              aria-label="Upload notes from chat composer"
            />

            <button
              type="button"
              className="icon-pill-btn"
              onClick={() => composerFileInputRef.current?.click()}
              disabled={isUploading}
              aria-label="Upload PDF or TXT notes"
              title="Upload PDF or TXT notes"
            >
              <FileUp size={15} />
            </button>

            <button
              type="button"
              className={`icon-pill-btn motion-btn ${mic.listening ? 'mic-active' : ''}`}
              onClick={mic.toggle}
              disabled={!activeDoc || isUploading || isAsking || whisper.recording || whisper.transcribing}
              aria-label={mic.listening ? 'Stop voice input' : 'Start voice input'}
              title={mic.listening ? 'Stop voice input' : 'Browser Speech dictation'}
              data-testid="mic-button"
            >
              <MotionIcon iconKey={mic.listening ? 'mic-on' : 'mic-off'}>
                {mic.listening ? <MicOff size={15} /> : <Mic size={15} />}
              </MotionIcon>
            </button>

            {whisper.supported && (
              <button
                type="button"
                className={`icon-pill-btn ${whisper.recording ? 'mic-active' : ''}`}
                onClick={() => (whisper.recording ? whisper.stopAndTranscribe() : whisper.start())}
                disabled={!activeDoc || isUploading || isAsking || whisper.transcribing}
                aria-label={whisper.recording ? 'Stop and transcribe recording' : 'Record audio for Groq Whisper transcription'}
                title="Record audio clip (Groq Whisper)"
                data-testid="whisper-record-btn"
              >
                <AudioLines size={15} />
              </button>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              className="composer-input"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              onCompositionStart={() => {
                composingRef.current = true;
              }}
              onCompositionEnd={() => {
                composingRef.current = false;
              }}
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
                className="btn btn-secondary composer-stop-btn motion-btn"
                onClick={onStopGeneration}
              >
                <MotionIcon iconKey="stop-gen">
                  <Square size={14} />
                </MotionIcon>
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                className="composer-send-circle motion-btn"
                disabled={!activeDoc || !question.trim() || isUploading || isAsking}
                data-testid="ask-button"
                aria-label="Ask question"
                title="Ask question"
              >
                <MotionIcon iconKey="send-gen">
                  <Send size={15} />
                </MotionIcon>
              </button>
            )}
          </PaperGlassChatComposer>
          <div className="privacy-footnote">
            Retrieved passages from your selected handouts are sent to Groq (
            {activeDoc ? 'active notes only' : 'when uploaded'}) solely to answer your request.
          </div>
        </form>
      </section>
    </div>
  );
}
