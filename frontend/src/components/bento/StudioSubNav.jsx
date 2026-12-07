import React from 'react';
import {
  AudioLines,
  BookMarked,
  BookOpen,
  BrainCircuit,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Layers,
  Sparkles,
} from 'lucide-react';
import { MotionNavIndicator } from '../motion/MotionEngine';

export default function StudioSubNav({
  activeView,
  studioSubTab = 'tutor',
  conceptLabsEnabled = true,
  onSelectView,
  onSelectStudioTab,
}) {
  const studioTabs = [
    { id: 'voice_tutor', label: 'Voice Tutor', icon: AudioLines, accent: 'mint' },
    { id: 'lessons', label: 'Visual Lessons', icon: Sparkles, accent: 'lavender' },
    { id: 'recovery', label: 'Recovery', icon: GraduationCap, accent: 'yellow' },
    { id: 'quiz', label: 'Quiz Lab', icon: BrainCircuit, accent: 'orange' },
    { id: 'flashcards', label: 'Flashcards', icon: Layers, accent: 'pink' },
    { id: 'mindmap', label: 'Mind Maps', icon: GitBranch, accent: 'lavender' },
    { id: 'tutor', label: 'AI Tutor', icon: BookOpen, accent: 'mint' },
    { id: 'notes', label: 'Study Notes', icon: BookMarked, accent: 'yellow' },
    ...(conceptLabsEnabled
      ? [{ id: 'labs', label: 'Concept Labs', icon: FlaskConical, accent: 'periwinkle' }]
      : []),
  ];

  return (
    <div className="studio-subnav" role="navigation" aria-label="Learning Studio module switcher">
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
            className={`studio-subpill accent-${tab.accent} ${active ? 'active is-motion-indicated' : ''}`}
            onClick={() => {
              if (isTutor || isNotes) {
                onSelectStudioTab?.(tab.id);
              } else {
                onSelectView(tab.id);
              }
            }}
            aria-current={active ? 'page' : undefined}
          >
            {active && (
              <MotionNavIndicator
                layoutId="studio-subnav-pill"
                className="studio-subpill-indicator"
              />
            )}
            <Icon size={14} className="nav-pill-content" />
            <span className="nav-pill-content">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
