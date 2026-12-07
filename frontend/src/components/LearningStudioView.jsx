import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import SpatialCard from './spatial/SpatialCard';
import {
  AudioVoiceIllustration,
  ConceptLabIllustration,
  ConnectedNetworkIllustration,
  FlashcardDeckIllustration,
  OpenNotebookIllustration,
  QuizTrophyIllustration,
  RecoveryJourneyIllustration,
  VisualLessonIllustration,
} from './bento/Illustrations';

/**
 * Dedicated Learning Studio Gallery (Haven Listings-inspired white illustrated cards).
 * Preserves every existing learning module with calm pastel geometric artwork.
 */
export default function LearningStudioView({
  activeDoc,
  analyticsData,
  conceptLabsEnabled = true,
  onNavigate,
  onSelectStudioTab,
}) {
  const modules = [
    {
      id: 'quiz',
      title: 'Quiz Lab',
      tag: 'Deterministic & AI-graded',
      desc: 'Generate 1 to 50 MCQ, multi-select, fill-blank, true/false, and scenario tests.',
      art: <QuizTrophyIllustration className="studio-card-art" />,
      tint: 'pale-sage',
      action: () => onNavigate('quiz'),
    },
    {
      id: 'flashcards',
      title: 'Flashcards',
      tag: 'SM-2 Spaced Recall',
      desc: 'Study 1 to 100 deduplicated 3D recall cards with adaptive interval scheduling.',
      art: <FlashcardDeckIllustration className="studio-card-art" />,
      tint: 'lavender',
      action: () => onNavigate('flashcards'),
    },
    {
      id: 'recovery',
      title: 'Workshop Recovery',
      tag: '5 to 120 min plans',
      desc: 'Build citation-grounded catch-up timelines with checkpoints for missed labs.',
      art: <RecoveryJourneyIllustration className="studio-card-art" />,
      tint: 'sand',
      action: () => onNavigate('recovery'),
    },
    {
      id: 'mindmap',
      title: 'Mind Maps',
      tag: '2D Graph & 3D Explorer',
      desc: 'Inspect interconnected handout topics, prerequisites, and linked source passages.',
      art: <ConnectedNetworkIllustration className="studio-card-art" />,
      tint: 'powder-blue',
      action: () => onNavigate('mindmap'),
    },
    {
      id: 'studio-tutor',
      title: 'AI Tutor & Exam Coach',
      tag: 'Socratic & Rubrics',
      desc: 'Step through explanations, 5-mark and 10-mark exam prep, and whiteboard sketching.',
      art: <OpenNotebookIllustration className="studio-card-art" />,
      tint: 'peach',
      action: () => onSelectStudioTab?.('tutor'),
    },
    {
      id: 'studio-notes',
      title: 'Study Notes',
      tag: 'Printable Guides',
      desc: 'Synthesize concise structured revision sheets and single-voice audio briefings.',
      art: <OpenNotebookIllustration className="studio-card-art" />,
      tint: 'rose',
      action: () => onSelectStudioTab?.('notes'),
    },
    {
      id: 'lessons',
      title: 'Visual Lessons',
      tag: 'Interactive Diagrams',
      desc: 'Step through synchronized OS deadlock, TCP handshake, and normalization visuals.',
      art: <VisualLessonIllustration className="studio-card-art" />,
      tint: 'lavender',
      action: () => onNavigate('lessons'),
    },
    {
      id: 'voice_tutor',
      title: 'Live Voice Tutor',
      tag: 'Half-Duplex Voice',
      desc: 'Speak with Push-to-Talk or Groq Whisper while grounded diagrams update alongside.',
      art: <AudioVoiceIllustration className="studio-card-art" />,
      tint: 'pale-sage',
      action: () => onNavigate('voice_tutor'),
    },
    ...(conceptLabsEnabled
      ? [
          {
            id: 'labs',
            title: 'Concept Labs',
            tag: 'Interactive Simulations',
            desc: 'Experiment hands-on with IPv4 subnetting, regression cleanup, and BFS/DFS graphs.',
            art: <ConceptLabIllustration className="studio-card-art" />,
            tint: 'powder-blue',
            action: () => onNavigate('labs'),
          },
        ]
      : []),
  ];

  return (
    <div className="view-scroll">
      <div className="page-container">
        <header className="haven-page-header">
          <div>
            <span className="page-kicker">Learning Studio</span>
            <h1>Learning Studio</h1>
            <p className="muted-sm">
              {activeDoc
                ? `Active source: ${activeDoc.filename} (${activeDoc.passage_count} indexed passages). Choose a focused practice mode.`
                : 'Choose a practice workflow backed by your uploaded handouts and spaced recall history.'}
            </p>
          </div>
          {analyticsData && (
            <div className="haven-header-meta">
              <span className="pill-subtle mono-num">{analyticsData.documents_count} docs</span>
              <span className="pill-subtle mono-num">{analyticsData.flashcards_total} cards</span>
            </div>
          )}
        </header>

        <section className="haven-studio-grid" aria-label="All learning studio modules">
          {modules.map((mod, idx) => (
            <SpatialCard
              key={mod.id}
              as="button"
              type="button"
              className="haven-studio-card haven-stagger"
              style={{ '--stagger-i': idx }}
              onClick={mod.action}
            >
              <div className={`haven-studio-art-stage tint-${mod.tint}`}>{mod.art}</div>
              <div className="haven-studio-card-body">
                <div className="haven-studio-card-top">
                  <span className="haven-tag-quiet">{mod.tag}</span>
                  <ArrowUpRight size={15} className="haven-card-arrow" />
                </div>
                <h2>{mod.title}</h2>
                <p>{mod.desc}</p>
              </div>
            </SpatialCard>
          ))}
        </section>
      </div>
    </div>
  );
}
