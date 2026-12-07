import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AudioLines,
  BarChart3,
  BookMarked,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Compass,
  Cpu,
  FlaskConical,
  FolderOpen,
  GitBranch,
  Globe2,
  GraduationCap,
  Layers,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Upload,
  User,
  X,
} from 'lucide-react';
import WorkshopLogo from './WorkshopLogo';
import { GRAPHICS_MODES, OMEGA_QUALITY_TIERS, useMotionPreferences } from '../spatial/MotionPreferences';

const BASE_STUDIO_ITEMS = [
  { id: 'voice_tutor', label: 'Live Voice Tutor', icon: AudioLines, accent: 'mint' },
  { id: 'lessons', label: 'Visual Lessons', icon: Sparkles, accent: 'lavender' },
  { id: 'recovery', label: 'Workshop Recovery', icon: GraduationCap, accent: 'yellow' },
  { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit, accent: 'orange' },
  { id: 'flashcards', label: 'Flashcards', icon: Layers, accent: 'pink' },
  { id: 'mindmap', label: 'Mind Maps', icon: GitBranch, accent: 'lavender' },
  { id: 'studio-tutor', view: 'studio', studioTab: 'tutor', label: 'AI Tutor & Exam Coach', icon: BookOpen, accent: 'mint' },
  { id: 'studio-notes', view: 'studio', studioTab: 'notes', label: 'Study Notes', icon: BookMarked, accent: 'yellow' },
];

const BASE_INSIGHTS_ITEMS = [
  { id: 'analytics', label: 'Learning Analytics', icon: BarChart3 },
  { id: 'eval', label: 'RAG Evaluation Lab', icon: Cpu },
  { id: 'diagnostics', label: 'API Diagnostics', icon: Activity },
];

