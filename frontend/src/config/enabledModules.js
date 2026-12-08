import {
  BookMarked,
  BookOpen,
  BrainCircuit,
  GraduationCap,
  Layers,
  Presentation,
} from 'lucide-react';

/**
 * Centralized Learning Studio module registry.
 * Controls visible navigation, Learning Studio Hub, Overview shortcuts,
 * Command Palette, global search, mobile navigation, and Knowledge Explorer.
 *
 * Intentionally excludes retired modules (`voice_tutor`, `labs`/`concept_lab`, `mindmap`).
 */
export const ENABLED_STUDIO_MODULES = [
  {
    id: 'lessons',
    route: 'lessons',
    title: 'Visual Lessons',
    label: 'Visual Lessons',
    shortDesc: 'Narrated step slides',
    description: 'Explore concepts step by step with narrated visual diagrams from your notes.',
    cta: 'Open Visual Studio',
    illustration: 'lessons',
    icon: Presentation,
    accent: 'lavender',
    overviewTone: 'peach',
    commandHint: 'Synchronized diagrams + voice narration',
    archiveId: 'archive_lessons',
    archiveCategory: 'Step-Synchronized Concept Studio',
    archiveNote:
      'Narrated interactive walkthroughs and interactive system state simulations including OS Deadlock resolution and TCP 3-Way Handshake stepping.',
    archiveMotif: 'diagrams',
  },
  {
    id: 'studio-tutor',
    route: 'studio',
    view: 'studio',
    studioTab: 'tutor',
    title: 'AI Tutor & Exam Coach',
    label: 'AI Tutor & Exam Coach',
    shortDesc: 'Guided prep & mock checks',
    description: 'Beginner, Socratic, code walkthroughs, and 5-mark / 10-mark exam prep.',
    cta: 'Open AI Tutor',
    illustration: 'tutor',
    icon: BookOpen,
    accent: 'sage',
    overviewTone: 'peach',
    commandHint: 'Beginner, Socratic & code tutoring',
    archiveId: 'archive_tutor',
    archiveCategory: 'Guided Exam Preparation & Readiness',
    archiveNote:
      'Focused exam coaching grounded in active workshop handouts with targeted weak-topic remediation.',
    archiveMotif: 'progress',
  },
  {
    id: 'studio-notes',
    route: 'studio',
    view: 'studio',
    studioTab: 'notes',
    title: 'Study Notes',
    label: 'Study Notes',
    shortDesc: 'Revision digests & audio',
    description: 'Generate clean printable one-page revision sheets directly from handouts.',
    cta: 'Open Study Notes',
    illustration: 'notes',
    icon: BookMarked,
    accent: 'sand',
    overviewTone: 'amber',
    commandHint: 'One-page printable revision guide',
    archiveId: 'archive_notes',
    archiveCategory: 'Audio Briefings & Revision Sheets',
    archiveNote:
      'Structured study notes, quick-revision sheets, audio briefings, and an interactive visual whiteboard.',
    archiveMotif: 'notebook',
  },
  {
    id: 'quiz',
    route: 'quiz',
    title: 'Quiz Lab',
    label: 'Quiz Lab',
    shortDesc: 'Practice & Exam mode',
    description: 'Custom 5 to 30 question practice quizzes with citation-grounded explanations.',
    cta: 'Open Quiz Lab',
    illustration: 'quiz',
    icon: BrainCircuit,
    accent: 'peach',
    overviewTone: 'peach',
    commandHint: 'Deterministic & AI-graded quizzes',
    archiveId: 'archive_quiz',
    archiveCategory: 'Practice & Exam Assessment (1–50)',
    archiveNote:
      'Generate 1 to 50 note-grounded questions across MCQ, Multi-Select, True/False, Fill-Blank, Short Answer, Scenario, and Code modes with scoring.',
    archiveMotif: 'quiz',
  },
  {
    id: 'flashcards',
    route: 'flashcards',
    title: 'Flashcards',
    label: 'Flashcards',
    shortDesc: 'SM-2 active recall decks',
    description: 'Generate 1 to 100 active-recall cards and schedule SM-2 review intervals.',
    cta: 'Open Flashcards',
    illustration: 'flashcards',
    icon: Layers,
    accent: 'rose',
    overviewTone: 'amber',
    commandHint: 'Spaced repetition active recall',
    archiveId: 'archive_flashcards',
    archiveCategory: 'Active Recall & Spaced Repetition (1–100)',
    archiveNote:
      'Interactive CSS 3D flashcard stacks scheduled by SuperMemo-2 recall intervals across Core Concepts, Definitions, Scenario, Code, and Exam Trap styles.',
    archiveMotif: 'flashcards',
  },
  {
    id: 'recovery',
    route: 'recovery',
    title: 'Workshop Recovery',
    label: 'Workshop Recovery',
    shortDesc: 'Structured catch-up plans',
    description: 'Structured 5 to 60 minute study roadmaps tailored to weak concepts.',
    cta: 'Open Recovery',
    illustration: 'recovery',
    icon: GraduationCap,
    accent: 'sand',
    overviewTone: 'stone',
    commandHint: '5–60 min structured catch-up plans',
    archiveId: 'archive_recovery',
    archiveCategory: 'Structured Catch-Up Milestones',
    archiveNote:
      'Personalized 5–60 minute step-by-step recovery roadmaps with verified citations, practical exercises, and completion progress tracking.',
    archiveMotif: 'timeline',
  },
];

export const DISABLED_STUDIO_ROUTES = new Set([
  'voice_tutor',
  'concept_lab',
  'labs',
  'mindmap',
]);

export const STUDIO_ACTIVE_VIEWS = new Set([
  'studio_hub',
  'lessons',
  'studio',
  'quiz',
  'flashcards',
  'recovery',
]);

export function normalizeEnabledRoute(viewId) {
  const clean = String(viewId || '').trim();
  if (!clean) return 'overview';
  if (DISABLED_STUDIO_ROUTES.has(clean)) {
    return 'studio_hub';
  }
  return clean;
}
