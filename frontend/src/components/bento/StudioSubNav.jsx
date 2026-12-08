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
import { cn } from '../../lib/utils';
import { DoodleButton } from '../ui/PaperGlass';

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

  const studioGroups = [
    {
      label: 'Learn',
      items: [
        { id: 'voice_tutor', label: 'Voice Tutor', icon: AudioLines },
        { id: 'lessons', label: 'Visual Lessons', icon: Sparkles },
        { id: 'tutor', label: 'AI Tutor & Exam Coach', icon: BookOpen },
        { id: 'notes', label: 'Study Notes', icon: BookMarked },
      ],
    },
    {
      label: 'Practice',
      items: [
        { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit },
        { id: 'flashcards', label: 'Flashcards', icon: Layers },
        ...(conceptLabsEnabled
          ? [{ id: 'labs', label: 'Concept Labs', icon: FlaskConical }]
          : []),
      ],
    },
    {
      label: 'Recover & Connect',
      items: [
        { id: 'recovery', label: 'Workshop Recovery', icon: GraduationCap },
        { id: 'mindmap', label: 'Mind Maps', icon: GitBranch },
      ],
    },
  ];

  return (
    <nav
      className={`studio-subnav retro-studio-sidebar ${collapsed ? 'is-collapsed' : ''}`}
      aria-label="Learning Studio module switcher"
      data-testid="studio-sidebar-nav"
    >
      <div className="retro-studio-sidebar-list">
        {studioGroups.map((grp) => (
          <div key={grp.label} className="studio-nav-group">
            {!collapsed && <span className="studio-nav-group-label">{grp.label}</span>}
            {grp.items.map((tab) => {
              const Icon = tab.icon;
              const isTutor = tab.id === 'tutor';
              const isNotes = tab.id === 'notes';
              const active = isTutor
                ? activeView === 'studio' && studioSubTab === 'tutor'
                : isNotes
                  ? activeView === 'studio' && studioSubTab === 'notes'
                  : activeView === tab.id;

              return (
                <DoodleButton
                  key={tab.id}
                  active={active}
                  icon={Icon}
                  className={cn(
                    'studio-subpill retro-studio-nav-item',
                    active && 'active',
                    collapsed ? 'w-10 justify-center px-0' : 'w-full justify-start',
                  )}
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
                  {!collapsed && <span className="nav-pill-content">{tab.label}</span>}
                </DoodleButton>
              );
            })}
          </div>
        ))}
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
