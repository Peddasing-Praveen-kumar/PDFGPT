import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  Compass,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  Lock,
  MessageSquareText,
  Send,
  Sparkles,
  Star,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';
import { useSpeechRecognition } from '../utils/speechController';
import AIOrb from './bento/AIOrb';
import SpatialCard from './spatial/SpatialCard';
import ProgressRing from './spatial/ProgressRing';
import AnimatedCounter from './spatial/AnimatedCounter';
import { FloatingDocumentStack } from './spatial/FloatingDocument';
import {
  ConnectedNetworkIllustration,
  FlashcardDeckIllustration,
  MilestoneStarIllustration,
  OpenNotebookIllustration,
  QuizTrophyIllustration,
} from './bento/Illustrations';

function formatGreetingPrefix() {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDocDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function buildOverviewStarters(activeDoc) {
  if (!activeDoc) return [];
  const passages = Array.isArray(activeDoc.passages) ? activeDoc.passages : [];
  if (passages.length === 0) {
    return [
      `Summarize key takeaways from ${activeDoc.filename}`,
      'What deliverables or exercises are required?',
      'Explain core concepts step by step',
    ];
  }
  const prompts = [`Summarize key takeaways from ${activeDoc.filename}`];
  const firstSec = passages.find((p) => p.section_title && p.section_title.length >= 5)?.section_title;
  if (firstSec) {
    prompts.push(`What is covered in ${firstSec.replace(/^#+\s*/, '')}?`);
  }
  const textSample = passages.slice(0, 30).map((p) => p.text || '').join('\n').toLowerCase();
  if (/submit|results\.csv|summary\.pdf|deliverable/i.test(textSample)) {
    prompts.push('What deliverables or exercises are required?');
  } else if (/dropna|linearregression|plt\.|ospf|vlan|subnet|socket/i.test(textSample)) {
    prompts.push('What core code snippets or commands appear in these notes?');
  } else {
    prompts.push('Explain the main concepts and steps covered here');
  }
  return prompts.slice(0, 3);
}

export default function OverviewDashboard({
  activeDoc,
  documents,
  modelId = 'openai/gpt-oss-20b',
  analyticsData,
  analyticsLoading = false,
  isAsking = false,
  isUploading = false,
  userName = '',
  onNavigate,
  onSelectStudioTab,
  onQuickAsk,
  onTriggerUpload,
  onOpenPasteModal,
}) {
  const [localAnalytics, setLocalAnalytics] = useState(null);
  const [localLoading, setLocalLoading] = useState(analyticsData === undefined);
  const [quickQuestion, setQuickQuestion] = useState('');
  const reqSeqRef = React.useRef(0);

  const mic = useSpeechRecognition({
    language: 'en',
    onFinalTranscript: (transcript) => {
      if (transcript) {
        setQuickQuestion((prev) => (prev.trim() ? `${prev.trimEnd()} ${transcript}` : transcript));
      }
    },
  });

  useEffect(() => {
    if (analyticsData !== undefined) return undefined;
    let active = true;
    const seq = ++reqSeqRef.current;
    setLocalLoading(true);
    fetchAnalytics()
      .then((data) => {
        if (active && seq === reqSeqRef.current) {
          setLocalAnalytics(data);
          setLocalLoading(false);
        }
      })
      .catch(() => {
        if (active && seq === reqSeqRef.current) {
          setLocalLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [analyticsData, documents.length, activeDoc?.doc_id]);

  const analytics = analyticsData !== undefined ? analyticsData : localAnalytics;
  const isInitialLoading =
    (analyticsData !== undefined ? analyticsLoading : localLoading) && !analytics;

  const docCount = analytics?.documents_count ?? documents.length ?? 0;
  const recoverySessionsCount = analytics?.recovery_sessions_count ?? 0;
  const recoveryPct = analytics ? `${analytics.recovery_completion_pct}%` : isInitialLoading ? '—' : '0%';
  const hasQuizAttempts =
    analytics?.average_quiz_score_pct !== null && analytics?.average_quiz_score_pct !== undefined;
  const quizAvg = hasQuizAttempts ? `${analytics.average_quiz_score_pct}%` : '—';
  const flashcardsReviewed = analytics?.flashcards_reviewed ?? 0;
  const flashcardsTotal = analytics?.flashcards_total ?? 0;

  const latestRecovery = analytics?.recent_recovery?.[0] || null;
  const latestRecSteps = latestRecovery?.steps || [];
  const latestCompletedIds = latestRecovery?.completed_steps || [];
  const latestDoneCount = latestCompletedIds.length;
  const latestTotalCount = latestRecSteps.length;
  const latestRecPct =
    latestTotalCount > 0 ? Math.round((latestDoneCount / latestTotalCount) * 100) : 0;

  // Honest progress visualization: only draw part-to-whole ring when meaningful splits exist
  let donutTitle = 'Learning Activity';
  let donutTotalLabel = 'No activity yet';
  let donutPct = 0;
  let donutSegments = [];

  if (latestTotalCount > 0) {
    donutTitle = 'Recovery Plan Completion';
    donutTotalLabel = `${latestDoneCount}/${latestTotalCount} steps`;
    donutPct = latestRecPct;
    donutSegments = [
      { label: 'Completed steps', count: latestDoneCount, color: '#080808' },
      { label: 'Remaining steps', count: Math.max(0, latestTotalCount - latestDoneCount), color: '#97B5FA' },
    ];
  } else if (flashcardsTotal > 0) {
    donutTitle = 'Flashcard Deck Progress';
    donutTotalLabel = `${flashcardsReviewed}/${flashcardsTotal} cards`;
    donutPct = Math.round((flashcardsReviewed / flashcardsTotal) * 100);
    donutSegments = [
      { label: 'Reviewed cards', count: flashcardsReviewed, color: '#E995F5' },
      { label: 'Due / unreviewed', count: Math.max(0, flashcardsTotal - flashcardsReviewed), color: '#E5E7EB' },
    ];
  } else if (documents.length > 1) {
    const pdfCount = documents.filter((d) => d.source_type === 'pdf').length;
    const txtCount = documents.filter((d) => d.source_type === 'txt').length;
    const pastedCount = documents.filter((d) => d.source_type === 'pasted').length;
    donutTitle = 'Library Format Mix';
    donutTotalLabel = `${documents.length} sources`;
    donutPct = 100;
    donutSegments = [
      { label: 'PDF handouts', count: pdfCount, color: '#97B5FA' },
      { label: 'TXT notes', count: txtCount, color: '#EFBE50' },
      { label: 'Pasted text', count: pastedCount, color: '#E995F5' },
    ].filter((s) => s.count > 0);
  }

  const totalDonutUnits = donutSegments.reduce((acc, s) => acc + s.count, 0);
  let cumulativePct = 0;
  const radius = 38;
  const circumference = 2 * Math.PI * radius;

  const handleQuickSubmit = (e) => {
    e.preventDefault();
    const q = quickQuestion.trim();
    if (!q || !activeDoc) return;
    setQuickQuestion('');
    if (onQuickAsk) {
      onQuickAsk(q);
    } else {
      onNavigate('chat');
    }
  };

  const handleOrbVoice = () => {
    if (!activeDoc) {
      onTriggerUpload();
      return;
    }
    mic.toggle();
  };

  const orbState = !activeDoc
    ? 'disabled'
    : mic.listening
      ? 'listening'
      : isAsking || mic.status === 'processing'
        ? 'processing'
        : mic.error
          ? 'error'
          : 'idle';

  const nextIncompleteStep =
    latestRecSteps.find((s) => !latestCompletedIds.includes(s.step_id)) || latestRecSteps[0] || null;

  const weakTopic =
    (analytics?.topic_performance || []).find((tp) => Number(tp.quiz_avg_pct) < 75) || null;
  const adaptiveAction = analytics?.adaptive_actions?.[0] || null;
  const weakTopicCount = (analytics?.topic_performance || []).filter(
    (tp) => Number(tp.quiz_avg_pct) < 75
  ).length;

  const recentDocs = documents.slice(0, 3);
  const starterPrompts = buildOverviewStarters(activeDoc);

  return (
    <div className="view-scroll">
      <div className="overview-bento-page">
        {/* Top Workspace Header */}
        <div className="bento-greeting-bar">
          <div>
            <h1 className="overview-greeting-title">
              {userName
                ? `${formatGreetingPrefix()}, ${userName}.`
                : activeDoc
                  ? `Workspace: ${activeDoc.filename}`
                  : 'Ready to study your notes'}
              <span className="greeting-wave-star" aria-hidden="true">
                <Star size={24} fill="#F8D64E" stroke="#14121C" strokeWidth={1.6} />
              </span>
            </h1>
            <p className="overview-greeting-sub">
              <strong>Master every workshop.</strong>{' '}
              {activeDoc
                ? `Active source: ${activeDoc.filename}. Pick up from citations, recovery milestones, or spaced review.`
                : 'Pick up directly from your active notes, recovery milestones, or spaced review.'}
            </p>
          </div>

          <div className="greeting-actions-bar">
            <span className="overview-privacy-badge" title="Your documents, chats, and progress stay scoped to your account">
              <Lock size={13} />
              <span>Only your files and scores</span>
            </span>
            {activeDoc ? (
              <div className="active-context-pill" title={`Indexed from ${activeDoc.filename}`}>
                <CheckCircle2 size={14} />
                <span className="mono-num">
                  {activeDoc.passage_count} passages indexed
                  {activeDoc.uploaded_at ? ` · ${formatDocDate(activeDoc.uploaded_at)}` : ''}
                </span>
              </div>
            ) : (
              <div className="active-context-pill empty">
                <FileText size={14} />
                <span>Upload PDF or TXT notes to start</span>
              </div>
            )}

            <button type="button" className="btn btn-primary btn-sm" onClick={onTriggerUpload}>
              <Upload size={14} />
              <span>{activeDoc ? 'Replace notes' : 'Upload notes'}</span>
            </button>
          </div>
        </div>

        {/* Top Workspace Header */}
        <div className="dashboard-bento-grid">
          {/* LEFT COLUMN (4 cols): 2x2 Spatial Color Stats + Recent Docs + Continue Learning */}
          <div className="bento-col bento-col-left">
            <section className="stats-2x2-grid" aria-label="Measured learning statistics">
              <SpatialCard
                as="button"
                type="button"
                className="bento-stat-tile tile-soft-gray"
                onClick={() => onNavigate('documents')}
              >
                <div className="stat-tile-top">
                  <span className="stat-icon-circle">
                    <FileText size={15} />
                  </span>
                  <ArrowUpRight size={14} className="tile-arrow-subtle" />
                </div>
                <div className="stat-tile-body">
                  <span className="stat-tile-label">Uploaded handouts</span>
                  <strong className="stat-tile-value">
                    <AnimatedCounter value={docCount} padZero />
                  </strong>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="bento-stat-tile tile-golden-yellow"
                onClick={() => onNavigate(weakTopicCount > 0 ? 'analytics' : 'recovery')}
              >
                <div className="stat-tile-top">
                  <span className="stat-icon-circle">
                    <GraduationCap size={15} />
                  </span>
                  <ArrowUpRight size={14} className="tile-arrow-subtle" />
                </div>
                <div className="stat-tile-body">
                  <span className="stat-tile-label">
                    {weakTopicCount > 0 ? 'Weak topics' : `Recovery (${recoverySessionsCount})`}
                  </span>
                  <strong className="stat-tile-value">
                    {weakTopicCount > 0 ? (
                      <AnimatedCounter value={weakTopicCount} padZero />
                    ) : analytics ? (
                      <AnimatedCounter value={analytics.recovery_completion_pct} suffix="%" />
                    ) : (
                      recoveryPct
                    )}
                  </strong>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="bento-stat-tile tile-periwinkle"
                onClick={() => onNavigate('quiz')}
              >
                <div className="stat-tile-top">
                  <span className="stat-icon-circle">
                    <Target size={15} />
                  </span>
                  <ArrowUpRight size={14} className="tile-arrow-subtle" />
                </div>
                <div className="stat-tile-body">
                  <span className="stat-tile-label">Quiz average</span>
                  <strong className="stat-tile-value">
                    {hasQuizAttempts ? (
                      <AnimatedCounter value={analytics.average_quiz_score_pct} suffix="%" />
                    ) : (
                      quizAvg
                    )}
                  </strong>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="bento-stat-tile tile-orchid-pink"
                onClick={() => onNavigate('flashcards')}
              >
                <div className="stat-tile-top">
                  <span className="stat-icon-circle">
                    <Layers size={15} />
                  </span>
                  <ArrowUpRight size={14} className="tile-arrow-subtle" />
                </div>
                <div className="stat-tile-body">
                  <span className="stat-tile-label">Flashcards ready</span>
                  <strong className="stat-tile-value">
                    <AnimatedCounter value={flashcardsReviewed} denominator={flashcardsTotal} />
                  </strong>
                </div>
              </SpatialCard>
            </section>

            {/* Secondary Database-Backed Telemetry Strip */}
            {analytics && (
              <div className="omega-secondary-telemetry" data-testid="omega-secondary-telemetry">
                <span className="telemetry-chip">
                  <strong><AnimatedCounter value={analytics.passages_count ?? 0} /></strong> indexed passages
                </span>
                <span className="telemetry-chip">
                  <strong><AnimatedCounter value={analytics.completed_sessions_count ?? 0} /></strong> completed sessions
                </span>
                <span className="telemetry-chip">
                  <strong><AnimatedCounter value={analytics.mastered_topics_count ?? 0} /></strong> mastered topics
                </span>
                <span className="telemetry-chip">
                  <strong><AnimatedCounter value={analytics.study_streak_days ?? 0} />d</strong> study streak
                </span>
              </div>
            )}

            {/* Recent Documents Bento Card */}
            <section className="bento-card bento-docs-card depth-level-2" aria-label="Recent handouts">
              <div className="bento-card-head">
                <div className="docs-head-with-art">
                  <FloatingDocumentStack compact countLabel={activeDoc?.source_type?.toUpperCase() || 'PDF'} />
                  <h2>Recent handouts</h2>
                </div>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate('documents')}
                >
                  <span>Library</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {recentDocs.length > 0 ? (
                <div className="recent-docs-list">
                  {recentDocs.map((doc) => {
                    const isCurrent = activeDoc?.doc_id === doc.doc_id;
                    return (
                      <button
                        key={doc.doc_id}
                        type="button"
                        className={`recent-doc-row ${isCurrent ? 'active' : ''}`}
                        onClick={() => onNavigate('documents')}
                      >
                        <span className="recent-doc-icon">
                          <FileText size={15} />
                        </span>
                        <span className="recent-doc-info">
                          <strong>{doc.filename}</strong>
                          <small className="mono-num">
                            v{doc.version || 1} · {doc.source_type?.toUpperCase()} · {doc.passage_count} passages
                          </small>
                        </span>
                        {isCurrent && <span className="mini-active-tag">Active</span>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="bento-empty-mini">
                  <p>No handouts uploaded yet.</p>
                  <div className="mini-action-row">
                    <button type="button" className="btn btn-primary btn-sm" onClick={onTriggerUpload}>
                      <Upload size={13} />
                      <span>Upload PDF/TXT</span>
                    </button>
                    {onOpenPasteModal && (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenPasteModal}>
                        <ClipboardPaste size={13} />
                        <span>Paste</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Continue Learning Card */}
            <section className="bento-card bento-continue-card" aria-label="Continue learning">
              <div className="bento-card-head">
                <h2>Continue learning</h2>
              </div>
              {latestRecovery ? (
                <button
                  type="button"
                  className="continue-bento-btn"
                  onClick={() => onNavigate('recovery')}
                >
                  <div className="continue-icon-pill">
                    <GraduationCap size={18} />
                  </div>
                  <div className="continue-body">
                    <div className="continue-title">{latestRecovery.topic}</div>
                    <div className="continue-bar-wrap">
                      <div className="continue-bar-track">
                        <div className="continue-bar-fill" style={{ width: `${latestRecPct}%` }} />
                      </div>
                      <span className="mono-num">
                        {latestRecPct}% ({latestDoneCount}/{latestTotalCount} steps)
                      </span>
                    </div>
                  </div>
                  <ArrowRight size={17} />
                </button>
              ) : activeDoc ? (
                <button
                  type="button"
                  className="continue-bento-btn"
                  onClick={() => onNavigate('chat')}
                >
                  <div className="continue-icon-pill">
                    <BookOpen size={18} />
                  </div>
                  <div className="continue-body">
                    <div className="continue-title">Chat with {activeDoc.filename}</div>
                    <div className="continue-sub">
                      {activeDoc.passage_count} passages indexed · Verify citations in AI Chat
                    </div>
                  </div>
                  <ArrowRight size={17} />
                </button>
              ) : (
                <p className="muted-sm">Upload notes to unlock guided session recovery.</p>
              )}
            </section>
          </div>

          {/* CENTER COLUMN (4 cols): Honest Progress Card + Milestone Card + Studio Bento */}
          <div className="bento-col bento-col-center">
            <section className="bento-card bento-activity-card" aria-label="Activity summary">
              <div className="bento-card-head">
                <div>
                  <span className="bento-sub-label">Measured progress</span>
                  <h2>{totalDonutUnits > 0 ? donutTitle : 'Active Source Summary'}</h2>
                </div>
                <span className="pill-subtle mono-num">
                  {totalDonutUnits > 0
                    ? donutTotalLabel
                    : activeDoc
                      ? `${activeDoc.passage_count} passages`
                      : 'No source'}
                </span>
              </div>

              {totalDonutUnits > 0 ? (
                <div className="donut-split-row">
                  <ProgressRing
                    percentage={donutPct}
                    size={96}
                    strokeWidth={11}
                    label={donutTitle}
                    segments={donutSegments}
                  />

                  <ul className="donut-legend-list">
                    {donutSegments.map((seg) => (
                      <li key={seg.label} className="donut-legend-row">
                        <span className="legend-dot" style={{ backgroundColor: seg.color }} />
                        <span className="legend-name">{seg.label}</span>
                        <strong className="legend-val">
                          {Math.round((seg.count / totalDonutUnits) * 100)}% ({seg.count})
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : activeDoc ? (
                <div className="source-readiness-summary" data-testid="source-readiness-summary">
                  <div className="diag-kv-row">
                    <span>Indexed source</span>
                    <span><strong>{activeDoc.filename}</strong> ({activeDoc.source_type?.toUpperCase()})</span>
                  </div>
                  <div className="diag-kv-row">
                    <span>Coverage ready</span>
                    <span className="mono-num">
                      {activeDoc.page_count ? `${activeDoc.page_count} pages · ` : ''}
                      {activeDoc.passage_count} passages
                    </span>
                  </div>
                  <div className="mini-action-row" style={{ marginTop: 10 }}>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => onNavigate('recovery')}>
                      Start Recovery Roadmap
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate('quiz')}>
                      Practice Quiz
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bento-empty-mini">
                  <p>Upload handouts, complete a recovery plan, or review flashcards to populate progress.</p>
                </div>
              )}
            </section>

            {/* Ink Black Featured Card — Study Next (Weak Topic / Adaptive Milestone) */}
            <section className="bento-card bento-black-milestone mile-sweep-card depth-level-3" aria-label="Study next recommendation">
              <div className="black-milestone-top">
                <div className="black-milestone-copy">
                  <span className="milestone-kicker">
                    {weakTopic || adaptiveAction ? 'Study next' : 'Your next milestone'}
                  </span>
                  <h2>
                    {weakTopic
                      ? `Revise ${weakTopic.topic}`
                      : adaptiveAction
                        ? adaptiveAction.title
                        : nextIncompleteStep
                          ? nextIncompleteStep.title
                          : activeDoc
                            ? 'Launch Missed Workshop Recovery'
                            : 'Upload Your First Handout'}
                  </h2>
                  <p>
                    {weakTopic
                      ? `${weakTopic.quiz_avg_pct}% accuracy across ${weakTopic.attempts} quiz attempt${weakTopic.attempts === 1 ? '' : 's'}. Review flashcards then re-quiz.${activeDoc ? ` Source: ${activeDoc.filename}.` : ''}`
                      : adaptiveAction
                        ? adaptiveAction.reason
                        : latestRecovery
                          ? `${latestRecovery.topic} · ${latestDoneCount}/${latestTotalCount} steps completed`
                          : activeDoc
                            ? `Turn ${activeDoc.filename} into a 5–60 min structured catch-up roadmap.`
                            : 'Add text-based PDF or TXT notes to begin grounded learning.'}
                  </p>
                </div>
                <div className="star-orbit-wrap" aria-hidden="true">
                  <span className="star-orbit-ringd" />
                  <span className="star-orbit-core">
                    <MilestoneStarIllustration className="milestone-svg" />
                  </span>
                </div>
              </div>

              <div className="black-milestone-footer">
                <div className="mini-action-row">
                  <button
                    type="button"
                    className="btn hero-btn-light btn-sm"
                    onClick={() => {
                      if (weakTopic && activeDoc && onQuickAsk) {
                        onQuickAsk(`Help me revise ${weakTopic.topic} from my notes`);
                      } else if (adaptiveAction?.target_view) {
                        onNavigate(adaptiveAction.target_view);
                      } else if (activeDoc || latestRecovery) {
                        onNavigate('recovery');
                      } else {
                        onTriggerUpload();
                      }
                    }}
                  >
                    <span>
                      {weakTopic && activeDoc
                        ? 'Ask AI Tutor'
                        : activeDoc || latestRecovery
                          ? 'Open Recovery'
                          : 'Upload Handout'}
                    </span>
                    <ArrowUpRight size={15} />
                  </button>
                  {weakTopic && (
                    <button
                      type="button"
                      className="btn hero-btn-ghost-dark btn-sm"
                      onClick={() => onNavigate('flashcards')}
                    >
                      Flashcards
                    </button>
                  )}
                </div>
                <span className="milestone-real-badge">
                  {analytics?.quiz_attempts_count ? `${analytics.quiz_attempts_count} quizzes recorded` : 'Ready to start'}
                </span>
              </div>
            </section>

            {/* Colorful Studio Bento 2x2 with Spatial Tilt */}
            <section className="studio-mini-bento" aria-label="Learning Studio tools">
              <SpatialCard
                as="button"
                type="button"
                className="studio-feature-tile tile-orange"
                onClick={() => onNavigate('quiz')}
              >
                <div className="studio-tile-head">
                  <span className="studio-tile-pill">Quiz Lab</span>
                  <BrainCircuit size={16} />
                </div>
                <QuizTrophyIllustration className="studio-tile-art" />
                <div className="studio-tile-foot">
                  <strong>Test Yourself</strong>
                  <small>Deterministic + AI feedback</small>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="studio-feature-tile tile-lavender"
                onClick={() => onNavigate('mindmap')}
              >
                <div className="studio-tile-head">
                  <span className="studio-tile-pill">Mind Maps</span>
                  <GitBranch size={16} />
                </div>
                <ConnectedNetworkIllustration className="studio-tile-art" />
                <div className="studio-tile-foot">
                  <strong>Concept Graph</strong>
                  <small>Node-linked evidence</small>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="studio-feature-tile tile-pink"
                onClick={() => onNavigate('flashcards')}
              >
                <div className="studio-tile-head">
                  <span className="studio-tile-pill">Flashcards</span>
                  <Layers size={16} />
                </div>
                <FlashcardDeckIllustration className="studio-tile-art" />
                <div className="studio-tile-foot">
                  <strong>Active Recall</strong>
                  <small>3D SM-2 interval review</small>
                </div>
              </SpatialCard>

              <SpatialCard
                as="button"
                type="button"
                className="studio-feature-tile tile-yellow"
                onClick={() => {
                  if (onSelectStudioTab) {
                    onSelectStudioTab('notes');
                  } else {
                    onNavigate('studio');
                  }
                }}
              >
                <div className="studio-tile-head">
                  <span className="studio-tile-pill">Study Notes</span>
                  <BookOpen size={16} />
                </div>
                <OpenNotebookIllustration className="studio-tile-art" />
                <div className="studio-tile-foot">
                  <strong>AI Guides &amp; Tutor</strong>
                  <small>One-page synthesis</small>
                </div>
              </SpatialCard>
            </section>
          </div>

          {/* RIGHT COLUMN (4 cols): Authoritative AI Orb Assistant Panel + Real Learning Roadmap */}
          <div className="bento-col bento-col-right">
            <section className="bento-card bento-assistant-panel" aria-label="AI Assistant panel">
              <div className="assistant-panel-head">
                <div className="assistant-head-title">
                  <MessageSquareText size={16} />
                  <h2>AI Assistant</h2>
                </div>
                <span className="assistant-model-badge" title={`Active Groq model: ${modelId}`}>
                  {modelId.split('/').pop()}
                </span>
              </div>

              <AIOrb
                state={orbState}
                size="lg"
                caption={
                  mic.listening
                    ? mic.interimTranscript
                      ? `Listening: “${mic.interimTranscript}”`
                      : 'Listening to your question…'
                    : isAsking
                      ? 'Searching notes via Hybrid RAG…'
                      : activeDoc
                        ? `Ready on ${activeDoc.filename}`
                        : 'Upload or paste workshop notes first'
                }
                canListen={Boolean(activeDoc) && !isAsking && !isUploading}
                listening={mic.listening}
                onUploadClick={onTriggerUpload}
                onVoiceClick={handleOrbVoice}
                onOpenChatClick={() => onNavigate('chat')}
                onOpenVoiceTutorClick={() => onNavigate('voice_tutor')}
              />

              <div className="omega-orb-launch-pills">
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => onNavigate('voice_tutor')}
                  data-testid="overview-open-voice-tutor"
                >
                  <AudioLines size={13} /> Voice Tutor
                </button>
                <button
                  type="button"
                  className="secondary-btn compact-btn"
                  onClick={() => onNavigate('lessons')}
                  data-testid="overview-open-visual-lessons"
                >
                  <Sparkles size={13} /> Visual Lessons
                </button>
              </div>

              {mic.error && <div className="orb-voice-msg">{mic.error}</div>}

              <form className="orb-quick-form" onSubmit={handleQuickSubmit}>
                <input
                  type="text"
                  className="orb-quick-input"
                  value={quickQuestion}
                  onChange={(e) => setQuickQuestion(e.target.value)}
                  placeholder={
                    activeDoc
                      ? `Ask about ${activeDoc.filename}...`
                      : 'Load notes first to ask a question...'
                  }
                  disabled={!activeDoc || isAsking || isUploading}
                  aria-label="Quick question to AI Assistant"
                />
                <button
                  type="submit"
                  className="orb-send-circle"
                  disabled={!activeDoc || !quickQuestion.trim() || isAsking || isUploading}
                  aria-label="Send quick question"
                  title="Ask AI Chat"
                >
                  <Send size={15} />
                </button>
              </form>

              {starterPrompts.length > 0 && (
                <div className="orb-suggestions-row">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      className="orb-suggestion-pill"
                      disabled={!activeDoc || isAsking || isUploading}
                      onClick={() => (onQuickAsk ? onQuickAsk(prompt) : onNavigate('chat'))}
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Real Learning Roadmap */}
            <section className="bento-card bento-roadmap-card" aria-label="Learning roadmap">
              <div className="bento-card-head">
                <div>
                  <span className="bento-sub-label">Guided recovery</span>
                  <h2>Learning Roadmap</h2>
                </div>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate('recovery')}
                >
                  <span>Full view</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {latestRecSteps.length > 0 ? (
                <ol className="mini-roadmap-list">
                  {latestRecSteps.slice(0, 4).map((step, idx) => {
                    const isDone = latestCompletedIds.includes(step.step_id);
                    const isCurrent = !isDone && nextIncompleteStep?.step_id === step.step_id;
                    return (
                      <li
                        key={step.step_id}
                        className={`mini-roadmap-item ${isDone ? 'done' : isCurrent ? 'current' : ''}`}
                      >
                        <span className="roadmap-step-badge">{isDone ? '✓' : idx + 1}</span>
                        <div className="roadmap-step-copy">
                          <strong>{step.title}</strong>
                          <small>{step.category}</small>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <div className="bento-empty-mini">
                  <p>
                    No recovery roadmap yet. Generate a structured plan from your uploaded handouts.
                  </p>
                  <div className="mini-action-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => onNavigate('recovery')}
                    >
                      <Compass size={14} />
                      <span>Build Roadmap</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('quiz')}
                    >
                      <BrainCircuit size={14} />
                      <span>Custom Quiz</span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
