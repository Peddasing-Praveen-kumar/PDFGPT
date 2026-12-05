import React from 'react';
import {
  BarChart3,
  BookMarked,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  Compass,
  FolderOpen,
  GitBranch,
  GraduationCap,
  Layers,
  MessageSquareText,
  Sparkles,
  X,
} from 'lucide-react';

const NAV_GROUPS = [
  {
    title: 'LEARN',
    items: [
      { id: 'overview', label: 'Overview', icon: Compass },
      { id: 'chat', label: 'AI Chat', icon: MessageSquareText },
      { id: 'documents', label: 'Documents', icon: FolderOpen },
      { id: 'recovery', label: 'Recovery', icon: GraduationCap, badge: 'Core' },
      { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit },
      { id: 'flashcards', label: 'Flashcards', icon: Layers },
      { id: 'mindmap', label: 'Mind Maps', icon: GitBranch },
      { id: 'studio', label: 'Tutor & Notes', icon: BookMarked },
    ],
  },
  {
    title: 'INSIGHTS',
    items: [
      { id: 'analytics', label: 'Analytics', icon: BarChart3 },
      { id: 'eval', label: 'RAG Eval Lab', icon: Sparkles },
    ],
  },
];

export default function SidebarNav({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  docCount,
}) {
  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`workspace-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Workspace navigation"
        data-mobile-open={mobileOpen ? 'true' : 'false'}
      >
        <div className="sidebar-head">
          {!collapsed && <span className="sidebar-section-label">WORKSPACE</span>}
          <button
            type="button"
            className="icon-btn desktop-only-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
          </button>
          <button
            type="button"
            className="icon-btn mobile-only-btn"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav-list">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="sidebar-group">
              {!collapsed && <div className="sidebar-group-title">{group.title}</div>}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      onSelectView(item.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                  >
                    <Icon size={18} className="nav-icon" />
                    {!collapsed && (
                      <>
                        <span className="nav-label">{item.label}</span>
                        {item.id === 'documents' && docCount > 0 && (
                          <span className="nav-count">{docCount}</span>
                        )}
                        {item.badge && <span className="nav-tag">{item.badge}</span>}
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {!collapsed && (
          <div className="sidebar-footer-card">
            <p className="sidebar-footer-title">Verified RAG Pipeline</p>
            <p className="sidebar-footer-desc">
              Hybrid FAISS + BM25 retrieval with passage-level citation verification.
            </p>
          </div>
        )}
      </aside>
    </>
  );
}
