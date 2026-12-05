import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  CheckCircle2,
  FileText,
  GitBranch,
  GraduationCap,
  Layers,
  MessageSquareText,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';

function VerifiedNotesIllustration() {
  return (
    <svg
      className="hero-illustration"
      viewBox="0 0 180 140"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="94" cy="70" r="56" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5" />
      <circle cx="94" cy="70" r="40" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" strokeDasharray="4 4" />
      <rect
        x="56"
        y="22"
        width="74"
        height="92"
        rx="12"
        transform="rotate(5 56 22)"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />
      <rect x="68" y="42" width="44" height="7" rx="3.5" fill="#C7D2FE" />
      <rect x="66" y="57" width="48" height="6" rx="3" fill="#E2E8F0" />
      <rect x="65" y="70" width="40" height="6" rx="3" fill="#E2E8F0" />
      <rect x="64" y="83" width="32" height="6" rx="3" fill="#E2E8F0" />
      <circle cx="122" cy="100" r="19" fill="#10B981" />
      <path d="M113 100.5l6 6 12-12" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 32l3 8 8 3-8 3-3 8-3-8-8-3 8-3 3-8z" fill="#FDE68A" />
      <path d="M148 24l2 5 5 2-5 2-2 5-2-5-5-2 5-2 2-5z" fill="#FDE68A" />
    </svg>
  );
}

