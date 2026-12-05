import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchAnalytics } from '../api';

export default function AnalyticsView({ activeDoc, theme = 'light' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#CBD5E1' : '#475569';
  const gridColor = isDark ? '#334155' : '#E2E8F0';

  useEffect(() => {
    let active = true;
    fetchAnalytics()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [activeDoc?.doc_id]);

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h2>Personalized Learning Analytics</h2>
            <p className="muted-sm">
              Transparent metrics computed solely from your recorded recovery steps, quiz scores, and flashcard reviews.
              Quiz scores reflect test accuracy on attempted questions, not guaranteed long-term mastery.
            </p>
          </div>
        </div>

        {error && <div className="inline-alert-error">{error}</div>}

        {data ? (
          <>
            <div className="kpi-grid">
              <div className="kpi-card">
                <div className="kpi-value">{data.documents_count}</div>
                <div className="kpi-label">Documents ({data.passages_count} passages)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">{data.recovery_completion_pct}%</div>
                <div className="kpi-label">Recovery Steps Completed ({data.recovery_sessions_count} sessions)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">
                  {data.average_quiz_score_pct !== null ? `${data.average_quiz_score_pct}%` : '—'}
                </div>
                <div className="kpi-label">Quiz Accuracy ({data.quiz_attempts_count} attempts)</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">
                  {data.flashcards_reviewed}/{data.flashcards_total}
                </div>
                <div className="kpi-label">Flashcards Reviewed</div>
              </div>
            </div>

            <div className="analytics-grid">
              <div className="chart-card">
                <h3>Recorded Topic Quiz Accuracy</h3>
                {data.topic_performance.length > 0 ? (
                  <>
                    <div className="chart-box" role="img" aria-label="Recorded topic quiz accuracy bar chart">
                      <ResponsiveContainer width="100%" height={260}>
                        <BarChart data={data.topic_performance}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                          <XAxis dataKey="topic" tick={{ fontSize: 12, fill: tickColor }} />
                          <YAxis domain={[0, 100]} unit="%" tick={{ fontSize: 12, fill: tickColor }} />
                          <Tooltip />
                          <Bar
                            dataKey="quiz_avg_pct"
                            name="Quiz Accuracy (%)"
                            fill="#4F46E5"
                            radius={[6, 6, 0, 0]}
                            isAnimationActive={false}
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="chart-sr-summary">
                      {data.topic_performance.map((tp) => (
                        <span key={tp.topic} className="pill-subtle">
                          {tp.topic}: {tp.quiz_avg_pct}% ({tp.attempts} {tp.attempts === 1 ? 'attempt' : 'attempts'})
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="empty-card">
                    <p>No quiz attempts recorded yet. Complete a Smart Quiz to populate topic performance.</p>
                  </div>
                )}
              </div>

              <div className="chart-card">
                <h3>Actionable Recommendations</h3>
                {data.recommendations.length > 0 ? (
                  <ul className="rec-list">
                    {data.recommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-sm">No active alerts.</p>
                )}

                {data.weak_topics.length > 0 && (
                  <div className="weak-topics-box">
                    <strong>Topics Below 70% Accuracy:</strong> {data.weak_topics.join(', ')}
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="empty-card">
            <p>Loading analytics…</p>
          </div>
        )}
      </div>
    </div>
  );
}
