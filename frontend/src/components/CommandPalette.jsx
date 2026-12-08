import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MotionModal } from './motion/MotionEngine';
import {
  Activity,
  AudioLines,
  BarChart3,
  BookMarked,
  BookOpen,
  BrainCircuit,
  Compass,
  Cpu,
  FileText,
  FlaskConical,
  FolderOpen,
  GitBranch,
  Globe2,
  GraduationCap,
  Layers,
  MessageSquareText,
  Moon,
  Radio,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Trophy,
  Upload,
  X,
} from 'lucide-react';

export default function CommandPalette({
  open,
  onClose,
  documents = [],
  conversations = [],
  features = {},
  theme = 'light',
  onSelectView,
  onSelectStudioTab,
  onLoadConversation,
  onToggleTheme,
  onTriggerUpload,
  onOpenPasteModal,
}) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo(() => {
    const navItems = [
      { id: 'nav-explorer', group: 'Navigate', label: '3D Knowledge Explorer', hint: 'Interactive Fibonacci 3D sphere & flat grid archive', icon: Compass, run: () => onSelectView('explorer') },
      { id: 'nav-overview', group: 'Navigate', label: 'Overview Dashboard', hint: 'Workspace telemetry & quick start', icon: Compass, run: () => onSelectView('overview') },
      { id: 'nav-chat', group: 'Navigate', label: 'AI Chat & Evidence Explorer', hint: 'Ask grounded questions in 10 modes', icon: MessageSquareText, run: () => onSelectView('chat') },
      { id: 'nav-voice-tutor', group: 'Navigate', label: 'Live Voice Tutor Room', hint: 'Real-time 3D Orb + Whisper + TTS tutoring', icon: AudioLines, run: () => onSelectView('voice_tutor') },
      { id: 'nav-lessons', group: 'Learning Studio', label: 'Audio-Visual Lessons Studio', hint: 'Synchronized diagrams + voice narration', icon: Sparkles, run: () => onSelectView('lessons') },
      { id: 'nav-docs', group: 'Navigate', label: 'Document Library', hint: 'Manage PDFs, TXT & multi-doc scope', icon: FolderOpen, run: () => onSelectView('documents') },
      { id: 'nav-recovery', group: 'Learning Studio', label: 'Workshop Recovery', hint: '5–60 min structured catch-up plans', icon: GraduationCap, run: () => onSelectView('recovery') },
      { id: 'nav-quiz', group: 'Learning Studio', label: 'Quiz Lab', hint: 'Deterministic & AI-graded quizzes', icon: BrainCircuit, run: () => onSelectView('quiz') },
      { id: 'nav-flashcards', group: 'Learning Studio', label: 'Flashcards (SM-2)', hint: 'Spaced repetition active recall', icon: Layers, run: () => onSelectView('flashcards') },
      { id: 'nav-mindmap', group: 'Learning Studio', label: 'Mind Maps', hint: 'Visual concept graph & evidence', icon: GitBranch, run: () => onSelectView('mindmap') },
      { id: 'nav-tutor', group: 'Learning Studio', label: 'AI Tutor', hint: 'Beginner, Socratic & code tutoring', icon: BookOpen, run: () => onSelectStudioTab?.('tutor') },
      { id: 'nav-exam-coach', group: 'Learning Studio', label: 'Exam Coach & Viva Prep', hint: '5-mark, 10-mark answers & rubric evaluator', icon: Trophy, run: () => onSelectStudioTab?.('exam') },
      { id: 'nav-podcast', group: 'Learning Studio', label: 'Audio Briefing Studio', hint: 'Narrated podcast script from notes', icon: Radio, run: () => onSelectStudioTab?.('podcast') },
      { id: 'nav-notes', group: 'Learning Studio', label: 'Study Notes Generator', hint: 'One-page printable revision guide', icon: BookMarked, run: () => onSelectStudioTab?.('notes') },
      ...(features.concept_labs !== false
        ? [{ id: 'nav-labs', group: 'Interactive Tools', label: 'Interactive Concept Labs', hint: 'Subnetting, Linear Regression dropna & BFS/DFS stepper', icon: FlaskConical, run: () => onSelectView('labs') }]
        : []),
      ...(features.public_research !== false
        ? [{ id: 'nav-research', group: 'Interactive Tools', label: 'Academic Research & Glossary Explorer', hint: 'Crossref, OpenAlex, arXiv & Open Library search', icon: Globe2, run: () => onSelectView('research') }]
        : []),
      { id: 'nav-analytics', group: 'Insights', label: 'Learning Analytics', hint: 'Topic accuracy & rule-explained recommendations', icon: BarChart3, run: () => onSelectView('analytics') },
      { id: 'nav-eval', group: 'Insights', label: 'RAG Evaluation Lab', hint: '54-case Recall@K & MRR benchmark', icon: Cpu, run: () => onSelectView('eval') },
      { id: 'nav-diag', group: 'Insights', label: 'API Diagnostics Console', hint: 'Groq auth telemetry, circuit breaker & rate limits', icon: Activity, run: () => onSelectView('diagnostics') },
      { id: 'nav-settings', group: 'Insights', label: 'Workspace Settings & Graphics Quality', hint: 'Theme, rendering fidelity, 3D tier & Groq model ID', icon: Settings2, run: () => onSelectView('settings') },
    ];

    const docItems = documents.slice(0, 8).map((doc) => ({
      id: `doc-${doc.doc_id}`,
      group: 'Handouts',
      label: doc.filename,
      hint: `v${doc.version || 1} · ${doc.passage_count} passages`,
      icon: FileText,
      run: () => onSelectView('documents'),
    }));

    const threadItems = conversations.slice(0, 6).map((c) => ({
      id: `conv-${c.conv_id}`,
      group: 'Saved Threads',
      label: c.title,
      hint: `${c.message_count} messages`,
      icon: MessageSquareText,
      run: () => {
        onLoadConversation?.(c.conv_id);
        onSelectView('chat');
      },
    }));

    const actionItems = [
      {
        id: 'act-theme',
        group: 'Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: 'Toggle workspace color theme',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => onToggleTheme?.(),
      },
      {
        id: 'act-upload',
        group: 'Actions',
        label: 'Upload PDF or TXT Handout',
        hint: 'Index a new workshop document',
        icon: Upload,
        run: () => onTriggerUpload?.(),
      },
      {
        id: 'act-paste',
        group: 'Actions',
        label: 'Paste Workshop Notes Directly',
        hint: 'Index copied handout text',
        icon: FileText,
        run: () => onOpenPasteModal?.(),
      },
    ];

    const all = [...navItems, ...docItems, ...threadItems, ...actionItems];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q)
    );
  }, [
    conversations,
    documents,
    features.concept_labs,
    features.public_research,
    onLoadConversation,
    onOpenPasteModal,
    onSelectStudioTab,
    onSelectView,
    onToggleTheme,
    onTriggerUpload,
    query,
    theme,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].run();
      onClose();
    }
  };

  return (
    <div
      className="modal-backdrop cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Universal Command Palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="command-palette"
    >
      <MotionModal className="cmd-palette-card retro-glass retro-glass--dialog" onKeyDown={handleKeyDown}>
        <div className="cmd-search-bar">
          <Search size={16} />
          <input
            ref={inputRef}
            type="text"
            className="cmd-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to view, document, lab, diagnostic tool, or action..."
            aria-label="Command palette search"
            data-testid="command-palette-input"
          />
          <button type="button" className="icon-pill-btn" onClick={onClose} aria-label="Close command palette">
            <X size={15} />
          </button>
        </div>

        <div className="cmd-results-list" role="listbox">
          {items.length === 0 ? (
            <div className="cmd-empty">No matching commands for &ldquo;{query}&rdquo;.</div>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`cmd-result-row ${active ? 'active' : ''}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                >
                  <span className="cmd-row-icon">
                    <Icon size={15} />
                  </span>
                  <span className="cmd-row-body">
                    <strong>{item.label}</strong>
                    <small>{item.hint}</small>
                  </span>
                  <span className="mini-badge">{item.group}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="cmd-footer-hints">
          <span>↑↓ Navigate</span>
          <span>Enter Open</span>
          <span>Esc Close</span>
        </div>
      </MotionModal>
    </div>
  );
}
