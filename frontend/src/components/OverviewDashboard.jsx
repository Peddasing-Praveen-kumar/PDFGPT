import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookMarked,
  BookOpen,
  BrainCircuit,
  ClipboardPaste,
  Compass,
  FileText,
  FlaskConical,
  GitBranch,
  GraduationCap,
  Layers,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';
import { MotionCard, MotionNumber, MotionText } from './motion/MotionEngine';
import { HybridCard, PaperGlassButton } from './ui/PaperGlass';
import LiquidWaveButton from './retro/LiquidWaveButton';
import ProgressRing from './spatial/ProgressRing';
import WeeklyActivityChart from './spatial/WeeklyActivityChart';

function formatDocDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

const DOC_TINTS = ['amber', 'peach', 'stone'];

export default function OverviewDashboard({
  activeDoc,
  documents,
  analyticsData,
  analyticsLoading = false,
  userName = '',
  onNavigate,
  onSelectStudioTab,
  onTriggerUpload,
  onOpenPasteModal,
}) {
  const [localAnalytics, setLocalAnalytics] = useState(null);
  const [localLoading, setLocalLoading] = useState(analyticsData === undefined);
  const reqSeqRef = React.useRef(0);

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
  const passagesCount = analytics?.passages_count ?? activeDoc?.passage_count ?? 0;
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

  let donutTitle = 'Study progress';
  let donutTotalLabel = 'No activity yet';
  let donutPct = 0;
  let donutSegments = [];

  if (latestTotalCount > 0) {
    donutTitle = 'Recovery Plan Completion';
    donutTotalLabel = `${latestDoneCount}/${latestTotalCount} steps`;
    donutPct = latestRecPct;
    donutSegments = [
      { label: 'Completed steps', count: latestDoneCount, color: '#F97316' },
      { label: 'Remaining steps', count: Math.max(0, latestTotalCount - latestDoneCount), color: '#E8E3DC' },
    ];
  } else if (flashcardsTotal > 0) {
    donutTitle = 'Flashcard Deck Progress';
    donutTotalLabel = `${flashcardsReviewed}/${flashcardsTotal} cards`;
    donutPct = Math.round((flashcardsReviewed / flashcardsTotal) * 100);
    donutSegments = [
      { label: 'Reviewed cards', count: flashcardsReviewed, color: '#F97316' },
      { label: 'Due / unreviewed', count: Math.max(0, flashcardsTotal - flashcardsReviewed), color: '#FFB86B' },
    ];
  } else if (documents.length > 1) {
    const pdfCount = documents.filter((d) => d.source_type === 'pdf').length;
    const txtCount = documents.filter((d) => d.source_type === 'txt').length;
    const pastedCount = documents.filter((d) => d.source_type === 'pasted').length;
    donutTitle = 'Study progress';
    donutTotalLabel = `${documents.length} sources`;
    donutPct = 100;
    donutSegments = [
      { label: 'PDF handouts', count: pdfCount, color: '#F97316' },
      { label: 'TXT notes', count: txtCount, color: '#FFB86B' },
      { label: 'Pasted text', count: pastedCount, color: '#C2410C' },
    ].filter((s) => s.count > 0);
  }

  const totalDonutUnits = donutSegments.reduce((acc, s) => acc + s.count, 0);

  const weakTopic =
    (analytics?.topic_performance || []).find((tp) => Number(tp.quiz_avg_pct) < 75) || null;
  const adaptiveAction = analytics?.adaptive_actions?.[0] || null;
  const recentDocs = documents.slice(0, 4);

  return (
    <div className="view-scroll">
      <div className="haven-overview-page overview-reconstructed">
        {/* Compact Workspace Title Row */}
        <header className="haven-greeting-bar">
          <div>
            <h1 className="overview-greeting-title">
              <MotionText variant="mask">
                {userName
                  ? `Welcome back, ${userName.trim().split(/\s+/)[0]}.`
                  : activeDoc
                    ? `Workspace: ${activeDoc.filename}`
                    : 'PDFGPT Overview'}
              </MotionText>
            </h1>
            <p className="overview-greeting-sub font-sketch text-lg text-slate-500 relative inline-block">
              Ask Your PDFs Anything.
              <svg className="w-full h-2.5 text-[#60A5FA] opacity-75 block -mt-0.5" viewBox="0 0 120 10" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 5 Q 60 10 120 5" stroke="currentColor" strokeWidth="3" fill="none" />
              </svg>
            </p>
          </div>

          <div className="greeting-actions-bar">
            {activeDoc ? (
              <span className="pill-subtle mono-num rounded-xl border-2 border-black bg-[#FEFCE8] px-3 py-1 font-bold text-black shadow-[2px_2px_0px_#000]" title={`Indexed from ${activeDoc.filename}`}>
                {activeDoc.passage_count} passages indexed
                {activeDoc.uploaded_at ? ` · ${formatDocDate(activeDoc.uploaded_at)}` : ''}
              </span>
            ) : (
              <span className="pill-subtle rounded-xl border-2 border-black bg-white/80 px-3 py-1 font-bold">No handout indexed</span>
            )}
            <PaperGlassButton
              type="button"
              size="sm"
              variant="secondary"
              data-testid="overview-open-explorer"
              icon={<Compass size={14} />}
              onClick={() => onNavigate('explorer')}
            >
              3D Knowledge Explorer
            </PaperGlassButton>
          </div>
        </header>

        {/* Row 1: Four Focused Metric Cards */}
        <section className="stats-2x2-grid haven-kpi-row" aria-label="Measured learning statistics">
          <MotionCard
            as="button"
            type="button"
            popIn
            staggerIndex={0}
            className="haven-stat-card haven-stagger"
            style={{ '--stagger-i': 0 }}
            onClick={() => onNavigate('documents')}
          >
            <div className="haven-stat-top">
              <span className="haven-icon-circle tone-peach">
                <FileText size={16} strokeWidth={1.5} />
              </span>
              <span className="stat-tile-label">Uploaded handouts</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <strong className="stat-tile-value">
                <MotionNumber value={docCount} padZero />
              </strong>
              <span className="haven-stat-meta mono-num">{passagesCount} passages</span>
            </div>
          </MotionCard>

          <MotionCard
            as="button"
            type="button"
            popIn
            staggerIndex={1}
            className="haven-stat-card haven-stagger"
            style={{ '--stagger-i': 1 }}
            onClick={() => onNavigate('quiz')}
          >
            <div className="haven-stat-top">
              <span className="haven-icon-circle tone-amber">
                <Target size={16} strokeWidth={1.5} />
              </span>
              <span className="stat-tile-label">Quiz average</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <div className="haven-stat-ring-row">
                <strong className="stat-tile-value">
                  {hasQuizAttempts ? (
                    <MotionNumber value={analytics.average_quiz_score_pct} suffix="%" />
                  ) : (
                    quizAvg
                  )}
                </strong>
                {hasQuizAttempts && (
                  <ProgressRing
                    percentage={analytics.average_quiz_score_pct}
                    size={42}
                    strokeWidth={5.5}
                    strokeColor="#FF7918"
                    showCenterText={false}
                    label="Quiz accuracy"
                  />
                )}
              </div>
              <span className="haven-stat-meta mono-num">
                {analytics?.quiz_attempts_count ? `${analytics.quiz_attempts_count} attempts` : 'Not tested'}
              </span>
            </div>
          </MotionCard>

          <MotionCard
            as="button"
            type="button"
            popIn
            staggerIndex={2}
            className="haven-stat-card haven-stagger"
            style={{ '--stagger-i': 2 }}
            onClick={() => onNavigate('flashcards')}
          >
            <div className="haven-stat-top">
              <span className="haven-icon-circle tone-stone">
                <Layers size={16} strokeWidth={1.5} />
              </span>
              <span className="stat-tile-label">Flashcards</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <div className="haven-stat-ring-row">
                <strong className="stat-tile-value">
                  <MotionNumber value={flashcardsReviewed} denominator={flashcardsTotal} />
                </strong>
                {flashcardsTotal > 0 && (
                  <ProgressRing
                    percentage={Math.round((flashcardsReviewed / Math.max(1, flashcardsTotal)) * 100)}
                    size={42}
                    strokeWidth={5.5}
                    strokeColor="#3B82F6"
                    showCenterText={false}
                    label="Flashcard mastery"
                  />
                )}
              </div>
              <span className="haven-stat-meta mono-num">SM-2 reviewed</span>
            </div>
          </MotionCard>

          <MotionCard
            as="button"
            type="button"
            popIn
            staggerIndex={3}
            className="haven-stat-card haven-stagger"
            style={{ '--stagger-i': 3 }}
            onClick={() => onNavigate('recovery')}
          >
            <div className="haven-stat-top">
              <span className="haven-icon-circle tone-peach">
                <GraduationCap size={16} strokeWidth={1.5} />
              </span>
              <span className="stat-tile-label">Recovery ({recoverySessionsCount})</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <div className="haven-stat-ring-row">
                <strong className="stat-tile-value">
                  {analytics ? (
                    <MotionNumber value={analytics.recovery_completion_pct} suffix="%" />
                  ) : (
                    recoveryPct
                  )}
                </strong>
                {recoverySessionsCount > 0 && analytics && (
                  <ProgressRing
                    percentage={analytics.recovery_completion_pct}
                    size={42}
                    strokeWidth={5.5}
                    strokeColor="#10B981"
                    showCenterText={false}
                    label="Recovery progress"
                  />
                )}
              </div>
              <span className="haven-stat-meta mono-num">
                {analytics?.study_streak_days ? `${analytics.study_streak_days}d streak` : 'Plan progress'}
              </span>
            </div>
          </MotionCard>
        </section>

        {/* Row 2: Dedicated Continue Learning / Recommended Next Action Banner (HybridCard) */}
        <HybridCard
          as="section"
          interactive={false}
          delay={0.14}
          tint={weakTopic || adaptiveAction || latestRecovery ? 'orange' : 'yellow'}
          className={`haven-card haven-continue-strip ${(weakTopic || adaptiveAction || latestRecovery) ? 'ember-spotlight-card' : 'haven-continue-empty'}`}
          aria-label="Continue learning and recommended action"
        >
          <div className="haven-continue-copy">
            <span className="haven-tag-quiet">
              {weakTopic || adaptiveAction
                ? 'Recommended next'
                : latestRecovery
                  ? 'Continue learning'
                  : activeDoc
                    ? 'Ready to practice'
                    : 'Get started'}
            </span>
            <h2>
              {weakTopic
                ? `Revise ${weakTopic.topic}`
                : adaptiveAction
                  ? adaptiveAction.title || adaptiveAction.action
                  : latestRecovery
                    ? latestRecovery.topic
                    : activeDoc
                      ? `Continue with ${activeDoc.filename}`
                      : 'Upload workshop notes to begin'}
            </h2>
            <p className="muted-sm">
              {weakTopic
                ? `${weakTopic.quiz_avg_pct}% accuracy across ${weakTopic.attempts} quiz attempt${weakTopic.attempts === 1 ? '' : 's'}`
                : adaptiveAction
                  ? adaptiveAction.reason
                  : latestRecovery
                    ? `${latestRecPct}% completed (${latestDoneCount}/${latestTotalCount} steps)`
                    : activeDoc
                      ? `${activeDoc.passage_count} passages indexed for chat, recovery roadmaps, quizzes, and flashcards`
                      : 'Add a PDF handout, TXT file, or pasted lecture notes to populate your workspace'}
            </p>
          </div>

          <div className="mini-action-row">
            {weakTopic || adaptiveAction || latestRecovery ? (
              <LiquidWaveButton
                size="sm"
                initialLabel={latestRecovery ? 'Continue Plan' : 'Open Action'}
                hoverLabel="Start Now"
                icon={<ArrowUpRight size={14} />}
                onClick={() => {
                  if (adaptiveAction?.target_view) {
                    onNavigate(adaptiveAction.target_view);
                  } else if (weakTopic) {
                    onNavigate('quiz');
                  } else {
                    onNavigate('recovery');
                  }
                }}
              />
            ) : activeDoc ? (
              <>
                <LiquidWaveButton
                  size="sm"
                  initialLabel="Launch Recovery Plan"
                  hoverLabel="Open Roadmap"
                  icon={<ArrowUpRight size={14} />}
                  onClick={() => onNavigate('recovery')}
                />
                <PaperGlassButton
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => onNavigate('chat')}
                >
                  <span>Open AI Chat</span>
                </PaperGlassButton>
              </>
            ) : (
              <>
                <LiquidWaveButton
                  size="sm"
                  initialLabel="Upload PDF/TXT"
                  hoverLabel="Add Notes"
                  icon={<Upload size={14} />}
                  onClick={onTriggerUpload}
                />
                {onOpenPasteModal && (
                  <PaperGlassButton type="button" size="sm" variant="secondary" icon={<ClipboardPaste size={14} />} onClick={onOpenPasteModal}>
                    <span>Paste Notes</span>
                  </PaperGlassButton>
                )}
              </>
            )}
          </div>
        </HybridCard>

        {/* Independent Two-Column Dashboard Stack — Zero Unequal Row Gaps */}
        <div className="haven-masonry-columns">
          <div className="haven-col-left">
            <WeeklyActivityChart documents={documents} analytics={analytics} />

            <section className="haven-card haven-list-card" aria-label="Recent handouts">
              <div className="haven-card-head">
                <h2>Recent handouts</h2>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate('documents')}
                >
                  <span>See all</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              {recentDocs.length > 0 ? (
                <div className="haven-rows-list">
                  {recentDocs.map((doc, idx) => {
                    const isCurrent = activeDoc?.doc_id === doc.doc_id;
                    const tone = DOC_TINTS[idx % DOC_TINTS.length];
                    return (
                      <button
                        key={doc.doc_id}
                        type="button"
                        className={`haven-list-row ${isCurrent ? 'active' : ''}`}
                        onClick={() => onNavigate('documents')}
                      >
                        <span className={`haven-square-icon tone-${tone}`}>
                          <FileText size={16} strokeWidth={1.5} />
                        </span>
                        <span className="haven-row-copy">
                          <strong>{doc.filename}</strong>
                          <small className="mono-num">
                            {doc.source_type?.toUpperCase()} · {doc.passage_count} passages
                          </small>
                        </span>
                        {isCurrent && <span className="haven-active-chip">Active</span>}
                        <ArrowRight size={15} className="haven-row-arrow" />
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="haven-empty-inline">
                  <p>No handouts yet. Upload your first document.</p>
                  {onTriggerUpload && (
                    <PaperGlassButton
                      type="button"
                      size="sm"
                      variant="primary"
                      icon={<Upload size={13} />}
                      onClick={onTriggerUpload}
                    >
                      Upload
                    </PaperGlassButton>
                  )}
                </div>
              )}
            </section>
          </div>

          <div className="haven-col-right">
            <section className="haven-card haven-donut-card" aria-label="Study progress">
              <div className="haven-card-head">
                <div>
                  <h2>{totalDonutUnits > 0 ? donutTitle : 'Active Source Summary'}</h2>
                  <p className="haven-card-sub">
                    {totalDonutUnits > 0 ? donutTotalLabel : 'Workspace readiness'}
                  </p>
                </div>
                {totalDonutUnits > 0 && (
                  <span className="pill-subtle mono-num">{donutTotalLabel}</span>
                )}
              </div>

              {totalDonutUnits > 0 ? (
                <div className="haven-donut-wrap">
                  <ProgressRing
                    percentage={donutPct}
                    size={136}
                    strokeWidth={14}
                    label={donutTitle}
                    sublabel="Completed"
                    segments={donutSegments}
                  />
                  <ul className="haven-donut-legend">
                    {donutSegments.map((seg) => (
                      <li key={seg.label} className="haven-legend-item">
                        <span className="legend-dot" style={{ backgroundColor: seg.color }} />
                        <span className="legend-name">{seg.label}</span>
                        <strong className="mono-num">
                          {Math.round((seg.count / Math.max(1, totalDonutUnits)) * 100)}%
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : activeDoc ? (
                <div className="source-readiness-summary" data-testid="source-readiness-summary">
                  <div className="diag-kv-row">
                    <span>Indexed source</span>
                    <span>
                      <strong>{activeDoc.filename}</strong> ({activeDoc.source_type?.toUpperCase()})
                    </span>
                  </div>
                  <div className="diag-kv-row">
                    <span>Coverage ready</span>
                    <span className="mono-num">
                      {activeDoc.page_count ? `${activeDoc.page_count} pages · ` : ''}
                      {activeDoc.passage_count} passages
                    </span>
                  </div>
                  <div className="mini-action-row" style={{ marginTop: 12 }}>
                    <LiquidWaveButton
                      size="sm"
                      initialLabel="Start Recovery Roadmap"
                      hoverLabel="Open Roadmap"
                      onClick={() => onNavigate('recovery')}
                    />
                    <PaperGlassButton size="sm" variant="yellow" onClick={() => onNavigate('quiz')}>
                      Practice Quiz
                    </PaperGlassButton>
                  </div>
                </div>
              ) : (
                <div className="bento-empty-mini">
                  <p>No progress recorded yet. Activity appears after uploads, recovery milestones, or quizzes.</p>
                </div>
              )}
            </section>

            <section className="haven-card haven-list-card haven-studio-card" aria-label="Learning Studio tools">
              <div className="haven-card-head">
                <h2>Learning Studio</h2>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate('studio_hub')}
                >
                  <span>All tools</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="overview-studio-grid">
                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('voice_tutor')}>
                  <span className="haven-icon-circle tone-amber">
                    <AudioLines size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Live Voice Tutor</strong>
                    <small>Hands-free spoken tutoring</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button
                  type="button"
                  className="haven-list-row overview-studio-tile"
                  onClick={() => (onSelectStudioTab ? onSelectStudioTab('lessons') : onNavigate('studio'))}
                >
                  <span className="haven-icon-circle tone-peach">
                    <Sparkles size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Visual Lessons</strong>
                    <small>Narrated step slides</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('recovery')}>
                  <span className="haven-icon-circle tone-stone">
                    <GraduationCap size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Workshop Recovery</strong>
                    <small>Structured catch-up plans</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('quiz')}>
                  <span className="haven-icon-circle tone-peach">
                    <BrainCircuit size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Quiz Lab</strong>
                    <small>Practice &amp; Exam mode</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('flashcards')}>
                  <span className="haven-icon-circle tone-amber">
                    <Layers size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Flashcards</strong>
                    <small>SM-2 active recall decks</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('mindmap')}>
                  <span className="haven-icon-circle tone-stone">
                    <GitBranch size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Mind Maps</strong>
                    <small>Concept hierarchy graph</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button
                  type="button"
                  className="haven-list-row overview-studio-tile"
                  onClick={() => (onSelectStudioTab ? onSelectStudioTab('tutor') : onNavigate('studio'))}
                >
                  <span className="haven-icon-circle tone-peach">
                    <BookOpen size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>AI Tutor &amp; Exam Coach</strong>
                    <small>Guided prep &amp; mock checks</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button
                  type="button"
                  className="haven-list-row overview-studio-tile"
                  onClick={() => (onSelectStudioTab ? onSelectStudioTab('notes') : onNavigate('studio'))}
                >
                  <span className="haven-icon-circle tone-amber">
                    <BookMarked size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Study Notes</strong>
                    <small>Revision digests &amp; audio</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row overview-studio-tile" onClick={() => onNavigate('concept_lab')}>
                  <span className="haven-icon-circle tone-stone">
                    <FlaskConical size={15} strokeWidth={1.6} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Concept Labs</strong>
                    <small>Interactive simulators</small>
                  </span>
                  <ArrowUpRight size={14} className="haven-row-arrow" />
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