export default function OverviewDashboard({
  activeDoc,
  documents,
  onNavigate,
  onTriggerUpload,
}) {
  const [analytics, setAnalytics] = useState(null);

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
  const hasQuizAttempts =
    analytics?.average_quiz_score_pct !== null && analytics?.average_quiz_score_pct !== undefined;
  const quizAvg = hasQuizAttempts ? `${analytics.average_quiz_score_pct}%` : '—';
  const recoveryPct = analytics ? `${analytics.recovery_completion_pct}%` : '0%';
  const flashcardsReviewed = analytics
    ? `${analytics.flashcards_reviewed}/${analytics.flashcards_total}`
    : '0/0';

  const latestRecovery = analytics?.recent_recovery?.[0] || null;
  const latestRecStepsTotal = latestRecovery?.steps?.length || 0;
  const latestRecStepsDone = latestRecovery?.completed_steps?.length || 0;
  const latestRecPct =
    latestRecStepsTotal > 0 ? Math.round((latestRecStepsDone / latestRecStepsTotal) * 100) : 0;

  return (
    <div className="view-scroll">
      <div className="overview-container">
        <div className="overview-greeting">
          <div>
            <h2 className="overview-title">Ready to learn?</h2>
            <p className="muted-sm">Pick up where your workshop ended or verify answers directly from handouts.</p>
          </div>
        </div>

        <section className="hero-banner">
          <div className="hero-banner-copy">
            <div className="hero-eyebrow">YOUR PERSONAL LEARNING SPACE</div>
            <h3 className="hero-heading">Master every workshop.</h3>
            <p className="hero-lead">
              Turn your workshop materials into verified knowledge that stays with you.
            </p>
            <div className="hero-cta-row">
              <button type="button" className="btn hero-btn-light" onClick={onTriggerUpload}>
                <Upload size={16} />
                <span>Upload notes</span>
              </button>
              <button
                type="button"
                className="btn hero-btn-outline"
                onClick={() => onNavigate('studio')}
              >
                <Sparkles size={16} />
                <span>Explore AI Tutor</span>
              </button>
            </div>
          </div>
          <VerifiedNotesIllustration />
        </section>

        <section className="kpi-grid" aria-label="Measured learning statistics">
          <div className="kpi-card">
            <div className="kpi-icon kpi-indigo">
              <FileText size={18} />
            </div>
            <div className="kpi-value">{String(docCount).padStart(2, '0')}</div>
            <div className="kpi-label">Documents Indexed</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon kpi-emerald">
              <Target size={18} />
            </div>
            <div className="kpi-value">{quizAvg}</div>
            <div className="kpi-label">
              {hasQuizAttempts ? 'Quiz Accuracy (Recorded)' : 'Quiz Accuracy (No attempts yet)'}
            </div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon kpi-teal">
              <CheckCircle2 size={18} />
            </div>
            <div className="kpi-value">{recoveryPct}</div>
            <div className="kpi-label">Recovery Progress</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon kpi-violet">
              <Layers size={18} />
            </div>
            <div className="kpi-value">{flashcardsReviewed}</div>
            <div className="kpi-label">Flashcards Reviewed</div>
          </div>
        </section>

        <section className="tools-section" aria-label="Learning tools">
          <div className="tools-section-head">
            <h3>Learning tools</h3>
          </div>
          <div className="quick-actions-grid">
            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('chat')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-indigo">
                  <MessageSquareText size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>AI Chat &amp; Verifier</h4>
              <p>Ask questions and inspect clickable source quotes</p>
            </button>

            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('recovery')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-teal">
                  <GraduationCap size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>Missed Workshop?</h4>
              <p>Recover your session in 5–60 min structured steps</p>
            </button>

            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('quiz')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-emerald">
                  <Brain size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>Test Yourself</h4>
              <p>Generate a grounded quiz with verified feedback</p>
            </button>

            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('mindmap')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-violet">
                  <GitBranch size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>Visual Learning</h4>
              <p>Explore AI concept maps linked to passages</p>
            </button>

            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('flashcards')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-amber">
                  <Layers size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>Flashcards &amp; SRS</h4>
              <p>Practice active recall with SM-2 intervals</p>
            </button>

            <button
              type="button"
              className="action-tile"
              onClick={() => onNavigate('studio')}
            >
              <div className="action-tile-top">
                <span className="tool-icon-badge kpi-indigo">
                  <BookOpen size={18} />
                </span>
                <ArrowUpRight size={16} className="tool-arrow" />
              </div>
              <h4>AI Study Notes</h4>
              <p>Summarize handouts and export study guides</p>
            </button>
          </div>
        </section>

        <section className="continue-card">
          <div className="continue-header">
            <h3>Continue learning</h3>
            {activeDoc && (
              <span className="pill-subtle">Active handout: {activeDoc.filename}</span>
            )}
          </div>

          {latestRecovery ? (
            <button
              type="button"
              className="continue-item"
              onClick={() => onNavigate('recovery')}
            >
              <div className="continue-icon">
                <GraduationCap size={20} />
              </div>
              <div className="continue-body">
                <div className="continue-title">{latestRecovery.topic}</div>
                <div className="continue-bar-wrap">
                  <div className="continue-bar-track">
                    <div
                      className="continue-bar-fill"
                      style={{ width: `${latestRecPct}%` }}
                    />
                  </div>
                  <span>
                    {latestRecPct}% completed ({latestRecStepsDone}/{latestRecStepsTotal} steps)
                  </span>
                </div>
              </div>
              <ArrowRight size={18} className="continue-arrow" />
            </button>
          ) : activeDoc ? (
            <button
              type="button"
              className="continue-item"
              onClick={() => onNavigate('chat')}
            >
              <div className="continue-icon">
                <BookOpen size={20} />
              </div>
              <div className="continue-body">
                <div className="continue-title">Chat with {activeDoc.filename}</div>
                <div className="continue-sub">
                  {activeDoc.passage_count} passages ready · Ask questions or launch Missed Workshop Recovery
                </div>
              </div>
              <ArrowRight size={18} className="continue-arrow" />
            </button>
          ) : (
            <div className="empty-continue">
              No workshop handout or learning session yet. Upload a text-based PDF or TXT handout to get started.
            </div>
          )}
        </section>

        {analytics?.recommendations && analytics.recommendations.length > 0 && (
          <section className="recommendations-card">
            <h3>Recommended Next Steps</h3>
            <ul>
              {analytics.recommendations.map((rec, idx) => (
                <li key={idx}>{rec}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
