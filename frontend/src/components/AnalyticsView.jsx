import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchAnalytics } from '../api';
import SpatialCard from './spatial/SpatialCard';

export default function AnalyticsView({ activeDoc, theme = 'light', onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#B7BEB8' : '#656961';
  const gridColor = isDark ? 'rgba(237,240,237,0.1)' : '#E3E6DF';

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

  // Build meaningful part-to-whole flashcard ratio only if cards exist
  const fcData =
    data && data.flashcards_total > 0
      ? [
          { name: 'Reviewed', value: data.flashcards_reviewed, fill: '#99C8A4' },
          {
            name: 'Remaining',
            value: Math.max(0, data.flashcards_total - data.flashcards_reviewed),
            fill: isDark ? '#26302A' : '#B6B0D8',
          },
        ]
      : [];

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="haven-page-header">
          <div>
            <span className="page-kicker">Insights &amp; Measured Telemetry</span>
            <h1>Learning Analytics</h1>
            <p className="muted-sm">
              Transparent metrics computed directly from your recorded recovery steps, quiz scores,
              and flashcard reviews. Quiz scores reflect tested accuracy rather than guaranteed mastery.
            </p>
          </div>
        </div>

        {error && <div className="inline-alert-error">{error}</div>}

        {data ? (
          <>
            <div className="kpi-grid">
              <SpatialCard className="haven-stat-card">
                <div className="kpi-value">{data.documents_count}</div>
                <div className="kpi-label">Documents ({data.passages_count} passages)</div>
              </SpatialCard>
              <SpatialCard className="haven-stat-card">
                <div className="kpi-value">{data.recovery_completion_pct}%</div>
                <div className="kpi-label">Recovery Progress ({data.recovery_sessions_count} sessions)</div>
              </SpatialCard>
              <SpatialCard className="haven-stat-card">
                <div className="kpi-value">
                  {data.average_quiz_score_pct !== null ? `${data.average_quiz_score_pct}%` : '—'}
                </div>
                <div className="kpi-label">Quiz Accuracy ({data.quiz_attempts_count} attempts)</div>
              </SpatialCard>
              <SpatialCard className="haven-stat-card">
                <div className="kpi-value">
                  {data.flashcards_reviewed}/{data.flashcards_total}
                </div>
                <div className="kpi-label">Flashcards Reviewed</div>
              </SpatialCard>
            </div>

            <div className="analytics-grid">
              <div className="chart-card">
                <h2>Recorded Topic Quiz Accuracy</h2>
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
                            fill="#315E47"
                            radius={[8, 8, 0, 0]}
                            isAnimationActive
                          >
                            {data.topic_performance.map((entry, idx) => (
                              <Cell
                                key={entry.topic}
                                fill={idx === 0 ? '#315E47' : '#99C8A4'}
                              />
                            ))}
                          </Bar>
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
                <h2>Flashcard Recall Coverage &amp; Next Actions</h2>
                {fcData.length > 0 ? (
                  <div className="analytics-donut-row">
                    <div className="analytics-donut-box" role="img" aria-label={`Flashcards reviewed ${data.flashcards_reviewed} of ${data.flashcards_total}`}>
                      <ResponsiveContainer width="100%" height={180}>
                        <PieChart>
                          <Pie
                            data={fcData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={72}
                            paddingAngle={3}
                            isAnimationActive={false}
                          >
                            {fcData.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="chart-sr-summary">
                      {fcData.map((item) => (
                        <span key={item.name} className="pill-subtle">
                          {item.name}: {item.value}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}

                <h3 className="analytics-subhead">Transparent Adaptive Study Rules</h3>
                {data.adaptive_actions?.length > 0 ? (
                  <div className="adaptive-actions-list" data-testid="adaptive-actions-list">
                    {data.adaptive_actions.map((act) => (
                      <div key={act.rule_id} className="adaptive-action-card">
                        <div>
                          <div className="adaptive-action-head">
                            <strong>{act.action}</strong>
                            <span className="mini-badge">{act.priority}</span>
                          </div>
                          <p className="muted-sm">{act.reason}</p>
                        </div>
                        {onNavigate && act.target_view && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onNavigate(act.target_view)}
                          >
                            Open {act.target_view}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : data.recommendations.length > 0 ? (
                  <ul className="rec-list">
                    {data.recommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-sm">No active recommendations.</p>
                )}

                {data.weak_topics.length > 0 && (
                  <div className="weak-topics-box">
                    <strong>Topics Below 70% Accuracy:</strong> {data.weak_topics.join(', ')}
                  </div>
                )}

                <div className="omega-analytics-transparency">
                  {data.mastery_formula && (
                    <p className="muted-sm">
                      <strong>Mastery Formula:</strong> {data.mastery_formula}
                    </p>
                  )}
                  {data.completion_forecast_estimate && (
                    <p className="muted-sm">
                      <strong>Completion Forecast:</strong> {data.completion_forecast_estimate}
                    </p>
                  )}
                  <div className="omega-secondary-telemetry" style={{ marginTop: 8 }}>
                    <span className="telemetry-chip"><strong>{data.completed_sessions_count ?? 0}</strong> completed sessions</span>
                    <span className="telemetry-chip"><strong>{data.mastered_topics_count ?? 0}</strong> mastered topics</span>
                    <span className="telemetry-chip"><strong>{data.study_streak_days ?? 0}d</strong> study streak</span>
                    <span className="telemetry-chip"><strong>{data.voice_tutor_sessions_count ?? 0}</strong> voice sessions</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="empty-card">
            <p>Loading measured analytics…</p>
          </div>
        )}
      </div>
    </div>
  );
}
