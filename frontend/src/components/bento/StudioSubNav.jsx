import React, { useState } from 'react';
import {
  AudioLines,
  BookMarked,
  BookOpen,
  BrainCircuit,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Layers,
  Sparkles,
} from 'lucide-react';
import { MotionNavIndicator } from '../motion/MotionEngine';

/**
 * Learning Studio Navigation Sidebar matching the supplied Retro reference screenshots:
 * - Clean vertical navigation beside Studio views (collapsible on desktop, responsive strip on mobile)
 * - Navy icons & text (#102344) on warm cream ground
 * - Active destination renders deep navy capsule (#102344) with cream ink (#FFF7EB) & orange (#FF7918) notch
 * - Zero purple/green rainbow pills or duplicated headers
 */
export default function StudioSubNav({
  activeView,
  studioSubTab = 'tutor',
  conceptLabsEnabled = true,
  onSelectView,
  onSelectStudioTab,
}) {
  const [collapsed, setCollapsed] = useState(false);

  const studioTabs = [
    { id: 'voice_tutor', label: 'Voice Tutor', icon: AudioLines },
    { id: 'lessons', label: 'Visual Lessons', icon: Sparkles },
    { id: 'recovery', label: 'Recovery', icon: GraduationCap },
    { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
    { id: 'mindmap', label: 'Mind Maps', icon: GitBranch },
    { id: 'tutor', label: 'AI Tutor', icon: BookOpen },
    { id: 'notes', label: 'Study Notes', icon: BookMarked },
    ...(conceptLabsEnabled
      ? [{ id: 'labs', label: 'Concept Labs', icon: FlaskConical }]
      : []),
  ];

  return (
    <nav
      className={`studio-subnav retro-studio-sidebar ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Learning Studio module switcher"
      data-testid="studio-sidebar-nav"
    >
      <div className="retro-studio-sidebar-list">
        {studioTabs.map((tab) => {
          const Icon = tab.icon;
          const isTutor = tab.id === 'tutor';
          const isNotes = tab.id === 'notes';
          const active = isTutor
            ? activeView === 'studio' && studioSubTab === 'tutor'
            : isNotes
              ? activeView === 'studio' && studioSubTab === 'notes'
              : activeView === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              className={`studio-subpill retro-studio-nav-item ${active ? 'active is-motion-indicated' : ''}`}
              onClick={() => {
                if (isTutor || isNotes) {
                  onSelectStudioTab?.(tab.id);
                } else {
                  onSelectView(tab.id);
                }
              }}
              aria-current={active ? 'page' : undefined}
              title={tab.label}
            >
              {active && (
                <MotionNavIndicator
                  layoutId="studio-subnav-pill"
                  className="studio-subpill-indicator retro-nav-active-shape"
                />
              )}
              <span className="retro-nav-icon-box" aria-hidden="true">
                <Icon size={17} strokeWidth={1.65} />
              </span>
              {!collapsed && <span className="nav-pill-content">{tab.label}</span>}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="retro-studio-collapse-btn"
        onClick={() => setCollapsed((c) => !c)}
        aria-label={collapsed ? 'Expand module rail' : 'Collapse module rail'}
        title={collapsed ? 'Expand labels' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
      </button>
    </nav>
  );
}
