import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  Compass,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  Send,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';
import AIOrb from './bento/AIOrb';
import {
  ConnectedNetworkIllustration,
  FlashcardDeckIllustration,
  MilestoneStarIllustration,
  OpenNotebookIllustration,
  QuizTrophyIllustration,
} from './bento/Illustrations';

function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning, learner.';
  if (hour < 17) return 'Good afternoon, learner.';
  return 'Good evening, learner.';
}

function formatDocDate(iso) {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function OverviewDashboard({
  activeDoc,
  documents,
  modelId = 'openai/gpt-oss-20b',
  isAsking = false,
  isUploading = false,
  onNavigate,
  onSelectStudioTab,
  onQuickAsk,
  onTriggerUpload,
  onOpenPasteModal,
}) {
  const [analytics, setAnalytics] = useState(null);
  const [quickQuestion, setQuickQuestion] = useState('');
  const [orbListening, setOrbListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState('');

  useEffect(() => {
    let active = true;
    fetchAnalytics()
      .then((data) => {
        if (active) setAnalytics(data);
      })
      .catch(() => {
        if (active) setAnalytics(null);
      });
    return () => {
      active = false;
    };
  }, [documents.length, activeDoc?.doc_id]);

  const docCount = analytics?.documents_count ?? documents.length ?? 0;
  const recoverySessionsCount = analytics?.recovery_sessions_count ?? 0;
  const recoveryPct = analytics ? `${analytics.recovery_completion_pct}%` : '0%';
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

  // Compute an honest part-to-whole distribution only when valid real totals exist
  let donutTitle = 'Learning Activity Distribution';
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
      { label: 'Due / unreviewed', count: Math.max(0, flashcardsTotal - flashcardsReviewed), color: '#F3F3F3' },
    ];
  } else if (documents.length > 0) {
    const pdfCount = documents.filter((d) => d.source_type === 'pdf').length;
    const txtCount = documents.filter((d) => d.source_type === 'txt').length;
    const pastedCount = documents.filter((d) => d.source_type === 'pasted').length;
    donutTitle = 'Library Format Breakdown';
    donutTotalLabel = `${documents.length} source${documents.length === 1 ? '' : 's'}`;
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
    setVoiceMessage('');
    if (!activeDoc) {
      onTriggerUpload();
      return;
    }
    const SpeechRec =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) {
      setVoiceMessage('Speech recognition unavailable in this browser; type your question below.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (evt) => {
        const transcript = evt.results?.[0]?.[0]?.transcript || '';
        if (transcript) {
          setQuickQuestion((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      rec.onerror = () => {
        setOrbListening(false);
        setVoiceMessage('Microphone permission denied or unavailable.');
      };
      rec.onend = () => setOrbListening(false);
      setOrbListening(true);
      rec.start();
    } catch {
      setOrbListening(false);
      setVoiceMessage('Could not start voice input.');
    }
  };

  const orbState = !activeDoc
    ? 'disabled'
    : orbListening
      ? 'listening'
      : isAsking
        ? 'processing'
        : 'idle';

  const nextIncompleteStep =
    latestRecSteps.find((s) => !latestCompletedIds.includes(s.step_id)) || latestRecSteps[0] || null;

  const recentDocs = documents.slice(0, 3);
  const starterPrompts = activeDoc
    ? [
        `Summarize key takeaways from ${activeDoc.filename}`,
        'What deliverables or exercises are required?',
        'Explain core concepts step by step',
      ]
    : [];

  return (
    <div className="view-scroll">
      <div className="overview-bento-page">
        {/* Top Greeting Row */}
        <div className="bento-greeting-bar">
          <div>
            <h1 className="overview-greeting-title">{getTimeGreeting()}</h1>
            <p className="overview-greeting-sub">
              <strong>Master every workshop.</strong> Knowledge without limits — pick up where your notes left off.
            </p>
          </div>

          <div className="greeting-actions-bar">
            {activeDoc ? (
              <div className="active-context-pill" title={`Indexed from ${activeDoc.filename}`}>
                <CheckCircle2 size={14} />
                <span>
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

        {/* Signature 3-Column Asymmetric Bento Grid */}
        <div className="dashboard-bento-grid">
          {/* LEFT COLUMN (4 cols): 2x2 Color Stats + Recent Docs + Continue Learning */}
          <div className="bento-col bento-col-left">
            <section className="stats-2x2-grid" aria-label="Measured learning statistics">
              <button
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
                  <strong className="stat-tile-value">{String(docCount).padStart(2, '0')}</strong>
                </div>
              </button>

              <button
                type="button"
                className="bento-stat-tile tile-golden-yellow"
                onClick={() => onNavigate('recovery')}
              >
                <div className="stat-tile-top">
                  <span className="stat-icon-circle">
                    <GraduationCap size={15} />
                  </span>
                  <ArrowUpRight size={14} className="tile-arrow-subtle" />
                </div>
                <div className="stat-tile-body">
                  <span className="stat-tile-label">
                    Recovery ({recoverySessionsCount})
                  </span>
                  <strong className="stat-tile-value">{recoveryPct}</strong>
                </div>
              </button>

              <button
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
                  <span className="stat-tile-label">Quiz Average</span>
                  <strong className="stat-tile-value">{quizAvg}</strong>
                </div>
              </button>

              <button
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
                  <span className="stat-tile-label">Flashcards</span>
                  <strong className="stat-tile-value">
                    {flashcardsReviewed}/{flashcardsTotal}
                  </strong>
                </div>
              </button>
            </section>

            {/* Recent Documents Bento Card */}
            <section className="bento-card bento-docs-card" aria-label="Recent handouts">
              <div className="bento-card-head">
                <h2>Recent handouts</h2>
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
                          <small>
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
                      <span>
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

          {/* CENTER COLUMN (4 cols): Progress Donut + Black Milestone Card + Colorful Studio Bento */}
          <div className="bento-col bento-col-center">
            {/* Activity Donut Card (only real part-to-whole totals) */}
            <section className="bento-card bento-activity-card" aria-label="Activity summary">
              <div className="bento-card-head">
                <div>
                  <span className="bento-sub-label">Measured Progress</span>
                  <h2>{donutTitle}</h2>
                </div>
                <span className="pill-subtle">{donutTotalLabel}</span>
              </div>

              {totalDonutUnits > 0 ? (
                <div className="donut-split-row">
                  <div className="svg-donut-wrap" role="img" aria-label={`${donutTitle}: ${donutPct}% (${donutTotalLabel})`}>
                    <svg viewBox="0 0 100 100" className="svg-donut">
                      <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--surface-subtle)" strokeWidth="13" />
                      {donutSegments.map((seg) => {
                        const segPct = (seg.count / totalDonutUnits) * 100;
                        const dashLen = (segPct / 100) * circumference;
                        const offset = -((cumulativePct / 100) * circumference);
                        cumulativePct += segPct;
                        return (
                          <circle
                            key={seg.label}
                            cx="50"
                            cy="50"
                            r={radius}
                            fill="none"
                            stroke={seg.color}
                            strokeWidth="13"
                            strokeDasharray={`${dashLen} ${circumference}`}
                            strokeDashoffset={offset}
                            transform="rotate(-90 50 50)"
                          />
                        );
                      })}
                    </svg>
                    <div className="donut-center-metric">
                      <strong>{donutPct}%</strong>
                    </div>
                  </div>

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
              ) : (
                <div className="bento-empty-mini">
                  <p>Upload handouts, complete a recovery plan, or review flashcards to populate activity ratios.</p>
                </div>
              )}
            </section>

            {/* Ink Black Featured Card — Next Milestone */}
            <section className="bento-card bento-black-milestone" aria-label="Your next milestone">
              <div className="black-milestone-top">
                <div className="black-milestone-copy">
                  <span className="milestone-kicker">YOUR NEXT MILESTONE</span>
                  <h2>
                    {nextIncompleteStep
                      ? nextIncompleteStep.title
                      : activeDoc
                        ? 'Launch Missed Workshop Recovery'
                        : 'Upload Your First Handout'}
                  </h2>
                  <p>
                    {latestRecovery
                      ? `${latestRecovery.topic} · ${latestDoneCount}/${latestTotalCount} steps completed`
                      : activeDoc
                        ? `Turn ${activeDoc.filename} into a 5–60 min structured catch-up roadmap.`
                        : 'Add text-based PDF or TXT notes to begin grounded learning.'}
                  </p>
                </div>
                <MilestoneStarIllustration className="milestone-svg" />
              </div>

              <div className="black-milestone-footer">
                <button
                  type="button"
                  className="btn hero-btn-light btn-sm"
                  onClick={() => (activeDoc || latestRecovery ? onNavigate('recovery') : onTriggerUpload())}
                >
                  <span>{activeDoc || latestRecovery ? 'Open Recovery' : 'Upload Handout'}</span>
                  <ArrowUpRight size={15} />
                </button>
                <span className="milestone-real-badge">
                  {analytics?.quiz_attempts_count ? `${analytics.quiz_attempts_count} quizzes recorded` : 'Ready to start'}
                </span>
              </div>
            </section>

            {/* Colorful Studio Bento 2x2 */}
            <section className="studio-mini-bento" aria-label="Learning Studio tools">
              <button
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
              </button>

              <button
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
              </button>

              <button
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
                  <small>SM-2 interval review</small>
                </div>
              </button>

              <button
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
              </button>
            </section>
          </div>

          {/* RIGHT COLUMN (4 cols): Signature AI Orb Assistant Panel + Real Learning Roadmap */}
          <div className="bento-col bento-col-right">
            <section className="bento-card bento-assistant-panel" aria-label="AI Assistant panel">
              <div className="assistant-panel-head">
                <div className="assistant-head-title">
                  <Sparkles size={16} />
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
                  orbListening
                    ? 'Listening to your question…'
                    : isAsking
                      ? 'Searching notes via Hybrid RAG…'
                      : activeDoc
                        ? `Ready on ${activeDoc.filename}`
                        : 'Upload or paste workshop notes first'
                }
                canListen={Boolean(activeDoc) && !isAsking && !isUploading}
                listening={orbListening}
                onUploadClick={onTriggerUpload}
                onVoiceClick={handleOrbVoice}
                onOpenChatClick={() => onNavigate('chat')}
              />

              {voiceMessage && <div className="orb-voice-msg">{voiceMessage}</div>}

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
                  <span className="bento-sub-label">Guided Recovery</span>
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
                    No recovery roadmap yet. Generate a 5–60 min structured plan from your uploaded handouts.
                  </p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onNavigate('recovery')}
                  >
                    <Compass size={14} />
                    <span>Build Roadmap</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
