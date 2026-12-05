import React from 'react';
import {
  BookMarked,
  BrainCircuit,
  GitBranch,
  GraduationCap,
  Layers,
  Sparkles,
} from 'lucide-react';

const STUDIO_TABS = [
  { id: 'recovery', label: 'Recovery', icon: GraduationCap, accent: 'yellow' },
  { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit, accent: 'orange' },
  { id: 'flashcards', label: 'Flashcards', icon: Layers, accent: 'pink' },
  { id: 'mindmap', label: 'Mind Maps', icon: GitBranch, accent: 'lavender' },
  { id: 'tutor', label: 'AI Tutor', icon: Sparkles, accent: 'mint' },
  { id: 'notes', label: 'Study Notes', icon: BookMarked, accent: 'yellow' },
];

export default function StudioSubNav({
  activeView,
  studioSubTab = 'tutor',
  onSelectView,
  onSelectStudioTab,
}) {
  return (
    <div className="studio-subnav" role="navigation" aria-label="Learning Studio module switcher">
      {STUDIO_TABS.map((tab) => {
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
            className={`studio-subpill accent-${tab.accent} ${active ? 'active' : ''}`}
            onClick={() => {
              if (isTutor || isNotes) {
                onSelectStudioTab?.(tab.id);
              } else {
                onSelectView(tab.id);
              }
            }}
            aria-current={active ? 'page' : undefined}
          >
            <Icon size={14} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
