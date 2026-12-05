import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  Clock,
  FileText,
  GitBranch,
  GraduationCap,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { fetchAnalytics } from '../api';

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
  const quizAvg =
    analytics?.average_quiz_score_pct !== null && analytics?.average_quiz_score_pct !== undefined
      ? `${analytics.average_quiz_score_pct}%`
      : 'No attempts';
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
        <section className="hero-banner">
          <div className="hero-eyebrow">YOUR PERSONAL LEARNING SPACE</div>
          <h2 className="hero-heading">Master every workshop.</h2>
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
            <div className="kpi-label">Quiz Accuracy (Recorded)</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon kpi-cyan">
              <CheckCircle2 size={18} />
            </div>
            <div className="kpi-value">{recoveryPct}</div>
            <div className="kpi-label">Recovery Progress</div>
          </div>

          <div className="kpi-card">
            <div className="kpi-icon kpi-amber">
              <Clock size={18} />
            </div>
            <div className="kpi-value">{flashcardsReviewed}</div>
            <div className="kpi-label">Flashcards Reviewed</div>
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

        <section className="quick-actions-grid" aria-label="Quick learning actions">
          <button
            type="button"
            className="action-tile tile-indigo"
            onClick={() => onNavigate('recovery')}
          >
            <GraduationCap size={22} />
            <h4>Missed Workshop?</h4>
            <p>Recover your session in 5–60 min</p>
          </button>

          <button
            type="button"
            className="action-tile tile-emerald"
            onClick={() => onNavigate('quiz')}
          >
            <Brain size={22} />
            <h4>Test Yourself</h4>
            <p>Generate a grounded smart quiz</p>
          </button>

          <button
            type="button"
            className="action-tile tile-rose"
            onClick={() => onNavigate('mindmap')}
          >
            <GitBranch size={22} />
            <h4>Visual Learning</h4>
            <p>Explore AI concept mind maps</p>
          </button>

          <button
            type="button"
            className="action-tile tile-amber"
            onClick={() => onNavigate('studio')}
          >
            <BookOpen size={22} />
            <h4>AI Study Notes</h4>
            <p>Summarize & export study guides</p>
          </button>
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
