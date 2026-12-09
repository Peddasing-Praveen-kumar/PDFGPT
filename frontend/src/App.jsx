import React, { Component, Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import {
  fetchAnalytics,
  fetchAuthMe,
  fetchConversationMessages,
  fetchConversations,
  fetchDocuments,
  fetchHealth,
  fetchModels,
  getWorkspaceId,
  logoutStudent,
  sendChatQuestion,
  sendMessageFeedback,
  setWorkspaceId,
  streamChatQuestion,
  uploadHandoutFile,
  uploadPastedNotes,
} from './api';
import ChatPanel from './components/ChatPanel';
import PasteNotesModal from './components/PasteNotesModal';
import SourcePanel from './components/SourcePanel';
import FloatingNav from './components/bento/FloatingNav';
import StudioSubNav from './components/bento/StudioSubNav';
import CinematicIntro from './components/bento/CinematicIntro';
import CommandPalette from './components/CommandPalette';
import { LiquidTransition, MotionPage, MotionProvider } from './components/motion/MotionEngine';
import { OrbStateProvider } from './components/spatial/OrbStateController';
import AmbientBackground from './components/spatial/AmbientBackground';
import { LiquidSvgFilters, LiquidThemeSweep } from './components/retro/LiquidGlass';
import {
  DISABLED_STUDIO_ROUTES,
  STUDIO_ACTIVE_VIEWS,
  normalizeEnabledRoute,
} from './config/enabledModules';

const LoginView = lazy(() => import('./components/LoginView'));

const OverviewDashboard = lazy(() => import('./components/OverviewDashboard'));
const KnowledgeExplorer = lazy(() => import('./components/archive/KnowledgeExplorer'));
const LandingView = lazy(() => import('./components/LandingView'));
const LearningStudioView = lazy(() => import('./components/LearningStudioView'));
const DocumentsView = lazy(() => import('./components/DocumentsView'));
const RecoveryView = lazy(() => import('./components/RecoveryView'));
const QuizLabView = lazy(() => import('./components/QuizLabView'));
const FlashcardsView = lazy(() => import('./components/FlashcardsView'));
const TutorNotesView = lazy(() => import('./components/TutorNotesView'));
const ResearchView = lazy(() => import('./components/ResearchView'));
const AnalyticsView = lazy(() => import('./components/AnalyticsView'));
const EvalLabView = lazy(() => import('./components/EvalLabView'));
const DiagnosticsView = lazy(() => import('./components/DiagnosticsView'));
const LessonPlayer = lazy(() => import('./components/studio/LessonPlayer'));
const SettingsView = lazy(() => import('./components/SettingsView'));

const STUDIO_VIEWS = STUDIO_ACTIVE_VIEWS;

function makeId(prefix = 'msg') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function ViewLoader() {
  return (
    <div className="view-skeleton" role="status" aria-live="polite">
      <div className="skeleton-line wide" />
      <div className="skeleton-line" />
      <div className="skeleton-grid">
        <div className="skeleton-box" />
        <div className="skeleton-box" />
      </div>
    </div>
  );
}

class ViewErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred in this view.',
    };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="view-scroll">
          <div className="view-error-card" role="alert">
            <h3>This workspace panel encountered an issue</h3>
            <p className="muted-sm">{this.state.errorMessage}</p>
            <div className="banner-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              >
                Retry Panel
              </button>
              {this.props.onReturnToChat && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={this.props.onReturnToChat}
                >
                  Return to AI Chat
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppWorkspace() {
  const [retiredModuleNotice, setRetiredModuleNotice] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const q = new URLSearchParams(window.location.search);
        const requested = q.get('view');
        if (requested && DISABLED_STUDIO_ROUTES.has(requested)) {
          return 'That module has been removed from this workspace. Choose from the 6 active Learning Studio modules below.';
        }
      } catch {
        // Ignore URL errors
      }
    }
    return '';
  });
  const [resetTokenFromUrl, setResetTokenFromUrl] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const q = new URLSearchParams(window.location.search);
        return (q.get('reset_token') || (window.location.pathname.includes('reset-password') ? q.get('token') : '') || '').trim();
      } catch {
        return '';
      }
    }
    return '';
  });
  const [activeView, setActiveView] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        const q = new URLSearchParams(window.location.search);
        if (q.get('reset_token') || (window.location.pathname.includes('reset-password') && q.get('token'))) {
          return 'login';
        }
        const requested = q.get('view');
        if (requested && DISABLED_STUDIO_ROUTES.has(requested)) return 'studio_hub';
        if (
          requested &&
          [
            'overview',
            'chat',
            'documents',
            'studio_hub',
            'lessons',
            'studio',
            'quiz',
            'flashcards',
            'recovery',
            'analytics',
            'eval',
            'diagnostics',
            'research',
            'settings',
            'landing',
            'explorer',
          ].includes(requested)
        ) {
          return requested;
        }
      } catch {
        // Ignore URL errors
      }
    }
    return 'chat';
  });
  const navigateView = (nextView) => {
    const clean = String(nextView || '').trim();
    if (DISABLED_STUDIO_ROUTES.has(clean)) {
      setRetiredModuleNotice(
        'That module has been removed from this workspace. Choose from the 6 active Learning Studio modules below.'
      );
      setActiveView(normalizeEnabledRoute(clean));
      return;
    }
    setRetiredModuleNotice('');
    setActiveView(clean);
  };
  const [authUser, setAuthUser] = useState(null);
  const [authMeta, setAuthMeta] = useState({
    auth_available: false,
    auth_required: false,
    demo_login_enabled: false,
    demo_accounts: [],
    password_reset_available: true,
  });
  const [studioSubTab, setStudioSubTab] = useState('tutor');
  const [sourceCollapsed, setSourceCollapsed] = useState(false);
  const [postAuthZoom, setPostAuthZoom] = useState(false);

  const [theme, setTheme] = useState(() => {
    try {
      return window.localStorage.getItem('workshop_ai_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  const [activeDoc, setActiveDoc] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [conversationId, setConversationId] = useState(null);

  const [messages, setMessages] = useState([]);
  const [selectedCitation, setSelectedCitation] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [streamingDraft, setStreamingDraft] = useState('');
  const [useStreaming, setUseStreaming] = useState(false);
  const isTestMode = typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test';
  const [retrievalMode, setRetrievalMode] = useState(() => {
    if (!isTestMode && typeof window !== 'undefined') {
      return window.localStorage.getItem('pdfgpt_retrieval_mode') || 'hybrid_rerank';
    }
    return 'hybrid_rerank';
  });
  const [language, setLanguage] = useState(() => {
    if (!isTestMode && typeof window !== 'undefined') {
      return window.localStorage.getItem('pdfgpt_chat_language') || 'en';
    }
    return 'en';
  });
  const [responseLength, setResponseLength] = useState(() => {
    if (!isTestMode && typeof window !== 'undefined') {
      return window.localStorage.getItem('pdfgpt_chat_length') || 'balanced';
    }
    return 'balanced';
  });
  const [answerMode, setAnswerMode] = useState('default');

  useEffect(() => {
    if (isTestMode || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('pdfgpt_retrieval_mode', retrievalMode);
      window.localStorage.setItem('pdfgpt_chat_language', language);
      window.localStorage.setItem('pdfgpt_chat_length', responseLength);
    } catch {
      // ignore storage write failures
    }
  }, [isTestMode, retrievalMode, language, responseLength]);
  const [analyticsCache, setAnalyticsCache] = useState({
    data: null,
    workspaceKey: '',
    loading: false,
  });

  const [uploadError, setUploadError] = useState(null);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [defaultModelId, setDefaultModelId] = useState('openai/gpt-oss-20b');
  const [modelId, setModelId] = useState('openai/gpt-oss-20b');
  const [availableModels, setAvailableModels] = useState([]);
  const [groqKeyConfigured, setGroqKeyConfigured] = useState(null);
  const [features, setFeatures] = useState({
    whisper_transcription: true,
    public_research: true,
    concept_labs: true,
  });
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [themeSweep, setThemeSweep] = useState(null);
  const themeSweepTimerRef = useRef(null);

  const handleToggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
    setThemeSweep({ key: Date.now(), toTheme: nextTheme });
    if (themeSweepTimerRef.current) window.clearTimeout(themeSweepTimerRef.current);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isEssential =
      typeof document !== 'undefined' &&
      document.documentElement?.getAttribute('data-graphics') === 'essential';
    themeSweepTimerRef.current = window.setTimeout(
      () => setThemeSweep(null),
      reduced || isEssential ? 20 : 620,
    );
  };

  useEffect(() => {
    const onGlobalKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  const abortControllerRef = useRef(null);
  const abortReasonRef = useRef('stop');
  const isAskingRef = useRef(false);
  const activeRequestIdRef = useRef(0);
  const analyticsReqIdRef = useRef(0);
  const activeWorkspaceKeyRef = useRef(getWorkspaceId());
  const mountedRef = useRef(true);

  const refreshAnalytics = async (explicitKey) => {
    const targetKey = explicitKey || activeWorkspaceKeyRef.current || getWorkspaceId();
    const seq = ++analyticsReqIdRef.current;
    setAnalyticsCache((prev) => ({
      data: prev.workspaceKey === targetKey ? prev.data : null,
      workspaceKey: targetKey,
      loading: true,
    }));
    try {
      const data = await fetchAnalytics();
      if (
        !mountedRef.current ||
        seq !== analyticsReqIdRef.current ||
        targetKey !== activeWorkspaceKeyRef.current
      ) {
        return;
      }
      setAnalyticsCache({
        data,
        workspaceKey: targetKey,
        loading: false,
      });
    } catch {
      if (
        !mountedRef.current ||
        seq !== analyticsReqIdRef.current ||
        targetKey !== activeWorkspaceKeyRef.current
      ) {
        return;
      }
      setAnalyticsCache((prev) => ({
        ...prev,
        loading: false,
      }));
    }
  };

  const resetInFlightChat = () => {
    abortReasonRef.current = 'reset';
    activeRequestIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    isAskingRef.current = false;
    setIsAsking(false);
    setStreamingDraft('');
  };

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
    try {
      window.localStorage.setItem('workshop_ai_theme', theme);
    } catch {
      // Ignore storage failures
    }
  }, [theme]);

  const refreshLibraryAndConversations = async () => {
    try {
      const [docsList, convList, modelCatalog] = await Promise.all([
        fetchDocuments(false).catch(() => []),
        fetchConversations().catch(() => []),
        fetchModels(false).catch(() => null),
      ]);
      if (!mountedRef.current) return;
      if (Array.isArray(docsList)) setDocuments(docsList);
      if (Array.isArray(convList)) setConversations(convList);
      if (modelCatalog && Array.isArray(modelCatalog.available_models)) {
        setAvailableModels(modelCatalog.available_models);
      }
      refreshAnalytics(activeWorkspaceKeyRef.current);
    } catch {
      // Non-fatal background refresh
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const applyPublicHealthMeta = (healthData) => {
      if (!healthData || cancelled) return;
      if (healthData.default_groq_model) {
        setDefaultModelId(healthData.default_groq_model);
        setModelId(healthData.default_groq_model);
      }
      setGroqKeyConfigured(Boolean(healthData.groq_key_configured));
      if (healthData.features && typeof healthData.features === 'object') {
        setFeatures((prev) => ({ ...prev, ...healthData.features }));
      }
    };

    const applyWorkspaceData = (healthData) => {
      if (!healthData || cancelled) return;
      applyPublicHealthMeta(healthData);
      if (healthData.active_document) {
        setActiveDoc(healthData.active_document);
      }
      refreshLibraryAndConversations();
    };

    fetchHealth()
      .then((data) => {
        if (cancelled) return;
        const authAvailable = Boolean(data?.features?.auth_available);
        if (!authAvailable) {
          applyWorkspaceData(data);
          return;
        }
        fetchAuthMe()
          .catch(() => null)
          .then(async (me) => {
            if (cancelled) return;
            if (me) {
              setAuthMeta({
                auth_available: true,
                auth_required: Boolean(me.auth_required),
                demo_login_enabled: Boolean(me.demo_login_enabled),
                demo_accounts: me.demo_accounts || [],
                password_reset_available:
                  typeof me.password_reset_available === 'boolean'
                    ? me.password_reset_available
                    : true,
              });
              if (me.authenticated && me.user) {
                setAuthUser(me.user);
                setWorkspaceId(me.user.default_workspace_id);
                activeWorkspaceKeyRef.current = me.user.default_workspace_id;
                const refreshedHealth = await fetchHealth().catch(() => data);
                applyWorkspaceData(refreshedHealth);
                setActiveView((prev) => (prev === 'login' && !resetTokenFromUrl ? 'overview' : prev));
                return;
              }
              const hasLocalGuest =
                typeof window !== 'undefined' &&
                window.sessionStorage?.getItem('workshop_ai_local_guest') === '1';
              if (resetTokenFromUrl || me.auth_required || !hasLocalGuest) {
                setActiveView('login');
                applyPublicHealthMeta(data);
                return;
              }
            }
            applyWorkspaceData(data);
          });
      })
      .catch(() => {
        if (!cancelled) {
          setGroqKeyConfigured(null);
        }
      });
    return () => {
      cancelled = true;
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleAuthSuccess = async (payload) => {
    resetInFlightChat();
    setMessages([]);
    setSelectedCitation(null);
    setSelectedDocIds([]);
    setConversations([]);
    setConversationId(null);
    setDocuments([]);
    setActiveDoc(null);
    analyticsReqIdRef.current += 1;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.removeItem('workshop_ai_local_guest');
      } catch {
        // Ignore storage errors
      }
    }
    if (payload?.user) {
      setAuthUser(payload.user);
      setWorkspaceId(payload.user.default_workspace_id);
      activeWorkspaceKeyRef.current = payload.user.default_workspace_id;
      setPostAuthZoom(true);
    } else {
      activeWorkspaceKeyRef.current = getWorkspaceId();
    }
    setAnalyticsCache({
      data: null,
      workspaceKey: activeWorkspaceKeyRef.current,
      loading: true,
    });
    try {
      const h = await fetchHealth();
      if (h?.active_document) setActiveDoc(h.active_document);
      await refreshLibraryAndConversations();
    } catch {
      // Non-fatal follow-up refresh
    }
    setActiveView('overview');
  };

  const handleContinueLocalWorkspace = async () => {
    if (authMeta.auth_required) return;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.setItem('workshop_ai_local_guest', '1');
      } catch {
        // Ignore storage errors
      }
    }
    try {
      const h = await fetchHealth();
      setActiveDoc(h?.active_document || null);
      await refreshLibraryAndConversations();
    } catch {
      // Ignore refresh error
    }
    setActiveView('overview');
  };

  const handleSignOut = async () => {
    resetInFlightChat();
    try {
      await logoutStudent();
    } catch {
      // Clear local session state cleanly even if network fails
    }
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage?.removeItem('workshop_ai_local_guest');
      } catch {
        // Ignore storage errors
      }
    }
    setAuthUser(null);
    setMessages([]);
    setSelectedCitation(null);
    setSelectedDocIds([]);
    setConversations([]);
    setConversationId(null);
    setDocuments([]);
    setActiveDoc(null);
    analyticsReqIdRef.current += 1;
    activeWorkspaceKeyRef.current = 'logged_out';
    setAnalyticsCache({ data: null, workspaceKey: 'logged_out', loading: false });
    const me = await fetchAuthMe().catch(() => null);
    if (me) {
      setAuthMeta({
        auth_available: true,
        auth_required: Boolean(me.auth_required),
        demo_login_enabled: Boolean(me.demo_login_enabled),
        demo_accounts: me.demo_accounts || [],
      });
    }
    setActiveView('login');
  };

  const handleDocumentReady = (docMeta) => {
    resetInFlightChat();
    const wasReplaced = Boolean(activeDoc);
    setActiveDoc(docMeta);
    setSelectedDocIds([]);
    setConversationId(null);
    setUploadError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: makeId('sys'),
        kind: 'system',
        docId: docMeta.doc_id,
        filename: docMeta.filename,
        content: wasReplaced
          ? `Replaced notes with ${docMeta.filename} (${docMeta.passage_count} passages) — Ready for questions.`
          : `Loaded ${docMeta.filename} (${docMeta.passage_count} passages) — Ready for questions.`,
      },
    ]);
    refreshLibraryAndConversations();
  };

  const openPasteModal = () => {
    setUploadError(null);
    setPasteModalOpen(true);
  };

  const closePasteModal = () => {
    if (isUploading) return;
    setUploadError(null);
    setPasteModalOpen(false);
  };

  const handleUploadFile = async (file) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const docMeta = await uploadHandoutFile(file);
      handleDocumentReady(docMeta);
    } catch (err) {
      setUploadError(err.message || 'Could not process the uploaded file.');
    } finally {
      setIsUploading(false);
    }
  };

  const handlePasteSubmit = async ({ filename, text }) => {
    setIsUploading(true);
    setUploadError(null);
    try {
      const docMeta = await uploadPastedNotes({ filename, text });
      setPasteModalOpen(false);
      handleDocumentReady(docMeta);
    } catch (err) {
      setUploadError(err.message || 'Could not process the pasted notes.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDocumentsChanged = async (newActiveDoc) => {
    const activeChanged = (newActiveDoc?.doc_id || null) !== (activeDoc?.doc_id || null);
    if (activeChanged) {
      resetInFlightChat();
    }
    setActiveDoc(newActiveDoc);
    setSelectedDocIds([]);
    if (!newActiveDoc) {
      setSelectedCitation(null);
      setConversationId(null);
      setMessages([]);
    }
    await refreshLibraryAndConversations();
  };

  const handleToggleSelectedDoc = (docId) => {
    setSelectedDocIds((prev) => {
      const base = prev.length > 0 ? prev : activeDoc ? [activeDoc.doc_id] : [];
      if (base.includes(docId)) {
        if (base.length === 1) return prev;
        return base.filter((id) => id !== docId);
      }
      return [...base, docId];
    });
  };

  const handleLoadConversation = async (convId) => {
    try {
      const msgs = await fetchConversationMessages(convId);
      setConversationId(convId);
      setMessages(
        msgs.map((m) => ({
          id: m.msg_id,
          serverMessageId: m.msg_id,
          kind: m.role === 'user' ? 'user' : 'assistant',
          docId: m.doc_id,
          filename: m.filename,
          content: m.content,
          grounded: m.grounded,
          evidenceStatus: m.evidence_status,
          citations: m.citations || [],
          suggestedFollowups: m.followups || [],
          feedback: m.feedback,
        }))
      );
      setSelectedCitation(null);
    } catch {
      // Ignore load errors
    }
  };

  const handleNewConversation = () => {
    resetInFlightChat();
    setConversationId(null);
    setMessages([]);
    setSelectedCitation(null);
  };

  const handleFeedback = async (localMsgId, serverMessageId, rating) => {
    try {
      await sendMessageFeedback(serverMessageId, rating);
      setMessages((prev) =>
        prev.map((m) => (m.id === localMsgId ? { ...m, feedback: rating } : m))
      );
    } catch {
      // Ignore feedback errors
    }
  };

  const handleStopGeneration = () => {
    abortReasonRef.current = 'stop';
    abortControllerRef.current?.abort();
  };

  const handleAskQuestion = async (rawQuestion, { skipAppendUser = false } = {}) => {
    if (!activeDoc || isAskingRef.current || isUploading) return false;
    const question = rawQuestion.trim();
    if (!question) return false;

    const targetDocId = activeDoc.doc_id;
    const reqId = ++activeRequestIdRef.current;
    isAskingRef.current = true;
    abortReasonRef.current = 'stop';

    const activeHistory = messages
      .filter(
        (m) =>
          (m.kind === 'user' || m.kind === 'assistant') &&
          (selectedDocIds.length > 0 ? true : m.docId === targetDocId)
      )
      .map((m) => ({
        role: m.kind,
        content: m.content,
      }));

    if (!skipAppendUser) {
      setMessages((prev) => [
        ...prev,
        {
          id: makeId('usr'),
          kind: 'user',
          docId: targetDocId,
          content: question,
        },
      ]);
    }

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    abortControllerRef.current = controller;
    setIsAsking(true);
    setStreamingDraft('');

    try {
      const requestArgs = {
        question,
        history: activeHistory,
        docId: targetDocId,
        model: modelId,
        selectedDocIds,
        retrievalMode,
        language,
        responseLength,
        answer_mode: answerMode,
        include_visual: answerMode === 'visual',
        conversationId,
        signal: controller?.signal,
      };

      const resp = useStreaming
        ? await streamChatQuestion({
            ...requestArgs,
            onDelta: (tok) => {
              if (mountedRef.current && activeRequestIdRef.current === reqId) {
                setStreamingDraft((prev) => prev + tok);
              }
            },
          })
        : await sendChatQuestion(requestArgs);

      if (!mountedRef.current || activeRequestIdRef.current !== reqId) return true;
      if (resp.conversation_id) setConversationId(resp.conversation_id);
      const assistantMsgId = makeId('ast');
      setMessages((prev) => [
        ...prev,
        {
          id: assistantMsgId,
          serverMessageId: resp.message_id || null,
          kind: 'assistant',
          docId: resp.doc_id,
          filename: resp.filename,
          content: resp.answer,
          grounded: resp.grounded,
          evidenceStatus: resp.evidence_status || (resp.grounded ? 'supported' : 'insufficient'),
          citations: resp.citations || [],
          suggestedFollowups: resp.suggested_followups || [],
          latencyMs: resp.latency_ms || null,
          injectionFlagged: Boolean(resp.injection_flagged),
          visualSpec: resp.visual_spec || null,
          answerMode: resp.answer_mode || answerMode,
          model: resp.model,
        },
      ]);
      refreshLibraryAndConversations();
      return true;
    } catch (err) {
      if (!mountedRef.current) return false;
      if (err?.name === 'AbortError') {
        if (abortReasonRef.current === 'stop' && activeRequestIdRef.current === reqId) {
          setMessages((prev) => [
            ...prev,
            {
              id: makeId('sys'),
              kind: 'system',
              docId: targetDocId,
              content: 'Generation stopped by user.',
            },
          ]);
        }
        return false;
      }

      if (activeRequestIdRef.current !== reqId) return false;
      if (err.errorType === 'stale_document') {
        try {
          const health = await fetchHealth();
          if (mountedRef.current && health.active_document) {
            setActiveDoc(health.active_document);
          }
        } catch {
          // Ignore follow-up refresh error
        }
      }
      if (!mountedRef.current) return false;

      setMessages((prev) => [
        ...prev,
        {
          id: makeId('err'),
          kind: 'error',
          docId: targetDocId,
          errorType: err.errorType || 'groq_unavailable',
          content:
            err.message ||
            'Could not reach the answer service. Your notes are still loaded; please try again.',
          partialDraft: err.partialDraft || '',
          failedQuestion: question,
        },
      ]);
      return false;
    } finally {
      if (activeRequestIdRef.current === reqId) {
        isAskingRef.current = false;
        abortControllerRef.current = null;
        if (mountedRef.current) {
          setIsAsking(false);
          setStreamingDraft('');
        }
      }
    }
  };

  const handleRetryQuestion = (failedQuestion) =>
    handleAskQuestion(failedQuestion, { skipAppendUser: true });

  const handleSelectCitation = (messageId, citation, messageDocId) => {
    setSelectedCitation((prev) => {
      const isSame =
        prev?.messageId === messageId &&
        prev?.citation?.passage_id === citation.passage_id &&
        (prev?.citation?.doc_id || '') === (citation.doc_id || '') &&
        prev?.citation?.citation_number === citation.citation_number;
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      if (isSame && isMobile) {
        return null;
      }
      return { messageId, docId: citation.doc_id || messageDocId, citation };
    });
    if (sourceCollapsed) setSourceCollapsed(false);
  };

  const triggerHeaderUpload = () => {
    const input = document.querySelector('[data-testid="header-file-input"]');
    input?.click();
  };

  const handleOpenStudioTab = (tab) => {
    setStudioSubTab(tab);
    setActiveView('studio');
  };

  useEffect(() => {
    if (activeView === 'overview') {
      refreshAnalytics(activeWorkspaceKeyRef.current);
    }
  }, [activeView]);

  const handleQuickAskFromOverview = (q) => {
    if (!activeDoc || isAskingRef.current || isUploading) return;
    setActiveView('chat');
    handleAskQuestion(q);
  };

  const { answerCitations, latestAssistantMsgId } = useMemo(() => {
    if (selectedCitation?.messageId) {
      const targetMsg = messages.find((m) => m.id === selectedCitation.messageId);
      if (targetMsg?.citations?.length && (!activeDoc || targetMsg.docId === activeDoc.doc_id)) {
        return { answerCitations: targetMsg.citations, latestAssistantMsgId: targetMsg.id };
      }
    }
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.kind === 'assistant' && messages[i]?.citations?.length) {
        return { answerCitations: messages[i].citations, latestAssistantMsgId: messages[i].id };
      }
    }
    return { answerCitations: [], latestAssistantMsgId: null };
  }, [messages, selectedCitation?.messageId, activeDoc]);

  if (activeView === 'login') {
    return (
      <div className="periwinkle-outer-canvas login-canvas-bg">
        <MotionPage pageKey="login" variant="fade">
          <Suspense fallback={<ViewLoader />}>
            <LoginView
              authMeta={authMeta}
              initialResetToken={resetTokenFromUrl}
              onClearResetToken={() => {
                setResetTokenFromUrl('');
                if (typeof window !== 'undefined') {
                  try {
                    const url = new URL(window.location.href);
                    url.searchParams.delete('reset_token');
                    url.searchParams.delete('token');
                    if (url.pathname.includes('reset-password')) {
                      url.pathname = '/';
                    }
                    window.history.replaceState({}, '', url.toString());
                  } catch {
                    // Ignore history errors
                  }
                }
              }}
              onAuthSuccess={handleAuthSuccess}
              onContinueLocal={authMeta.auth_required ? undefined : handleContinueLocalWorkspace}
            />
          </Suspense>
        </MotionPage>
      </div>
    );
  }

  if (activeView === 'explorer') {
    return (
      <Suspense fallback={<ViewLoader />}>
        <KnowledgeExplorer
          documents={documents}
          features={features}
          onNavigate={navigateView}
          onSelectStudioTab={handleOpenStudioTab}
        />
      </Suspense>
    );
  }

  return (
    <div className="periwinkle-outer-canvas">
      <LiquidSvgFilters />
      <LiquidThemeSweep
        key={themeSweep?.key || 'idle'}
        active={Boolean(themeSweep)}
        toTheme={themeSweep?.toTheme}
      />
      <LiquidTransition
        active={postAuthZoom}
        mode="zoom-through"
        onComplete={() => setPostAuthZoom(false)}
      />
      <AmbientBackground />
      <div className={`creative-app-shell ${activeView === 'chat' ? 'shell-chat-focus' : ''}`}>
          <FloatingNav
            activeView={activeView}
            studioSubTab={studioSubTab}
            features={features}
            onSelectView={navigateView}
            onSelectStudioView={handleOpenStudioTab}
            onOpenLanding={() => navigateView('landing')}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            activeDoc={activeDoc}
            docCount={documents.length}
            isUploading={isUploading}
            modelId={modelId}
            defaultModelId={defaultModelId}
            availableModels={availableModels}
            documents={documents}
            conversations={conversations}
            onModelChange={setModelId}
            groqKeyConfigured={groqKeyConfigured}
            onUploadFile={handleUploadFile}
            onOpenPasteModal={openPasteModal}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            authUser={authUser}
            authAvailable={Boolean(authMeta.auth_available)}
            onOpenLogin={() => navigateView('login')}
            onSignOut={handleSignOut}
          />

          <div className={`shell-main-body ${STUDIO_VIEWS.has(activeView) ? 'has-retro-studio-sidebar' : ''}`}>
            {STUDIO_VIEWS.has(activeView) && (
              <StudioSubNav
                activeView={activeView}
                studioSubTab={studioSubTab}
                onSelectView={navigateView}
                onSelectStudioTab={handleOpenStudioTab}
              />
            )}

            {activeView === 'chat' ? (
              <main
                className={`workspace-grid ${sourceCollapsed ? 'source-collapsed' : ''}`}
              >
                <ChatPanel
                  activeDoc={activeDoc}
                  documents={documents}
                  selectedDocIds={selectedDocIds}
                  onToggleSelectedDoc={handleToggleSelectedDoc}
                  messages={messages}
                  isUploading={isUploading}
                  isAsking={isAsking}
                  streamingDraft={streamingDraft}
                  useStreaming={useStreaming}
                  onToggleStreaming={() => setUseStreaming((s) => !s)}
                  retrievalMode={retrievalMode}
                  onChangeRetrievalMode={setRetrievalMode}
                  language={language}
                  onChangeLanguage={setLanguage}
                  responseLength={responseLength}
                  onChangeResponseLength={setResponseLength}
                  answerMode={answerMode}
                  onChangeAnswerMode={setAnswerMode}
                  conversations={conversations}
                  onLoadConversation={handleLoadConversation}
                  onNewConversation={handleNewConversation}
                  onFeedback={handleFeedback}
                  uploadError={uploadError}
                  onDismissUploadError={() => setUploadError(null)}
                  onUploadFile={handleUploadFile}
                  onOpenPasteModal={openPasteModal}
                  onAskQuestion={(q) => handleAskQuestion(q)}
                  onStopGeneration={handleStopGeneration}
                  onRetryQuestion={handleRetryQuestion}
                  selectedCitation={selectedCitation}
                  onSelectCitation={handleSelectCitation}
                  onCloseMobileSource={() => setSelectedCitation(null)}
                  sourceCollapsed={sourceCollapsed}
                  onExpandSource={() => setSourceCollapsed(false)}
                />

                <SourcePanel
                  activeDoc={activeDoc}
                  selectedCitation={selectedCitation}
                  answerCitations={answerCitations}
                  latestAssistantMessageId={latestAssistantMsgId}
                  onSelectCitation={handleSelectCitation}
                  collapsed={sourceCollapsed}
                  onToggleCollapse={() => setSourceCollapsed((c) => !c)}
                  onNavigate={navigateView}
                />
              </main>
            ) : (
              <main className="lazy-view-wrap">
                {uploadError && !pasteModalOpen && (
                  <div
                    className="global-upload-error-banner"
                    role="alert"
                    data-testid="global-upload-error"
                  >
                    <AlertCircle size={15} />
                    <span>{uploadError}</span>
                    <button
                      type="button"
                      className="global-upload-error-close"
                      onClick={() => setUploadError(null)}
                      aria-label="Dismiss upload error"
                    >
                      <X size={14} />
                    </button>
                  </div>
                )}
                <MotionPage
                  pageKey={activeView}
                  variant={activeView === 'overview' && postAuthZoom ? 'zoom-through' : 'slide'}
                >
                  <ViewErrorBoundary
                  resetKey={activeView}
                  onReturnToChat={() => navigateView('chat')}
                >
                  <Suspense fallback={<ViewLoader />}>
                    {activeView === 'overview' && (
                      <OverviewDashboard
                        activeDoc={activeDoc}
                        documents={documents}
                        modelId={modelId}
                        analyticsData={analyticsCache.data}
                        analyticsLoading={analyticsCache.loading}
                        isAsking={isAsking}
                        isUploading={isUploading}
                        userName={authUser?.display_name || ''}
                        onNavigate={navigateView}
                        onSelectStudioTab={handleOpenStudioTab}
                        onQuickAsk={handleQuickAskFromOverview}
                        onTriggerUpload={triggerHeaderUpload}
                        onOpenPasteModal={openPasteModal}
                      />
                    )}
                    {activeView === 'landing' && (
                      <LandingView
                        onStartLearning={() => navigateView('overview')}
                        onOpenChat={() => navigateView('chat')}
                        onNavigate={navigateView}
                        onTriggerUpload={triggerHeaderUpload}
                        onOpenPasteModal={openPasteModal}
                      />
                    )}
                    {activeView === 'studio_hub' && (
                      <LearningStudioView
                        activeDoc={activeDoc}
                        analyticsData={analyticsCache.data}
                        onNavigate={navigateView}
                        onSelectStudioTab={handleOpenStudioTab}
                        retiredNotice={retiredModuleNotice}
                        onDismissNotice={() => setRetiredModuleNotice('')}
                      />
                    )}
                    {activeView === 'documents' && (
                      <DocumentsView
                        documents={documents}
                        activeDoc={activeDoc}
                        selectedDocIds={selectedDocIds}
                        onToggleSelectedDoc={handleToggleSelectedDoc}
                        onUploadFile={handleUploadFile}
                        onOpenPasteModal={openPasteModal}
                        isUploading={isUploading}
                        onDocumentsChanged={handleDocumentsChanged}
                        onOpenChat={() => navigateView('chat')}
                        onNavigate={navigateView}
                      />
                    )}
                    {activeView === 'recovery' && (
                      <RecoveryView activeDoc={activeDoc} documents={documents} modelId={modelId} />
                    )}
                    {activeView === 'quiz' && (
                      <QuizLabView activeDoc={activeDoc} documents={documents} modelId={modelId} />
                    )}
                    {activeView === 'flashcards' && (
                      <FlashcardsView activeDoc={activeDoc} documents={documents} modelId={modelId} />
                    )}
                    {activeView === 'studio' && (
                      <TutorNotesView
                        activeDoc={activeDoc}
                        documents={documents}
                        defaultTab={studioSubTab}
                        modelId={modelId}
                      />
                    )}
                    {activeView === 'lessons' && (
                      <LessonPlayer
                        activeDoc={activeDoc}
                        documents={documents}
                        language={language}
                      />
                    )}
                    {activeView === 'research' && features.public_research !== false && (
                      <ResearchView activeDoc={activeDoc} />
                    )}
                    {activeView === 'analytics' && (
                      <AnalyticsView activeDoc={activeDoc} theme={theme} onNavigate={navigateView} />
                    )}
                    {activeView === 'eval' && <EvalLabView theme={theme} />}
                    {activeView === 'diagnostics' && (
                      <DiagnosticsView modelId={modelId} onSelectModel={setModelId} />
                    )}
                    {activeView === 'settings' && (
                      <SettingsView
                        theme={theme}
                        onToggleTheme={handleToggleTheme}
                        modelId={modelId}
                        defaultModelId={defaultModelId}
                        availableModels={availableModels}
                        onModelChange={setModelId}
                      />
                    )}
                  </Suspense>
                </ViewErrorBoundary>
              </MotionPage>
            </main>
            )}
          </div>
        </div>

        <PasteNotesModal
          open={pasteModalOpen}
          isOpen={pasteModalOpen}
          isSubmitting={isUploading}
          error={uploadError}
          onClearError={() => setUploadError(null)}
          onClose={closePasteModal}
          onSubmit={handlePasteSubmit}
        />

        <CommandPalette
          open={commandPaletteOpen}
          onClose={() => setCommandPaletteOpen(false)}
          documents={documents}
          conversations={conversations}
          features={features}
          theme={theme}
          onSelectView={navigateView}
          onSelectStudioTab={handleOpenStudioTab}
          onLoadConversation={handleLoadConversation}
          onToggleTheme={handleToggleTheme}
          onTriggerUpload={triggerHeaderUpload}
          onOpenPasteModal={openPasteModal}
        />
      </div>
  );
}

export default function App() {
  return (
    <MotionProvider>
      <OrbStateProvider>
        <AppWorkspace />
      </OrbStateProvider>
    </MotionProvider>
  );
}