export default function FloatingNav({
  activeView,
  studioSubTab = 'tutor',
  features = {},
  onSelectView,
  onSelectStudioView,
  onOpenLanding,
  onOpenCommandPalette,
  activeDoc,
  docCount = 0,
  isUploading,
  modelId,
  defaultModelId,
  availableModels = [],
  onModelChange,
  groqKeyConfigured,
  onUploadFile,
  onOpenPasteModal,
  theme,
  onToggleTheme,
  authUser = null,
  authAvailable = false,
  onOpenLogin,
  onSignOut,
}) {
  const studioItems =
    features.concept_labs !== false
      ? [
          ...BASE_STUDIO_ITEMS,
          { id: 'labs', label: 'Concept Labs', icon: FlaskConical, accent: 'periwinkle' },
        ]
      : BASE_STUDIO_ITEMS;
  const insightsItems =
    features.public_research !== false
      ? [
          { id: 'research', label: 'Research & Glossary', icon: Globe2 },
          ...BASE_INSIGHTS_ITEMS,
        ]
      : BASE_INSIGHTS_ITEMS;
  const fileInputRef = useRef(null);
  const modelWrapperRef = useRef(null);
  const studioWrapperRef = useRef(null);
  const insightsWrapperRef = useRef(null);
  const mobileToggleRef = useRef(null);
  const navBarRef = useRef(null);
  const navTabRefs = useRef({});
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, visible: false });

  const [studioOpen, setStudioOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [modelEditorOpen, setModelEditorOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [draftModel, setDraftModel] = useState(modelId);
  const graphicsWrapperRef = useRef(null);
  const {
    graphicsMode,
    effectiveMode,
    qualityTier,
    measuredFps,
    reducedMotion,
    setGraphicsMode,
    setQualityTier,
  } = useMotionPreferences();

  useEffect(() => {
    setDraftModel(modelId);
  }, [modelId]);

  useEffect(() => {
    const anyOpen = studioOpen || insightsOpen || modelEditorOpen || graphicsOpen || mobileMenuOpen;
    if (!anyOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setStudioOpen(false);
        setInsightsOpen(false);
        setModelEditorOpen(false);
        setGraphicsOpen(false);
        if (mobileMenuOpen) {
          setMobileMenuOpen(false);
          mobileToggleRef.current?.focus();
        }
      }
    };
    const handleOutside = (e) => {
      if (studioOpen && studioWrapperRef.current && !studioWrapperRef.current.contains(e.target)) {
        setStudioOpen(false);
      }
      if (insightsOpen && insightsWrapperRef.current && !insightsWrapperRef.current.contains(e.target)) {
        setInsightsOpen(false);
      }
      if (modelEditorOpen && modelWrapperRef.current && !modelWrapperRef.current.contains(e.target)) {
        setModelEditorOpen(false);
      }
      if (graphicsOpen && graphicsWrapperRef.current && !graphicsWrapperRef.current.contains(e.target)) {
        setGraphicsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [studioOpen, insightsOpen, modelEditorOpen, graphicsOpen, mobileMenuOpen]);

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

  const isStudioActive = ['recovery', 'quiz', 'flashcards', 'mindmap', 'studio', 'labs', 'lessons', 'voice_tutor'].includes(activeView);
  const isInsightsActive = ['research', 'analytics', 'eval', 'diagnostics'].includes(activeView);

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const key = isStudioActive
        ? 'studio'
        : isInsightsActive
          ? 'insights'
          : ['overview', 'documents', 'chat'].includes(activeView)
            ? activeView
            : null;
      const navEl = navBarRef.current;
      const targetEl = key ? navTabRefs.current[key] : null;
      if (navEl && targetEl) {
        const navRect = navEl.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        if (targetRect.width > 0) {
          setIndicatorStyle({
            left: Math.round((targetRect.left - navRect.left) * 10) / 10,
            width: Math.round(targetRect.width * 10) / 10,
            visible: true,
          });
          return;
        }
      }
      setIndicatorStyle((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };
    updateIndicator();
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', updateIndicator);
      return () => window.removeEventListener('resize', updateIndicator);
    }
    return undefined;
  }, [activeView, docCount, isInsightsActive, isStudioActive]);

  const navigateStudioItem = (item) => {
    setStudioOpen(false);
    setMobileMenuOpen(false);
    if (item.view === 'studio' && onSelectStudioView) {
      onSelectStudioView(item.studioTab || 'tutor');
    } else {
      onSelectView(item.id);
    }
  };

  return (
    <header className="floating-topbar">
      <div className="floating-topbar-inner">
        {/* Left: Minimal Brand + Live Doc Status */}
        <div className="topbar-left">
          <button
            ref={mobileToggleRef}
            type="button"
            className="icon-pill-btn mobile-nav-trigger"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-expanded={mobileMenuOpen}
            aria-label="Open navigation menu"
          >
            <Menu size={18} />
          </button>

          <button
            type="button"
            className="brand-lockup-btn brand-mark-wobble"
            onClick={onOpenLanding}
            aria-label="View Workshop AI landing tour"
            title="View Workshop AI landing tour"
          >
            <WorkshopLogo size={32} />
          </button>

          <div
            className={`status-pill ${activeDoc ? 'status-ready' : 'status-empty'} ${isUploading ? 'status-loading' : ''}`}
            data-testid="document-status-pill"
          >
            {isUploading ? (
              <>
                <Loader2 size={13} className="spin" />
                <span>Indexing…</span>
              </>
            ) : activeDoc ? (
              <>
                <span className="status-livedot" aria-hidden="true" />
                <CheckCircle2 size={13} className="status-icon" />
                <span className="status-filename" title={activeDoc.filename}>
                  {activeDoc.filename}
                </span>
                <span className="visually-hidden"> Ready for questions</span>
              </>
            ) : (
              <span className="status-empty-text">No handout</span>
            )}
          </div>
        </div>

        {/* Center: Floating Soft Gray Pill Navigation with Live Sliding Indicator */}
        <nav
          ref={navBarRef}
          className={`floating-pill-nav ${indicatorStyle.visible ? 'has-indicator' : ''}`}
          aria-label="Primary navigation"
        >
          <span
            className={`nav-sliding-indicator ${indicatorStyle.visible ? 'visible' : ''}`}
            style={{
              width: `${indicatorStyle.width}px`,
              transform: `translateX(${indicatorStyle.left}px)`,
            }}
            aria-hidden="true"
          />
          <button
            ref={(el) => { navTabRefs.current.overview = el; }}
            type="button"
            className={`nav-pill-btn sidebar-nav-item ${activeView === 'overview' ? 'active' : ''}`}
            onClick={() => onSelectView('overview')}
            aria-current={activeView === 'overview' ? 'page' : undefined}
          >
            <Compass size={15} />
            <span>Overview</span>
          </button>

          <button
            ref={(el) => { navTabRefs.current.documents = el; }}
            type="button"
            className={`nav-pill-btn sidebar-nav-item ${activeView === 'documents' ? 'active' : ''}`}
            onClick={() => onSelectView('documents')}
            aria-current={activeView === 'documents' ? 'page' : undefined}
          >
            <FolderOpen size={15} />
            <span>Documents</span>
            {docCount > 0 && <span className="nav-pill-badge">{docCount}</span>}
          </button>

          <button
            ref={(el) => { navTabRefs.current.chat = el; }}
            type="button"
            className={`nav-pill-btn sidebar-nav-item ${activeView === 'chat' ? 'active' : ''}`}
            onClick={() => onSelectView('chat')}
            aria-current={activeView === 'chat' ? 'page' : undefined}
          >
            <MessageSquareText size={15} />
            <span>AI Chat</span>
          </button>

          <div className="nav-dropdown-wrap" ref={studioWrapperRef}>
            <button
              ref={(el) => { navTabRefs.current.studio = el; }}
              type="button"
              className={`nav-pill-btn ${isStudioActive ? 'active' : ''}`}
              onClick={() => {
                setInsightsOpen(false);
                setStudioOpen((o) => !o);
              }}
              aria-expanded={studioOpen}
              aria-haspopup="menu"
            >
              <GraduationCap size={15} />
              <span>Learning Studio</span>
              <ChevronDown size={13} className={`chev-rot ${studioOpen ? 'open' : ''}`} />
            </button>

            {studioOpen && (
              <div className="nav-dropdown-menu" role="menu" aria-label="Learning Studio modules">
                {studioItems.map((item, sIdx) => {
                  const Icon = item.icon;
                  const active =
                    item.view === 'studio'
                      ? activeView === 'studio' && studioSubTab === item.studioTab
                      : activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      style={{ '--i': sIdx }}
                      className={`dropdown-item-btn studio-stagger-item ${active ? 'active' : ''}`}
                      onClick={() => navigateStudioItem(item)}
                    >
                      <span className={`dropdown-accent-dot dot-${item.accent}`} aria-hidden="true">
                        <Icon size={14} />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="nav-dropdown-wrap" ref={insightsWrapperRef}>
            <button
              ref={(el) => { navTabRefs.current.insights = el; }}
              type="button"
              className={`nav-pill-btn ${isInsightsActive ? 'active' : ''}`}
              onClick={() => {
                setStudioOpen(false);
                setInsightsOpen((o) => !o);
              }}
              aria-expanded={insightsOpen}
              aria-haspopup="menu"
            >
              <BarChart3 size={15} />
              <span>Insights</span>
              <ChevronDown size={13} className={`chev-rot ${insightsOpen ? 'open' : ''}`} />
            </button>

            {insightsOpen && (
              <div className="nav-dropdown-menu" role="menu" aria-label="Insights modules">
                {insightsItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      className={`dropdown-item-btn ${active ? 'active' : ''}`}
                      onClick={() => {
                        setInsightsOpen(false);
                        onSelectView(item.id);
                      }}
                    >
                      <Icon size={15} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right: Genuine Document Upload, Paste, Theme & Model Settings */}
        <div className="topbar-right">
          {groqKeyConfigured === false && (
            <span
              className="key-warning-pill"
              title="Set GROQ_API_KEY in backend .env to enable live answer generation"
            >
              <AlertTriangle size={13} />
              <span className="hide-compact">Key missing</span>
            </span>
          )}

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
            className="btn btn-primary btn-pill-cta"
            onClick={() => fileInputRef.current?.click()}
            disabled={isUploading}
            aria-label={activeDoc ? 'Replace active handout' : 'Upload PDF or TXT handout'}
            title={activeDoc ? 'Replace active handout' : 'Upload PDF or TXT handout'}
          >
            <Upload size={14} />
            <span className="upload-btn-label">{activeDoc ? 'Replace' : 'Upload'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-pill-soft topbar-paste-btn"
            onClick={onOpenPasteModal}
            disabled={isUploading}
            aria-label="Paste Notes"
            title="Paste workshop notes"
          >
            <ClipboardPaste size={14} />
            <span className="hide-compact-label">Paste Notes</span>
          </button>

          <button
            type="button"
            className="icon-pill-btn cmd-k-trigger"
            onClick={() => onOpenCommandPalette?.()}
            aria-label="Open command palette"
            title="Command Palette (Ctrl+K)"
            data-testid="command-palette-trigger"
          >
            <Search size={14} />
          </button>

          <button
            type="button"
            className="icon-pill-btn theme-toggle-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <span key={theme} className="theme-icon-swap">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </span>
          </button>

          <div className="model-wrapper" ref={graphicsWrapperRef}>
            <button
              type="button"
              className="icon-pill-btn graphics-pill-btn"
              onClick={() => setGraphicsOpen((o) => !o)}
              aria-label={`Graphics quality: ${effectiveMode}`}
              title={`Graphics quality: ${graphicsMode}${reducedMotion ? ' (Reduced motion active)' : ''}`}
              data-testid="graphics-mode-trigger"
            >
              <SlidersHorizontal size={15} />
            </button>

            {graphicsOpen && (
              <div className="model-popover graphics-popover" role="menu" aria-label="Graphics quality mode">
                <span className="popover-label">Spatial Graphics Quality</span>
                {reducedMotion && (
                  <p className="muted-sm" style={{ margin: '2px 0 6px', fontSize: '0.76rem' }}>
                    OS reduced-motion is enabled; continuous effects paused.
                  </p>
                )}
                {GRAPHICS_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="menuitemradio"
                    aria-checked={graphicsMode === m}
                    className={`dropdown-item-btn ${graphicsMode === m ? 'active' : ''}`}
                    onClick={() => {
                      setGraphicsMode(m);
                      setGraphicsOpen(false);
                    }}
                    data-testid={`graphics-mode-${m}`}
                  >
                    <span style={{ textTransform: 'capitalize' }}>{m}</span>
                    <small className="muted-sm" style={{ marginLeft: 'auto' }}>
                      {m === 'essential' ? 'Static' : m === 'balanced' ? 'CSS 3D' : 'Full 3D'}
                    </small>
                  </button>
                ))}
                <div className="popover-divider" />
                <span className="popover-label">OMEGA GPU Tier ({measuredFps} FPS)</span>
                <div className="quality-tiers-row">
                  {OMEGA_QUALITY_TIERS.map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      className={`quality-tier-btn ${qualityTier === tier ? 'active' : ''}`}
                      onClick={() => {
                        setQualityTier(tier);
                        setGraphicsOpen(false);
                      }}
                      data-testid={`quality-tier-${tier}`}
                    >
                      {tier.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {authUser ? (
            <div className="nav-auth-group">
              <span className="nav-student-badge" title={authUser.email}>
                <User size={13} />
                <span className="student-name-text">{authUser.display_name}</span>
              </span>
              <button
                type="button"
                className="icon-pill-btn signout-pill-btn"
                onClick={() => onSignOut?.()}
                aria-label="Sign out"
                title="Sign out"
                data-testid="nav-signout-btn"
              >
                <LogOut size={14} />
              </button>
            </div>
          ) : authAvailable && onOpenLogin ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm nav-signin-btn"
              onClick={onOpenLogin}
              data-testid="nav-signin-btn"
            >
              <LogIn size={14} />
              <span className="hide-md-label">Sign in</span>
            </button>
          ) : null}

          <div className="model-wrapper" ref={modelWrapperRef}>
            <button
              type="button"
              className="icon-pill-btn model-pill-btn"
              onClick={() => {
                setDraftModel(modelId);
                setModelEditorOpen((open) => !open);
              }}
              title="Configure Groq model ID"
              aria-label={`Active model ${modelId}`}
            >
              <Cpu size={15} />
              <span className="model-label-short">{modelId.split('/').pop()}</span>
            </button>

            {modelEditorOpen && (
              <form className="model-popover" onSubmit={handleSaveModel}>
                <label htmlFor="model-id-input" className="popover-label">
                  Groq Model ID
                </label>
                <input
                  id="model-id-input"
                  type="text"
                  list="groq-model-suggestions"
                  value={draftModel}
                  onChange={(e) => setDraftModel(e.target.value)}
                  placeholder={defaultModelId}
                  className="text-input"
                />
                <datalist id="groq-model-suggestions">
                  <option value={defaultModelId} />
                  {availableModels
                    .filter((m) => m && m !== defaultModelId && !m.startsWith('whisper-') && !m.includes('prompt-guard') && !m.includes('orpheus'))
                    .map((m) => (
                      <option key={m} value={m} />
                    ))}
                </datalist>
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

      {/* Tablet & Mobile Accessible Navigation Drawer */}
      {mobileMenuOpen && (
        <>
          <div
            className="mobile-nav-backdrop"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            className="mobile-nav-drawer open"
            data-mobile-open="true"
            aria-label="Mobile navigation menu"
          >
            <div className="mobile-drawer-head">
              <WorkshopLogo size={28} />
              <button
                type="button"
                className="icon-pill-btn"
                onClick={() => {
                  setMobileMenuOpen(false);
                  mobileToggleRef.current?.focus();
                }}
                aria-label="Close navigation menu"
              >
                <X size={17} />
              </button>
            </div>

            <div className="mobile-drawer-grid">
              <div className="mobile-drawer-group">
                <span className="mobile-group-label">Core Workspace</span>
                <button
                  type="button"
                  className={`mobile-nav-btn ${activeView === 'overview' ? 'active' : ''}`}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSelectView('overview');
                  }}
                >
                  <Compass size={16} />
                  <span>Overview</span>
                </button>
                <button
                  type="button"
                  className={`mobile-nav-btn ${activeView === 'documents' ? 'active' : ''}`}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSelectView('documents');
                  }}
                >
                  <FolderOpen size={16} />
                  <span>Documents ({docCount})</span>
                </button>
                <button
                  type="button"
                  className={`mobile-nav-btn ${activeView === 'chat' ? 'active' : ''}`}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSelectView('chat');
                  }}
                >
                  <MessageSquareText size={16} />
                  <span>AI Chat</span>
                </button>
                <button
                  type="button"
                  className={`mobile-nav-btn ${activeView === 'landing' ? 'active' : ''}`}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenLanding();
                  }}
                >
                  <BookOpen size={16} />
                  <span>About Workshop AI</span>
                </button>
              </div>

              <div className="mobile-drawer-group">
                <span className="mobile-group-label">Learning Studio</span>
                {studioItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`mobile-nav-btn ${activeView === (item.view || item.id) ? 'active' : ''}`}
                      onClick={() => navigateStudioItem(item)}
                    >
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mobile-drawer-group">
                <span className="mobile-group-label">Insights</span>
                {insightsItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`mobile-nav-btn ${activeView === item.id ? 'active' : ''}`}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        onSelectView(item.id);
                      }}
                    >
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                {authUser ? (
                  <button
                    type="button"
                    className="mobile-nav-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSignOut?.();
                    }}
                  >
                    <LogOut size={16} />
                    <span>Sign out ({authUser.display_name})</span>
                  </button>
                ) : authAvailable && onOpenLogin ? (
                  <button
                    type="button"
                    className="mobile-nav-btn"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenLogin();
                    }}
                  >
                    <LogIn size={16} />
                    <span>Student Sign in</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        </>
      )}
    </header>
  );
}
