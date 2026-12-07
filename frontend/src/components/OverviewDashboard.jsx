import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  AudioLines,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  MessageSquareText,
  Send,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';
import { useSpeechRecognition } from '../utils/speechController';
import AIOrb from './bento/AIOrb';
import { MotionCard, MotionNumber, MotionText } from './motion/MotionEngine';
import ProgressRing from './spatial/ProgressRing';
import WeeklyActivityChart from './spatial/WeeklyActivityChart';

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

const DOC_TINTS = ['sage', 'lavender', 'sand'];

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

  // Honest progress visualization using Ember orange + amber + graphite ramp
  let donutTitle = 'Study progress';
  let donutTotalLabel = 'No activity yet';
  let donutPct = 0;
  let donutSegments = [];

  if (latestTotalCount > 0) {
    donutTitle = 'Recovery Plan Completion';
    donutTotalLabel = `${latestDoneCount}/${latestTotalCount} steps`;
    donutPct = latestRecPct;
    donutSegments = [
      { label: 'Completed steps', count: latestDoneCount, color: '#FF6B00' },
      { label: 'Remaining steps', count: Math.max(0, latestTotalCount - latestDoneCount), color: '#E6DFD7' },
    ];
  } else if (flashcardsTotal > 0) {
    donutTitle = 'Flashcard Deck Progress';
    donutTotalLabel = `${flashcardsReviewed}/${flashcardsTotal} cards`;
    donutPct = Math.round((flashcardsReviewed / flashcardsTotal) * 100);
    donutSegments = [
      { label: 'Reviewed cards', count: flashcardsReviewed, color: '#FF6B00' },
      { label: 'Due / unreviewed', count: Math.max(0, flashcardsTotal - flashcardsReviewed), color: '#FFB347' },
    ];
  } else if (documents.length > 1) {
    const pdfCount = documents.filter((d) => d.source_type === 'pdf').length;
    const txtCount = documents.filter((d) => d.source_type === 'txt').length;
    const pastedCount = documents.filter((d) => d.source_type === 'pasted').length;
    donutTitle = 'Study progress';
    donutTotalLabel = `${documents.length} sources`;
    donutPct = 100;
    donutSegments = [
      { label: 'PDF handouts', count: pdfCount, color: '#FF6B00' },
      { label: 'TXT notes', count: txtCount, color: '#FFB347' },
      { label: 'Pasted text', count: pastedCount, color: '#C2410C' },
    ].filter((s) => s.count > 0);
  }

  const totalDonutUnits = donutSegments.reduce((acc, s) => acc + s.count, 0);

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

  const weakTopic =
    (analytics?.topic_performance || []).find((tp) => Number(tp.quiz_avg_pct) < 75) || null;
  const adaptiveAction = analytics?.adaptive_actions?.[0] || null;
  const recentDocs = documents.slice(0, 3);
  const starterPrompts = buildOverviewStarters(activeDoc);

  return (
    <div className="view-scroll">
      <div className="haven-overview-page">
        {/* Clean Editorial Greeting Header */}
        <div className="haven-greeting-bar">
          <div>
            <h1 className="overview-greeting-title">
              <MotionText variant="mask">
                {userName
                  ? `Hello, ${userName}`
                  : activeDoc
                    ? `Workspace: ${activeDoc.filename}`
                    : 'Hello, learner'}
              </MotionText>
            </h1>
            <p className="overview-greeting-sub">
              <span>Master every workshop.</span>{' '}
              {userName ? `Signed in as ${userName}. ` : ''}
              {activeDoc
                ? `Explore ${activeDoc.filename} citations, recovery progress, and active recall.`
                : 'Explore your knowledge, uploaded handouts, and learning activity.'}
            </p>
          </div>

          <div className="greeting-actions-bar">
            {activeDoc ? (
              <span className="pill-subtle mono-num" title={`Indexed from ${activeDoc.filename}`}>
                {activeDoc.passage_count} passages indexed
                {activeDoc.uploaded_at ? ` · ${formatDocDate(activeDoc.uploaded_at)}` : ''}
              </span>
            ) : (
              <span className="pill-subtle">Upload PDF or TXT notes to start</span>
            )}
          </div>
        </div>

        {/* Row 1: Spacious White Stat Cards with Small Pastel Circular Icons */}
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
              <span className="haven-icon-circle tone-sage">
                <FileText size={15} strokeWidth={1.65} />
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
              <span className="haven-icon-circle tone-lavender">
                <Target size={15} strokeWidth={1.65} />
              </span>
              <span className="stat-tile-label">Quiz average</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <strong className="stat-tile-value">
                {hasQuizAttempts ? (
                  <MotionNumber value={analytics.average_quiz_score_pct} suffix="%" />
                ) : (
                  quizAvg
                )}
              </strong>
              <span className="haven-stat-meta mono-num">
                {analytics?.quiz_attempts_count ? `${analytics.quiz_attempts_count} attempts` : 'Not tested yet'}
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
              <span className="haven-icon-circle tone-sand">
                <Layers size={15} strokeWidth={1.65} />
              </span>
              <span className="stat-tile-label">Flashcards</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <strong className="stat-tile-value">
                <MotionNumber value={flashcardsReviewed} denominator={flashcardsTotal} />
              </strong>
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
              <span className="haven-icon-circle tone-blue">
                <GraduationCap size={15} strokeWidth={1.65} />
              </span>
              <span className="stat-tile-label">Recovery ({recoverySessionsCount})</span>
              <ArrowUpRight size={14} className="tile-arrow-subtle" />
            </div>
            <div className="haven-stat-bottom">
              <strong className="stat-tile-value">
                {analytics ? (
                  <MotionNumber value={analytics.recovery_completion_pct} suffix="%" />
                ) : (
                  recoveryPct
                )}
              </strong>
              <span className="haven-stat-meta mono-num">
                {analytics?.study_streak_days ? `${analytics.study_streak_days}d streak` : 'Plan progress'}
              </span>
            </div>
          </MotionCard>
        </section>

        {/* Row 2: Learning Activity Striped Bar Chart (62%) + Study Progress Donut (38%) */}
        <div className="haven-charts-grid bento-col-center">
          <WeeklyActivityChart documents={documents} analytics={analytics} />

          <section className="haven-card haven-donut-card" aria-label="Study progress">
            <div className="haven-card-head">
              <div>
                <h2>{totalDonutUnits > 0 ? donutTitle : 'Active Source Summary'}</h2>
                <p className="haven-card-sub">
                  {totalDonutUnits > 0 ? donutTotalLabel : 'Learning overview'}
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
        </div>

        {/* Row 3: Recent Handouts + Learning Studio & Compact AI Assistant Launcher */}
        <div className="haven-lower-grid bento-col-right">
          <div className="haven-lower-left">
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
                          <FileText size={16} strokeWidth={1.6} />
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
                        <span>Paste Notes</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Dark Graphite Spotlight Next Step / Continue Learning Card */}
            {(weakTopic || adaptiveAction || latestRecovery) && (
              <section className="haven-card haven-continue-strip ember-spotlight-card" aria-label="Recommended revision">
                <div className="haven-continue-copy">
                  <span className="haven-tag-quiet">
                    {weakTopic || adaptiveAction ? 'Recommended next' : 'Continue learning'}
                  </span>
                  <h3>
                    {weakTopic
                      ? `Revise ${weakTopic.topic}`
                      : adaptiveAction
                        ? adaptiveAction.title || adaptiveAction.action
                        : latestRecovery.topic}
                  </h3>
                  <p className="muted-sm">
                    {weakTopic
                      ? `${weakTopic.quiz_avg_pct}% accuracy across ${weakTopic.attempts} quiz attempt${weakTopic.attempts === 1 ? '' : 's'}.`
                      : adaptiveAction
                        ? adaptiveAction.reason
                        : `${latestRecPct}% completed (${latestDoneCount}/${latestTotalCount} steps)`}
                  </p>
                </div>
                <div className="mini-action-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      if (weakTopic && activeDoc && onQuickAsk) {
                        onQuickAsk(`Help me revise ${weakTopic.topic} from my notes`);
                      } else if (adaptiveAction?.target_view) {
                        onNavigate(adaptiveAction.target_view);
                      } else {
                        onNavigate('recovery');
                      }
                    }}
                  >
                    <span>{weakTopic && activeDoc ? 'Ask AI Tutor' : 'Open Plan'}</span>
                    <ArrowUpRight size={14} />
                  </button>
                </div>
              </section>
            )}
          </div>

          <div className="haven-lower-right">
            <section className="haven-card haven-list-card" aria-label="Learning Studio tools">
              <div className="haven-card-head">
                <h2>Learning studio</h2>
                <button
                  type="button"
                  className="text-link-btn"
                  onClick={() => onNavigate('studio_hub')}
                >
                  <span>All tools</span>
                  <ArrowRight size={14} />
                </button>
              </div>

              <div className="haven-rows-list">
                <button type="button" className="haven-list-row" onClick={() => onNavigate('quiz')}>
                  <span className="haven-icon-circle tone-sage">
                    <BrainCircuit size={15} strokeWidth={1.65} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Quiz Lab</strong>
                    <small>Deterministic &amp; AI-graded practice</small>
                  </span>
                  <ArrowUpRight size={15} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row" onClick={() => onNavigate('flashcards')}>
                  <span className="haven-icon-circle tone-lavender">
                    <Layers size={15} strokeWidth={1.65} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Flashcards</strong>
                    <small>SM-2 active recall cards</small>
                  </span>
                  <ArrowUpRight size={15} className="haven-row-arrow" />
                </button>

                <button type="button" className="haven-list-row" onClick={() => onNavigate('mindmap')}>
                  <span className="haven-icon-circle tone-sand">
                    <GitBranch size={15} strokeWidth={1.65} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>Mind Maps</strong>
                    <small>Connected handout graph</small>
                  </span>
                  <ArrowUpRight size={15} className="haven-row-arrow" />
                </button>

                <button
                  type="button"
                  className="haven-list-row"
                  onClick={() => (onSelectStudioTab ? onSelectStudioTab('tutor') : onNavigate('studio'))}
                >
                  <span className="haven-icon-circle tone-blue">
                    <BookOpen size={15} strokeWidth={1.65} />
                  </span>
                  <span className="haven-row-copy">
                    <strong>AI Tutor</strong>
                    <small>Exam prep &amp; study notes</small>
                  </span>
                  <ArrowUpRight size={15} className="haven-row-arrow" />
                </button>
              </div>
            </section>

            {/* Compact AI Assistant Quick Launcher (Replaces bloated full-column orb) */}
            <section className="haven-card haven-assistant-compact" aria-label="AI Assistant quick launcher">
              <div className="haven-assistant-compact-head">
                <div className="haven-assistant-orb-mini">
                  <AIOrb
                    state={orbState}
                    size="sm"
                    caption={mic.listening ? 'Listening…' : isAsking ? 'Retrieving…' : ''}
                    canListen={Boolean(activeDoc) && !isAsking && !isUploading}
                    listening={mic.listening}
                    onUploadClick={onTriggerUpload}
                    onVoiceClick={handleOrbVoice}
                    onOpenChatClick={() => onNavigate('chat')}
                    onOpenVoiceTutorClick={() => onNavigate('voice_tutor')}
                  />
                </div>
                <div className="haven-assistant-compact-copy">
                  <div className="haven-assistant-title-row">
                    <MessageSquareText size={15} />
                    <h2>AI Assistant</h2>
                    <span className="pill-subtle mono-num">{modelId.split('/').pop()}</span>
                  </div>
                  <p className="muted-sm">
                    {activeDoc ? `Ask about ${activeDoc.filename} or launch Voice Tutor.` : 'Load notes first to ask cited questions.'}
                  </p>
                  <div className="mini-action-row">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('voice_tutor')}
                      data-testid="overview-open-voice-tutor"
                    >
                      <AudioLines size={13} /> Voice Tutor
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('lessons')}
                      data-testid="overview-open-visual-lessons"
                    >
                      <Sparkles size={13} /> Visual Lessons
                    </button>
                  </div>
                </div>
              </div>

              {mic.error && <div className="orb-voice-msg">{mic.error}</div>}

              <form className="orb-quick-form" onSubmit={handleQuickSubmit}>
                <input
                  type="text"
                  className="orb-quick-input"
                  value={quickQuestion}
                  onChange={(e) => setQuickQuestion(e.target.value)}
                  placeholder={activeDoc ? `Ask about ${activeDoc.filename}` : 'Load notes first'}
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
                  <Send size={14} />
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
          </div>
        </div>
      </div>
    </div>
  );
}
