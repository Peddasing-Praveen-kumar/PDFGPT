import React, { Suspense, lazy, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  FileCheck2,
  GitBranch,
  GraduationCap,
  Layers,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import AIOrb from './bento/AIOrb';
import KnowledgeCube from './spatial/KnowledgeCube';
import { FloatingDocumentStack } from './spatial/FloatingDocument';
import { EmberPrimaryButton, GlassButton } from './spatial/EmberButton';
import { MotionCard, MotionText } from './motion/MotionEngine';
import { useMotionPreferences } from './spatial/MotionPreferences';
import { detectWebGLSupport } from './spatial/three/webglCapability';

const ThreeHeroScene = lazy(() => import('./spatial/three/ThreeHeroScene'));
import {
  ConnectedNetworkIllustration,
  DocsToKnowledgeIllustration,
  FlashcardDeckIllustration,
  QuizTrophyIllustration,
  RecoveryJourneyIllustration,
} from './bento/Illustrations';

const SAMPLE_DEMOS = {
  v1: {
    label: 'Labeled Sample: Version 1 Handout',
    filename: 'workshop_handout_v1.txt',
    question: 'Which file do I hand in after the second exercise?',
    answer: 'Submit results.csv after Lab 2.',
    citation: '[1] workshop_handout_v1.txt · Section 2 · Paragraph 3',
    quote:
      'In the second exercise (Lab 2), compute the mean and median completion time per workshop track and filter out incomplete entries with fewer than three responses. Submit results.csv after Lab 2.',
  },
  v2: {
    label: 'Labeled Sample: Version 2 Handout (Replaced)',
    filename: 'workshop_handout_v2.txt',
    question: 'Which file do I hand in after the second exercise?',
    answer: 'You should hand in summary.pdf after the second exercise.',
    citation: '[1] workshop_handout_v2.txt · Section 2 · Paragraph 3',
    quote:
      'In the second exercise (Lab 2), compute the mean and median completion time per workshop track and filter out incomplete entries with fewer than three responses. Submit summary.pdf after Lab 2.',
  },
};

export default function LandingView({
  onStartLearning,
  onOpenChat,
  onTriggerUpload,
  onOpenPasteModal,
  onNavigate,
}) {
  const [sampleVersion, setSampleVersion] = useState('v1');
  const demo = SAMPLE_DEMOS[sampleVersion];
  const { allowHeroWebGL } = useMotionPreferences();
  const useThreeHero = allowHeroWebGL && detectWebGLSupport();

  const heroSpatialFallback = (
    <div className="landing-spatial-objects">
      <FloatingDocumentStack countLabel="PDF" />
      <KnowledgeCube size={114} interactive />
    </div>
  );

  return (
    <div className="view-scroll">
      <div className="landing-bento-page">
        {/* Hero Editorial Bento Split */}
        <section className="landing-hero-bento">
          <div className="landing-hero-surface">
            <div className="landing-hero-copy">
              <span className="bento-eyebrow-pill">
                <BookOpen size={13} />
                <span>Your knowledge. A new dimension.</span>
              </span>

              <h1 className="landing-hero-title">
                <MotionText variant="mask">Learn from the workshops you missed.</MotionText>
              </h1>
              <div className="landing-sample-ticker">
                <MotionText
                  variant="typewriter"
                  phrases={[
                    'Sample: Parse workshop PDFs & code labs',
                    'Sample: Cite exact page & chunk evidence',
                    'Sample: Generate quizzes & spaced flashcards',
                  ]}
                />
              </div>

              <p className="landing-hero-lead">
                Turn lab manuals, PDF handouts, and workshop notes into verifiable answers,
                structured catch-up plans, quizzes, and interactive concept practice.
              </p>

              <div className="landing-cta-group">
                <EmberPrimaryButton
                  size="lg"
                  onClick={onStartLearning}
                  trailingIcon={<ArrowRight size={17} />}
                >
                  Start learning
                </EmberPrimaryButton>
                <GlassButton
                  size="lg"
                  onClick={onTriggerUpload}
                  icon={<Upload size={17} />}
                >
                  Upload handout
                </GlassButton>
              </div>
              {onOpenPasteModal && (
                <div className="landing-inline-alt">
                  <button type="button" className="text-link-btn" onClick={onOpenPasteModal}>
                    <ClipboardPaste size={14} />
                    <span>Or paste workshop notes directly</span>
                  </button>
                </div>
              )}

              <div className="landing-stack-strip">
                <span>PDF &amp; TXT indexing</span>
                <span>FAISS + BM25 RRF</span>
                <span>Verbatim source citations</span>
                <span>Groq + SQLite</span>
              </div>
            </div>

            <div className="landing-hero-visual-col">
              <div className="landing-art-card landing-spatial-showcase">
                {useThreeHero ? (
                  <Suspense fallback={heroSpatialFallback}>
                    <ThreeHeroScene fallback={heroSpatialFallback} />
                  </Suspense>
                ) : (
                  heroSpatialFallback
                )}
                <div className="landing-art-caption">
                  <strong>Miss a workshop, not the knowledge.</strong>
                  <span>Raw handouts map directly to cited answers, 3D active recall, and revision tools.</span>
                </div>
              </div>

              <div className="landing-preview-bento">
                <div className="preview-bento-head">
                  <span>Interactive Citation Preview (Sample Data)</span>
                  <div className="preview-toggle">
                    <button
                      type="button"
                      className={`chip-toggle ${sampleVersion === 'v1' ? 'active' : ''}`}
                      onClick={() => setSampleVersion('v1')}
                    >
                      v1
                    </button>
                    <button
                      type="button"
                      className={`chip-toggle ${sampleVersion === 'v2' ? 'active' : ''}`}
                      onClick={() => setSampleVersion('v2')}
                    >
                      v2
                    </button>
                  </div>
                </div>
                <div className="preview-q">Q: {demo.question}</div>
                <div className="preview-a">
                  <strong>A:</strong> {demo.answer} <span className="preview-cit-pill">[1]</span>
                </div>
                <div className="preview-source-box">
                  <div className="preview-source-loc">
                    <FileCheck2 size={14} />
                    <span>{demo.citation}</span>
                  </div>
                  <blockquote>{demo.quote}</blockquote>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — 4 Step Pipeline */}
        <section className="landing-process-section" aria-label="How workshop works">
          <div className="landing-section-head">
            <h2>Upload → Ask → Verify → Practice</h2>
            <p>Every step keeps your uploaded handouts as the single source of truth.</p>
          </div>
          <div className="process-bento-row">
            <div className="process-tile haven-card">
              <span className="process-step-num haven-step-sage">01</span>
              <h3>Upload</h3>
              <p>Index text-based PDFs, TXT files, or pasted notes with page and section labels.</p>
            </div>
            <div className="process-tile haven-card">
              <span className="process-step-num haven-step-lavender">02</span>
              <h3>Ask</h3>
              <p>Hybrid FAISS vector and BM25 keyword fusion retrieves the exact relevant passages.</p>
            </div>
            <div className="process-tile haven-card">
              <span className="process-step-num haven-step-sand">03</span>
              <h3>Verify</h3>
              <p>Strict backend validation rejects ungrounded IDs and shows verbatim quotations.</p>
            </div>
            <div className="process-tile haven-card">
              <span className="process-step-num haven-step-blue">04</span>
              <h3>Practice</h3>
              <p>Generate 5–60 min recovery plans, quizzes, SM-2 flashcards, and concept maps.</p>
            </div>
          </div>
        </section>

        {/* Asymmetric Creative Bento Feature Showcase */}
        <section className="landing-showcase-section" aria-label="Platform capabilities">
          <div className="landing-section-head">
            <h2>Every learning mode in one workspace</h2>
            <p>Open the mode you need, backed by the same verified handout index.</p>
          </div>

          <div className="landing-asymmetric-bento">
            <div className="bento-showcase-card bento-span-2 haven-showcase-primary">
              <div className="showcase-split">
                <div>
                  <span className="haven-tag-quiet">AI Assistant &amp; Evidence Explorer</span>
                  <h3>Conversational Q&amp;A with clickable proof</h3>
                  <p>
                    Ask follow-up questions in English, Telugu, or Hindi, switch between FAISS and
                    Hybrid + Reranker modes, or stream cited responses in real time.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={onOpenChat || onStartLearning}
                  >
                    <span>Open AI Chat</span>
                    <ArrowUpRight size={15} />
                  </button>
                </div>
                <div className="showcase-orb-mini">
                  <AIOrb size="sm" state="idle" caption="Grounded on active notes" />
                </div>
              </div>
            </div>

            <div className="bento-showcase-card haven-showcase-card">
              <ShieldCheck size={20} className="showcase-icon" />
              <h3>Verified Citations</h3>
              <p>
                Every badge opens the exact stored passage, document filename, and page or paragraph
                label, and abstains cleanly when missing.
              </p>
            </div>

            <div className="bento-showcase-card haven-showcase-card">
              <div className="showcase-head-row">
                <GraduationCap size={18} />
                <span>5–60 min</span>
              </div>
              <RecoveryJourneyIllustration className="showcase-art-sm" />
              <h3>Workshop Recovery</h3>
              <p>Step-by-step prerequisites, exercises, checkpoints, and saved progress.</p>
            </div>

            <div className="bento-showcase-card haven-showcase-card">
              <div className="showcase-head-row">
                <BrainCircuit size={18} />
                <span>Deterministic + AI</span>
              </div>
              <QuizTrophyIllustration className="showcase-art-sm" />
              <h3>Smart Quiz Lab</h3>
              <p>MCQ, True/False, Short Answer, and Scenario quizzes with cited rationales.</p>
            </div>

            <div className="bento-showcase-card haven-showcase-card">
              <div className="showcase-head-row">
                <Layers size={18} />
                <span>SM-2 Spaced Recall</span>
              </div>
              <FlashcardDeckIllustration className="showcase-art-sm" />
              <h3>Flashcards</h3>
              <p>Interactive flip cards with transparent interval scheduling and citations.</p>
            </div>

            <div className="bento-showcase-card haven-showcase-card">
              <div className="showcase-head-row">
                <GitBranch size={18} />
                <span>Interactive Graph</span>
              </div>
              <ConnectedNetworkIllustration className="showcase-art-sm" />
              <h3>Mind Maps</h3>
              <p>Documented concept relationships with clickable nodes wired to evidence.</p>
            </div>

            <div className="bento-showcase-card bento-span-2 accent-forest-deep">
              <div className="showcase-split">
                <div>
                  <span className="bento-chip-light">Technical Transparency</span>
                  <h3>Learning Analytics &amp; Live RAG Eval Lab</h3>
                  <p>
                    Inspect recorded quiz topic scores alongside live Recall@1, Recall@3, MRR,
                    latency percentiles, and injection-guard checks.
                  </p>
                  <div className="showcase-black-actions">
                    <button
                      type="button"
                      className="btn hero-btn-light btn-sm"
                      onClick={() => onNavigate?.('analytics')}
                    >
                      <BarChart3 size={15} />
                      <span>Analytics</span>
                    </button>
                    <button
                      type="button"
                      className="btn hero-btn-outline-light btn-sm"
                      onClick={() => onNavigate?.('eval')}
                    >
                      <BookOpen size={15} />
                      <span>RAG Eval Lab</span>
                    </button>
                  </div>
                </div>
                <div className="showcase-eval-badges">
                  <div className="eval-badge-pill">
                    <CheckCircle2 size={14} />
                    <span>Recall@K &amp; MRR</span>
                  </div>
                  <div className="eval-badge-pill">
                    <ShieldCheck size={14} />
                    <span>Untrusted Prompt Boundaries</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="landing-final-cta">
          <div className="final-cta-inner">
            <div>
              <h2>Ready to catch up on missed sessions?</h2>
              <p>Start with your own PDF or TXT notes, or open the workspace overview.</p>
            </div>
            <div className="landing-cta-group">
              <button type="button" className="btn hero-btn-light btn-lg" onClick={onStartLearning}>
                <span>Explore workspace</span>
                <ArrowRight size={17} />
              </button>
              <button type="button" className="btn hero-btn-outline-light btn-lg" onClick={onTriggerUpload}>
                <Upload size={17} />
                <span>Upload notes</span>
              </button>
            </div>
          </div>
        </section>

        <footer className="landing-footer-bar">
          <span>Workshop AI 8.0 — Spatial Learning Operating System</span>
          <span>React · Three.js · FastAPI · FAISS · Groq · Unslop (@heydamir, CC BY 4.0)</span>
        </footer>
      </div>
    </div>
  );
}
