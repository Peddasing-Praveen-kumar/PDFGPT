import React from 'react';
import {
  ArrowRight,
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
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LayeredIllustration from './retro/LayeredIllustration';
import { HybridCard, PaperGlassButton } from './ui/PaperGlass';

const STUDIO_MODULES = [
  {
    id: 'voice_tutor',
    title: 'Live Voice Tutor',
    description: 'Real-time voice tutoring with interactive spatial feedback and TTS playback.',
    illustration: 'voice',
    icon: AudioLines,
    cta: 'Open Voice Tutor',
  },
  {
    id: 'lessons',
    title: 'Visual Lessons',
    description: 'Explore concepts step by step with narrated visual diagrams from your notes.',
    illustration: 'lessons',
    icon: Sparkles,
    cta: 'Open Visual Studio',
  },
  {
    id: 'mindmap',
    title: 'Mind Maps',
    description: 'Explore documented connections and AI-inferred links across concepts.',
    illustration: 'mindmap',
    icon: GitBranch,
    cta: 'Open Mind Maps',
  },
  {
    id: 'flashcards',
    title: 'Flashcards',
    description: 'Generate 1 to 100 active-recall cards and schedule SM-2 review intervals.',
    illustration: 'flashcards',
    icon: Layers,
    cta: 'Open Flashcards',
  },
  {
    id: 'quiz',
    title: 'Quiz Lab',
    description: 'Custom 5 to 30 question practice quizzes with citation-grounded explanations.',
    illustration: 'quiz',
    icon: BrainCircuit,
    cta: 'Open Quiz Lab',
  },
  {
    id: 'recovery',
    title: 'Workshop Recovery',
    description: 'Structured 5 to 60 minute study roadmaps tailored to weak concepts.',
    illustration: 'recovery',
    icon: GraduationCap,
    cta: 'Open Recovery',
  },
  {
    id: 'studio-tutor',
    view: 'studio',
    studioTab: 'tutor',
    title: 'AI Tutor & Exam Coach',
    description: 'Beginner, Socratic, code walkthroughs, and 5-mark / 10-mark exam prep.',
    illustration: 'tutor',
    icon: BookOpen,
    cta: 'Open AI Tutor',
  },
  {
    id: 'studio-notes',
    view: 'studio',
    studioTab: 'notes',
    title: 'Study Notes',
    description: 'Generate clean printable one-page revision sheets directly from handouts.',
    illustration: 'notes',
    icon: BookMarked,
    cta: 'Open Study Notes',
  },
  {
    id: 'labs',
    title: 'Concept Labs',
    description: 'Interactive subnetting, linear regression, and BFS/DFS algorithm steppers.',
    illustration: 'labs',
    icon: FlaskConical,
    cta: 'Open Concept Labs',
    requiresFlag: 'conceptLabs',
  },
];

export default function LearningStudioView({
  activeDoc,
  analyticsData,
  conceptLabsEnabled = true,
  onNavigate,
  onSelectStudioTab,
}) {
  const modules = STUDIO_MODULES.filter((m) =>
    m.requiresFlag === 'conceptLabs' ? conceptLabsEnabled !== false : true,
  );
  const weakCount = analyticsData?.weak_topics?.length || 0;

  return (
    <div className="view-scroll" data-testid="learning-studio-hub">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Learning"
          titleAccent="Studio"
          description={
            activeDoc
              ? `Grounded in ${activeDoc.filename}${weakCount > 0 ? ` · ${weakCount} review focus areas ready` : ''}`
              : 'Select any studio module below to turn your notes into interactive active recall.'
          }
          illustration="lessons"
          compact
        />

        <div className="retro-studio-hub-grid">
          {modules.map((mod, mIdx) => {
            const Icon = mod.icon;
            const tints = ['default', 'blue', 'pink', 'yellow'];
            const tint = tints[mIdx % tints.length];
            const handleOpen = () => {
              if (mod.view === 'studio' && onSelectStudioTab) {
                onSelectStudioTab(mod.studioTab || 'tutor');
              } else {
                onNavigate?.(mod.id);
              }
            };
            return (
              <HybridCard
                key={mod.id}
                tint={tint}
                delay={Math.min(mIdx * 0.04, 0.25)}
                className="retro-studio-hub-card"
              >
                <div className="retro-hub-art-stage" aria-hidden="true">
                  <LayeredIllustration variant={mod.illustration} compact />
                </div>
                <div className="retro-hub-card-body">
                  <div className="retro-hub-card-head">
                    <span className="retro-hub-icon-pill" aria-hidden="true">
                      <Icon size={16} strokeWidth={2.2} />
                    </span>
                    <h2>{mod.title}</h2>
                  </div>
                  <p>{mod.description}</p>
                  <PaperGlassButton
                    size="sm"
                    variant="secondary"
                    className="retro-hub-card-cta"
                    onClick={handleOpen}
                  >
                    <span>{mod.cta}</span>
                    <ArrowRight size={14} />
                  </PaperGlassButton>
                </div>
              </HybridCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
