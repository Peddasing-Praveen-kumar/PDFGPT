import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  AudioLines,
  BarChart3,
  BookMarked,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronRight,
  ClipboardPaste,
  Compass,
  Cpu,
  FlaskConical,
  FolderOpen,
  GitBranch,
  Globe2,
  GraduationCap,
  Layers,
  LayoutGrid,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Upload,
  User,
  X,
} from 'lucide-react';
import WorkshopLogo from './WorkshopLogo';
import LiquidWaveButton from '../retro/LiquidWaveButton';
import { cn } from '../../lib/utils';
import { DoodleButton, PaperGlassButton, PaperGlassSearch, Sticker } from '../ui/PaperGlass';
import {
  GRAPHICS_MODES,
  MotionIcon,
  MotionModal,
  MotionNavIndicator,
  OMEGA_QUALITY_TIERS,
  useMotionPreferences,
} from '../motion/MotionEngine';

const BASE_STUDIO_ITEMS = [
  { id: 'studio_hub', label: 'All Learning Studio', icon: Sparkles, accent: 'sage' },
  { id: 'voice_tutor', label: 'Live Voice Tutor', icon: AudioLines, accent: 'sage' },
  { id: 'lessons', label: 'Visual Lessons', icon: Sparkles, accent: 'lavender' },
  { id: 'recovery', label: 'Workshop Recovery', icon: GraduationCap, accent: 'sand' },
  { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit, accent: 'peach' },
  { id: 'flashcards', label: 'Flashcards', icon: Layers, accent: 'rose' },
  { id: 'mindmap', label: 'Mind Maps', icon: GitBranch, accent: 'blue' },
  { id: 'studio-tutor', view: 'studio', studioTab: 'tutor', label: 'AI Tutor & Exam Coach', icon: BookOpen, accent: 'sage' },
  { id: 'studio-notes', view: 'studio', studioTab: 'notes', label: 'Study Notes', icon: BookMarked, accent: 'sand' },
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
  documents = [],
  conversations = [],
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
          { id: 'labs', label: 'Concept Labs', icon: FlaskConical, accent: 'blue' },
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
  const graphicsWrapperRef = useRef(null);
  const mobileToggleRef = useRef(null);

  const [railExpanded, setRailExpanded] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [modelEditorOpen, setModelEditorOpen] = useState(false);
  const [graphicsOpen, setGraphicsOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [draftModel, setDraftModel] = useState(modelId);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchIdx, setSearchIdx] = useState(0);
  const searchWrapRef = useRef(null);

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
    const anyOpen = studioOpen || insightsOpen || modelEditorOpen || graphicsOpen || mobileMenuOpen || searchOpen;
    if (!anyOpen) return undefined;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setStudioOpen(false);
        setInsightsOpen(false);
        setModelEditorOpen(false);
        setGraphicsOpen(false);
        setSearchOpen(false);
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
      if (searchOpen && searchWrapRef.current && !searchWrapRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleOutside);
    };
  }, [studioOpen, insightsOpen, modelEditorOpen, graphicsOpen, mobileMenuOpen, searchOpen]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (file) onUploadFile(file);
    event.target.value = '';
  };

  const handleSaveModel = (e) => {
    e.preventDefault();
    const trimmed = draftModel.trim();
    onModelChange(trimmed || defaultModelId);
    setModelEditorOpen(false);
  };

  const isStudioActive = [
    'studio_hub',
    'recovery',
    'quiz',
    'flashcards',
    'mindmap',
    'studio',
    'labs',
    'lessons',
    'voice_tutor',
  ].includes(activeView);
  const isInsightsActive = ['research', 'analytics', 'eval', 'diagnostics'].includes(activeView);

  const navigateStudioItem = (item) => {
    setStudioOpen(false);
    setMobileMenuOpen(false);
    if (item.view === 'studio' && onSelectStudioView) {
      onSelectStudioView(item.studioTab || 'tutor');
    } else {
      onSelectView(item.id);
    }
  };

  const handleSelectNav = (view) => {
    setStudioOpen(false);
    setInsightsOpen(false);
    setMobileMenuOpen(false);
    onSelectView(view);
  };

  return (
    <>
      {/* Desktop Floating Dark Graphite Vertical Navigation Rail */}
      <aside
        className={`haven-rail-col ember-graphite-rail ${railExpanded ? 'expanded' : ''}`}
        aria-label="Primary vertical navigation"
      >
        {/* Top Paper Glass Mark + Expand Toggle */}
        <div className="haven-rail-brand-row relative">
          <button
            type="button"
            className="haven-brand-btn flex items-center gap-2.5"
            onClick={onOpenLanding}
            aria-label="View Workshop AI landing tour"
            title="View Workshop AI landing tour"
          >
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-[2.5px] border-black bg-[#FACC15] shadow-[2px_2px_0px_#000]">
              <Sparkles className="h-4 w-4 text-black fill-white" />
            </span>
            {railExpanded && (
              <span className="font-[Fredoka] text-xl font-bold tracking-tight text-black dark:text-white leading-none">
                workshop<span className="text-[#FF7918]">.</span>
              </span>
            )}
          </button>

          {railExpanded && (
            <Sticker className="h-5 px-2 -top-2 right-8 bg-[#F472B6] text-[10px] font-bold text-black rotate-6" rotate={6}>
              NOTES
            </Sticker>
          )}

          <button
            type="button"
            className="haven-rail-expand-btn"
            onClick={() => setRailExpanded((e) => !e)}
            aria-label={railExpanded ? 'Collapse navigation rail' : 'Expand navigation rail'}
            aria-expanded={railExpanded}
            title={railExpanded ? 'Collapse sidebar' : 'Expand sidebar with labels'}
          >
            {railExpanded ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
          </button>
        </div>

        {/* Main Floating Paper Glass DoodleButton Dock */}
        <nav className="haven-vertical-rail" aria-label="Workspace views">
          <DoodleButton
            active={activeView === 'overview'}
            icon={LayoutGrid}
            className={cn(
              'haven-rail-item sidebar-nav-item',
              activeView === 'overview' && 'active',
              !railExpanded && 'w-11 justify-center px-0',
              railExpanded && 'w-full justify-start',
            )}
            onClick={() => handleSelectNav('overview')}
            aria-label="Overview"
            title="Overview Dashboard"
            aria-current={activeView === 'overview' ? 'page' : undefined}
          >
            <span className={railExpanded ? 'haven-rail-label' : 'visually-hidden'}>Overview</span>
          </DoodleButton>

          <DoodleButton
            active={activeView === 'explorer'}
            icon={Compass}
            className={cn(
              'haven-rail-item sidebar-nav-item',
              activeView === 'explorer' && 'active',
              !railExpanded && 'w-11 justify-center px-0',
              railExpanded && 'w-full justify-start',
            )}
            onClick={() => handleSelectNav('explorer')}
            aria-label="Knowledge Explorer"
            title="3D Knowledge Archive & Fibonacci Sphere"
            aria-current={activeView === 'explorer' ? 'page' : undefined}
            data-testid="nav-explorer-btn"
          >
            <span className={railExpanded ? 'haven-rail-label' : 'visually-hidden'}>Knowledge Explorer</span>
          </DoodleButton>

          <DoodleButton
            active={activeView === 'documents'}
            icon={FolderOpen}
            className={cn(
              'haven-rail-item sidebar-nav-item relative',
              activeView === 'documents' && 'active',
              !railExpanded && 'w-11 justify-center px-0',
              railExpanded && 'w-full justify-start',
            )}
            onClick={() => handleSelectNav('documents')}
            aria-label={docCount > 0 ? `Documents (${docCount})` : 'Documents'}
            title={`Document Library (${docCount})`}
            aria-current={activeView === 'documents' ? 'page' : undefined}
            badge={
              docCount > 0 ? (
                !railExpanded ? (
                  <span className="haven-rail-count" aria-hidden="true">{docCount}</span>
                ) : (
                  <span className="nav-pill-badge">{docCount}</span>
                )
              ) : null
            }
          >
            <span className={railExpanded ? 'haven-rail-label' : 'visually-hidden'}>Documents</span>
          </DoodleButton>

          <DoodleButton
            active={activeView === 'chat'}
            icon={MessageSquareText}
            className={cn(
              'haven-rail-item sidebar-nav-item',
              activeView === 'chat' && 'active',
              !railExpanded && 'w-11 justify-center px-0',
              railExpanded && 'w-full justify-start',
            )}
            onClick={() => handleSelectNav('chat')}
            aria-label="AI Chat"
            title="AI Chat & Evidence Explorer"
            aria-current={activeView === 'chat' ? 'page' : undefined}
          >
            <span className={railExpanded ? 'haven-rail-label' : 'visually-hidden'}>AI Chat</span>
          </DoodleButton>

          <div className="haven-rail-popover-wrap" ref={studioWrapperRef}>
            <DoodleButton
              active={isStudioActive}
              icon={GraduationCap}
              className={cn(
                'haven-rail-item',
                isStudioActive && 'active',
                !railExpanded && 'w-11 justify-center px-0',
                railExpanded && 'w-full justify-start',
              )}
              onClick={() => {
                setInsightsOpen(false);
                setStudioOpen((o) => !o);
              }}
              aria-label="Learning Studio"
              title="Learning Studio modules"
              aria-expanded={studioOpen}
              aria-haspopup="menu"
              badge={railExpanded ? <ChevronRight size={14} className="haven-rail-chev ml-auto" /> : null}
            >
              {railExpanded && <span className="haven-rail-label">Learning Studio</span>}
            </DoodleButton>

            {studioOpen && (
              <div className="haven-rail-menu retro-glass retro-glass--menu motion-modal-pop" role="menu" aria-label="Learning Studio modules">
                <div className="haven-menu-caption font-sketch text-sm">Learning Studio</div>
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
                        <Icon size={14} strokeWidth={2} />
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="haven-rail-popover-wrap" ref={insightsWrapperRef}>
            <DoodleButton
              active={isInsightsActive}
              icon={BarChart3}
              className={cn(
                'haven-rail-item',
                isInsightsActive && 'active',
                !railExpanded && 'w-11 justify-center px-0',
                railExpanded && 'w-full justify-start',
              )}
              onClick={() => {
                setStudioOpen(false);
                setInsightsOpen((o) => !o);
              }}
              aria-label="Insights"
              title="Insights, Analytics & RAG Eval"
              aria-expanded={insightsOpen}
              aria-haspopup="menu"
              badge={railExpanded ? <ChevronRight size={14} className="haven-rail-chev ml-auto" /> : null}
            >
              {railExpanded && <span className="haven-rail-label">Insights</span>}
            </DoodleButton>

            {insightsOpen && (
              <div className="haven-rail-menu retro-glass retro-glass--menu motion-modal-pop" role="menu" aria-label="Insights modules">
                <div className="haven-menu-caption font-sketch text-sm">Insights &amp; Telemetry</div>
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
                      <Icon size={15} strokeWidth={2} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Bottom Settings & Student Account Dock */}
        <div className="haven-rail-footer">
          <div className="haven-rail-popover-wrap" ref={graphicsWrapperRef}>
            <button
              type="button"
              className="haven-rail-item haven-rail-utility-btn"
              onClick={() => {
                setModelEditorOpen(false);
                setGraphicsOpen((o) => !o);
              }}
              aria-label={`Settings & Graphics quality: ${effectiveMode}`}
              title={`Graphics & Motion (${graphicsMode})`}
              data-testid="graphics-mode-trigger"
            >
              <span className="haven-rail-icon-box">
                <Settings2 size={17} strokeWidth={1.65} />
              </span>
              {railExpanded && <span className="haven-rail-label">Settings</span>}
            </button>

            {graphicsOpen && (
              <MotionModal className="haven-rail-menu haven-settings-popover retro-glass retro-glass--menu" role="menu" aria-label="Graphics quality mode">
                <span className="retro-glass-bevel" aria-hidden="true" />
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
                    <span style={{ textTransform: 'capitalize' }}>
                      {m === 'immersive' ? 'Cinematic MAX' : m}
                    </span>
                    <small className="muted-sm" style={{ marginLeft: 'auto' }}>
                      {m === 'essential' ? 'Static' : m === 'balanced' ? 'Balanced 3D' : 'Full Optical'}
                    </small>
                  </button>
                ))}
                <div className="popover-divider" />
                <span className="popover-label">3D Tier ({measuredFps} FPS)</span>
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
              </MotionModal>
            )}
          </div>

          <div className="haven-rail-popover-wrap" ref={modelWrapperRef}>
            <button
              type="button"
              className="haven-rail-item haven-rail-utility-btn"
              onClick={() => {
                setGraphicsOpen(false);
                setDraftModel(modelId);
                setModelEditorOpen((open) => !open);
              }}
              title="Configure Groq model ID"
              aria-label={`Active model ${modelId}`}
            >
              <span className="haven-rail-icon-box">
                <Cpu size={17} strokeWidth={1.65} />
              </span>
              {railExpanded && <span className="haven-rail-label">{modelId.split('/').pop()}</span>}
            </button>

            {modelEditorOpen && (
              <form className="haven-rail-menu haven-model-popover retro-glass retro-glass--menu motion-modal-pop" onSubmit={handleSaveModel}>
                <span className="retro-glass-bevel" aria-hidden="true" />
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
                  {availableModels.map((m) => {
                    const modelVal = typeof m === 'string' ? m : m?.id;
                    const modelLabel = typeof m === 'string' ? m : (m?.label || m?.id);
                    if (!modelVal || modelVal === defaultModelId) return null;
                    return (
                      <option key={modelVal} value={modelVal}>
                        {modelLabel}
                      </option>
                    );
                  })}
                </datalist>
                <div className="popover-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setDraftModel(defaultModelId)}
                  >
                    Default
                  </button>
                  <PaperGlassButton type="submit" variant="primary" size="sm">
                    Apply
                  </PaperGlassButton>
                </div>
              </form>
            )}
          </div>

          <button
            type="button"
            className="haven-rail-item haven-rail-utility-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <span className="haven-rail-icon-box">
              <MotionIcon iconKey={theme === 'dark' ? 'sun' : 'moon'}>
                {theme === 'dark' ? <Sun size={17} strokeWidth={1.65} /> : <Moon size={17} strokeWidth={1.65} />}
              </MotionIcon>
            </span>
            {railExpanded && (
              <span className="haven-rail-label">{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
            )}
          </button>

          {authUser ? (
            <button
              type="button"
              className="haven-rail-item haven-rail-utility-btn"
              onClick={() => onSignOut?.()}
              aria-label="Sign out"
              title={`Signed in as ${authUser.display_name} — Click to sign out`}
              data-testid="nav-signout-btn"
            >
              <span className="haven-rail-icon-box">
                <LogOut size={17} strokeWidth={1.65} />
              </span>
              {railExpanded && <span className="haven-rail-label">Sign out ({authUser.display_name})</span>}
            </button>
          ) : authAvailable && onOpenLogin ? (
            <button
              type="button"
              className="haven-rail-item haven-rail-utility-btn"
              onClick={onOpenLogin}
              aria-label="Sign in"
              title="Student sign in"
              data-testid="nav-signin-btn"
            >
              <span className="haven-rail-icon-box">
                <LogIn size={17} strokeWidth={1.65} />
              </span>
              {railExpanded && <span className="haven-rail-label">Sign in</span>}
            </button>
          ) : null}
        </div>
      </aside>

      {/* Floating Liquid-Glass StudioToolbar */}
      <header className="haven-top-utility retro-studio-toolbar retro-glass" data-testid="studio-toolbar">
        <div className="haven-utility-left">
          <button
            ref={mobileToggleRef}
            type="button"
            className="icon-pill-btn mobile-nav-trigger retro-glass-icon-btn"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-expanded={mobileMenuOpen}
            aria-label="Open navigation menu"
          >
            <Menu size={18} />
          </button>

          <button
            type="button"
            className="retro-toolbar-brand-btn flex items-center gap-2"
            onClick={() => handleSelectNav('studio_hub')}
            title="Open Studio Hub"
            aria-label="Open Studio Hub"
          >
            <span aria-hidden="true" className="font-[Fredoka] text-lg font-bold tracking-tight text-black dark:text-white">
              workshop<span className="text-[#FF7918]">.</span>
            </span>
          </button>

          <div
            className={`status-pill retro-status-pill ${activeDoc ? 'status-ready' : 'status-empty'} ${isUploading ? 'status-loading' : ''}`}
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
              <span className="status-empty-text">No handout loaded</span>
            )}
          </div>

          {groqKeyConfigured === false && (
            <span
              className="key-warning-pill"
              title="Set GROQ_API_KEY in backend .env to enable live answer generation"
            >
              <AlertTriangle size={13} />
              <span className="hide-compact">Key missing</span>
            </span>
          )}
        </div>

        <div className="haven-utility-right">
          {(() => {
            const q = searchQuery.trim().toLowerCase();
            const searchCandidates = [
              { id: 'v-explorer', group: 'View', label: 'Knowledge Explorer', action: () => handleSelectNav('explorer') },
              { id: 'v-overview', group: 'View', label: 'Overview Dashboard', action: () => handleSelectNav('overview') },
              { id: 'v-chat', group: 'View', label: 'AI Chat & Evidence', action: () => handleSelectNav('chat') },
              { id: 'v-docs', group: 'View', label: 'Document Library', action: () => handleSelectNav('documents') },
              ...studioItems.map((s) => ({
                id: `st-${s.id}`,
                group: 'Studio',
                label: s.label,
                action: () => navigateStudioItem(s),
              })),
              ...insightsItems.map((i) => ({
                id: `in-${i.id}`,
                group: 'Insights',
                label: i.label,
                action: () => handleSelectNav(i.id),
              })),
              ...(Array.isArray(documents) ? documents.slice(0, 6) : []).map((d) => ({
                id: `dc-${d.doc_id}`,
                group: 'Handout',
                label: d.filename,
                action: () => handleSelectNav('documents'),
              })),
              ...(Array.isArray(conversations) ? conversations.slice(0, 4) : []).map((c) => ({
                id: `cv-${c.conv_id}`,
                group: 'Thread',
                label: c.title,
                action: () => handleSelectNav('chat'),
              })),
              ...(Array.isArray(activeDoc?.passages) ? activeDoc.passages.slice(0, 24) : [])
                .filter((p) => q && (p.excerpt || p.text || '').toLowerCase().includes(q))
                .slice(0, 3)
                .map((p) => ({
                  id: `pg-${p.chunk_id || p.citation_label}`,
                  group: `Source ${p.citation_label || 'p.'}`,
                  label: (p.excerpt || p.text || '').slice(0, 56),
                  action: () => handleSelectNav('chat'),
                })),
            ];
            const filteredResults = q
              ? searchCandidates
                  .filter(
                    (it) =>
                      it.label.toLowerCase().includes(q) ||
                      it.group.toLowerCase().includes(q),
                  )
                  .slice(0, 7)
              : searchCandidates.slice(0, 5);

            return (
              <div className="retro-live-search-wrap" ref={searchWrapRef}>
                <div className="haven-search-capsule retro-glass-search">
                  <span className="haven-search-circle-btn retro-search-icon-inline" aria-hidden="true">
                    <Search size={15} strokeWidth={2.5} />
                  </span>
                  <input
                    type="search"
                    className="retro-search-live-input"
                    value={searchQuery}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchOpen(true);
                      setSearchIdx(0);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setSearchOpen(false);
                        e.currentTarget.blur();
                      } else if (e.key === 'ArrowDown' && filteredResults.length) {
                        e.preventDefault();
                        setSearchIdx((prev) => (prev + 1) % filteredResults.length);
                      } else if (e.key === 'ArrowUp' && filteredResults.length) {
                        e.preventDefault();
                        setSearchIdx((prev) => (prev - 1 + filteredResults.length) % filteredResults.length);
                      } else if (e.key === 'Enter' && filteredResults[searchIdx]) {
                        e.preventDefault();
                        filteredResults[searchIdx].action();
                        setSearchOpen(false);
                        setSearchQuery('');
                      }
                    }}
                    placeholder="Search"
                    aria-label="Search workspace"
                    data-testid="toolbar-search-input"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="retro-search-clear-btn"
                      onClick={() => {
                        setSearchQuery('');
                        setSearchIdx(0);
                      }}
                      aria-label="Clear search"
                    >
                      <X size={12} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="retro-keycap retro-keycap-btn hide-compact"
                    onClick={() => {
                      setSearchOpen(false);
                      onOpenCommandPalette?.();
                    }}
                    aria-label="Search"
                    title="Open command palette (Ctrl+K)"
                    data-testid="command-palette-trigger"
                  >
                    ⌘K
                  </button>
                </div>

                {searchOpen && (
                  <div
                    className="retro-glass retro-glass--menu retro-live-search-panel motion-modal-pop"
                    role="listbox"
                    aria-label="Quick search results"
                    data-testid="toolbar-search-results"
                  >
                    {filteredResults.length === 0 ? (
                      <div className="retro-search-empty">No matches for &ldquo;{searchQuery}&rdquo;</div>
                    ) : (
                      filteredResults.map((res, rIdx) => (
                        <button
                          key={res.id}
                          type="button"
                          role="option"
                          aria-selected={rIdx === searchIdx}
                          className={`dropdown-item-btn retro-search-result-row ${
                            rIdx === searchIdx ? 'active' : ''
                          }`}
                          onMouseEnter={() => setSearchIdx(rIdx)}
                          onClick={() => {
                            res.action();
                            setSearchOpen(false);
                            setSearchQuery('');
                          }}
                        >
                          <span className="retro-search-result-label">{res.label}</span>
                          <span className="retro-search-result-group">{res.group}</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.txt,application/pdf,text/plain"
            onChange={handleFileChange}
            className="visually-hidden"
            aria-label="Upload PDF or TXT workshop notes"
            data-testid="header-file-input"
          />

          <LiquidWaveButton
            type="button"
            size="sm"
            enableReflection={false}
            disabled={isUploading}
            loading={isUploading}
            icon={<Upload size={14} />}
            initialLabel={activeDoc ? 'Replace' : 'Upload'}
            hoverLabel={activeDoc ? 'Replace File' : 'Upload File'}
            loadingLabel="Uploading..."
            onClick={() => fileInputRef.current?.click()}
            aria-label={activeDoc ? 'Replace active handout' : 'Upload PDF or TXT handout'}
            title={activeDoc ? 'Replace active handout' : 'Upload PDF or TXT handout'}
            data-testid="toolbar-upload-btn"
          />

          <PaperGlassButton
            type="button"
            size="sm"
            variant="secondary"
            className="topbar-paste-btn retro-glass-btn btn-sm"
            onClick={onOpenPasteModal}
            disabled={isUploading}
            icon={<ClipboardPaste size={14} />}
            aria-label="Paste Notes"
            title="Paste workshop notes"
          >
            <span className="hide-compact-label">Paste Notes</span>
          </PaperGlassButton>

          {authUser && (
            <span className="haven-user-chip retro-glass-chip hide-compact" title={authUser.email}>
              <User size={13} />
              <span>{authUser.display_name}</span>
            </span>
          )}
        </div>
      </header>

      {/* Mobile Compact Bottom Navigation Bar + Full Menu Drawer */}
      <nav className="haven-mobile-bottom-nav" aria-label="Mobile quick navigation">
        <button
          type="button"
          className={`mobile-tab-btn ${activeView === 'overview' ? 'active' : ''}`}
          aria-label="Mobile Overview"
          onClick={() => handleSelectNav('overview')}
        >
          <LayoutGrid size={17} />
          <span>Overview</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeView === 'documents' ? 'active' : ''}`}
          aria-label="Mobile Library"
          onClick={() => handleSelectNav('documents')}
        >
          <FolderOpen size={17} />
          <span>Docs</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${activeView === 'chat' ? 'active' : ''}`}
          aria-label="Mobile Chat"
          onClick={() => handleSelectNav('chat')}
        >
          <MessageSquareText size={17} />
          <span>AI Chat</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${isStudioActive ? 'active' : ''}`}
          aria-label="Mobile Studio"
          onClick={() => handleSelectNav('studio_hub')}
        >
          <GraduationCap size={17} />
          <span>Studio</span>
        </button>
        <button
          type="button"
          className={`mobile-tab-btn ${mobileMenuOpen ? 'active' : ''}`}
          aria-label="Mobile More Menu"
          onClick={() => setMobileMenuOpen((o) => !o)}
        >
          <Menu size={17} />
          <span>More</span>
        </button>
      </nav>

      {mobileMenuOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileMenuOpen(false);
              mobileToggleRef.current?.focus();
            }
          }}
        >
          <nav className="mobile-drawer" aria-label="Mobile full navigation">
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
                <X size={16} />
              </button>
            </div>
            <div className="mobile-drawer-group">
              <span className="drawer-section-label">Workspace</span>
              <button type="button" className={`drawer-item ${activeView === 'overview' ? 'active' : ''}`} onClick={() => handleSelectNav('overview')}>
                <LayoutGrid size={16} /> Overview
              </button>
              <button type="button" className={`drawer-item ${activeView === 'explorer' ? 'active' : ''}`} onClick={() => handleSelectNav('explorer')}>
                <Compass size={16} /> Knowledge Explorer
              </button>
              <button type="button" className={`drawer-item ${activeView === 'documents' ? 'active' : ''}`} onClick={() => handleSelectNav('documents')}>
                <FolderOpen size={16} /> Document Library ({docCount})
              </button>
              <button type="button" className={`drawer-item ${activeView === 'chat' ? 'active' : ''}`} onClick={() => handleSelectNav('chat')}>
                <MessageSquareText size={16} /> AI Chat
              </button>
              <button type="button" className="drawer-item" onClick={() => { setMobileMenuOpen(false); onOpenPasteModal?.(); }}>
                <ClipboardPaste size={16} /> Paste Notes
              </button>
            </div>
            <div className="mobile-drawer-group">
              <span className="drawer-section-label">Learning Studio</span>
              {studioItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} type="button" className="drawer-item" onClick={() => navigateStudioItem(item)}>
                    <Icon size={16} /> {item.label}
                  </button>
                );
              })}
            </div>
            <div className="mobile-drawer-group">
              <span className="drawer-section-label">Insights &amp; Account</span>
              {insightsItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button key={item.id} type="button" className="drawer-item" onClick={() => handleSelectNav(item.id)}>
                    <Icon size={16} /> {item.label}
                  </button>
                );
              })}
              <button type="button" className="drawer-item" onClick={onToggleTheme}>
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                {theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              </button>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
