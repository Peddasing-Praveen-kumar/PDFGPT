import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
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
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import { HybridCard, PaperGlassButton, SketchDot, Sticker, TimeToggle } from './ui/PaperGlass';

export default function AnalyticsView({ activeDoc, theme = 'light', onNavigate }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [chartStyle, setChartStyle] = useState('Bar');
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#CBD5E1' : '#334155';
  const gridColor = isDark ? 'rgba(248,250,252,0.12)' : '#e2e8f0';
  const paperTooltipStyle = {
    backgroundColor: isDark ? 'rgba(15, 23, 42, 0.94)' : 'rgba(255, 255, 255, 0.92)',
    backdropFilter: 'blur(8px)',
    borderRadius: '16px',
    border: isDark ? '3px solid #F8FAFC' : '3px solid #000000',
    boxShadow: isDark ? '4px 4px 0px #020617' : '4px 4px 0px #000000',
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 'bold',
    color: isDark ? '#F8FAFC' : '#000000',
  };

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
          { name: 'Reviewed', value: data.flashcards_reviewed, fill: '#60A5FA' },
          {
            name: 'Remaining',
            value: Math.max(0, data.flashcards_total - data.flashcards_reviewed),
            fill: '#FACC15',
          },
        ]
      : [];
  const reviewPct =
    data && data.flashcards_total > 0
      ? Math.round((data.flashcards_reviewed / data.flashcards_total) * 100)
      : 0;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Learning"
          titleAccent="Analytics"
          description="Metrics computed from recorded recovery steps, quiz scores, and flashcard reviews."
          illustration="default"
          compact
        />

        {error && <div className="inline-alert-error">{error}</div>}

        {data ? (
          <>
            <div className="kpi-grid">
              <HybridCard delay={0.02} tint="blue" className="haven-stat-card">
                <div className="kpi-value">{data.documents_count}</div>
                <div className="kpi-label">Documents ({data.passages_count} passages)</div>
              </HybridCard>
              <HybridCard delay={0.08} tint="pink" className="haven-stat-card">
                <div className="kpi-value">{data.recovery_completion_pct}%</div>
                <div className="kpi-label">Recovery Progress ({data.recovery_sessions_count} sessions)</div>
              </HybridCard>
              <HybridCard delay={0.14} tint="yellow" className="haven-stat-card">
                <div className="kpi-value">
                  {data.average_quiz_score_pct !== null ? `${data.average_quiz_score_pct}%` : '—'}
                </div>
                <div className="kpi-label">Quiz Accuracy ({data.quiz_attempts_count} attempts)</div>
              </HybridCard>
              <HybridCard delay={0.2} tint="default" className="haven-stat-card">
                <div className="kpi-value">
                  {data.flashcards_reviewed}/{data.flashcards_total}
                </div>
                <div className="kpi-label">Flashcards Reviewed</div>
              </HybridCard>
            </div>

            <div className="analytics-grid">
              <HybridCard interactive={false} delay={0.12} className="chart-card">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2>Recorded Topic Quiz Accuracy</h2>
                  <TimeToggle active={chartStyle} onChange={setChartStyle} options={['Bar', 'Area']} />
                </div>
                {data.topic_performance.length > 0 ? (
                  <>
                    <div className="chart-box" role="img" aria-label="Recorded topic quiz accuracy bar chart">
                      <ResponsiveContainer width="100%" height={260}>
                        {chartStyle === 'Area' ? (
                          <AreaChart data={data.topic_performance}>
                            <defs>
                              <linearGradient id="pgAnalyticsAreaGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#60A5FA" stopOpacity={0.45} />
                                <stop offset="95%" stopColor="#60A5FA" stopOpacity={0.02} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                            <XAxis
                              dataKey="topic"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontFamily: 'Gochi Hand', fontSize: 15, fill: tickColor }}
                            />
                            <YAxis
                              domain={[0, 100]}
                              unit="%"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontFamily: 'Gochi Hand', fontSize: 15, fill: tickColor }}
                            />
                            <Tooltip contentStyle={paperTooltipStyle} />
                            <Area
                              type="monotone"
                              dataKey="quiz_avg_pct"
                              name="Quiz Accuracy (%)"
                              stroke="#000000"
                              strokeWidth={3}
                              fill="url(#pgAnalyticsAreaGrad)"
                              dot={<SketchDot data={data.topic_performance.map((t) => ({ val: t.quiz_avg_pct }))} />}
                            />
                          </AreaChart>
                        ) : (
                          <BarChart data={data.topic_performance}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                            <XAxis
                              dataKey="topic"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontFamily: 'Gochi Hand', fontSize: 15, fill: tickColor }}
                            />
                            <YAxis
                              domain={[0, 100]}
                              unit="%"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontFamily: 'Gochi Hand', fontSize: 15, fill: tickColor }}
                            />
                            <Tooltip contentStyle={paperTooltipStyle} />
                            <Bar
                              dataKey="quiz_avg_pct"
                              name="Quiz Accuracy (%)"
                              fill="#F472B6"
                              stroke="#000000"
                              strokeWidth={2.2}
                              radius={[8, 8, 8, 8]}
                              barSize={40}
                              isAnimationActive
                            >
                              {data.topic_performance.map((entry, idx) => (
                                <Cell
                                  key={entry.topic}
                                  fill={idx % 3 === 0 ? '#F472B6' : idx % 3 === 1 ? '#60A5FA' : '#FF7918'}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                    <div className="chart-sr-summary">
                      {data.topic_performance.map((tp) => (
                        <span key={tp.topic} className="pill-subtle font-sketch text-sm">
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
              </HybridCard>

              <HybridCard interactive={false} delay={0.18} tint="yellow" className="chart-card">
                <h2>Flashcard Recall Coverage &amp; Next Actions</h2>
                {fcData.length > 0 ? (
                  <div className="analytics-donut-row">
                    <div className="analytics-donut-box relative" role="img" aria-label={`Flashcards reviewed ${data.flashcards_reviewed} of ${data.flashcards_total}`}>
                      <ResponsiveContainer width="100%" height={190}>
                        <PieChart>
                          <Pie
                            data={fcData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={48}
                            outerRadius={74}
                            paddingAngle={4}
                            stroke="#000000"
                            strokeWidth={2}
                            isAnimationActive={false}
                          >
                            {fcData.map((entry) => (
                              <Cell key={entry.name} fill={entry.fill} />
                            ))}
                          </Pie>
                          <Tooltip contentStyle={paperTooltipStyle} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div className="relative rounded-xl border-2 border-black bg-white px-2.5 py-0.5 shadow-[2px_2px_0px_#000]">
                          <span className="font-sketch text-base font-bold text-black">{reviewPct}%</span>
                          <Sticker className="h-5 w-5 -top-2 -right-3 bg-[#FDF2F8]" rotate={18}>
                            <span className="text-[10px] font-bold text-[#F472B6]">★</span>
                          </Sticker>
                        </div>
                      </div>
                    </div>
                    <div className="chart-sr-summary">
                      {fcData.map((item) => (
                        <span key={item.name} className="pill-subtle font-sketch text-sm">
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
                          <PaperGlassButton
                            size="sm"
                            variant="secondary"
                            onClick={() => onNavigate(act.target_view)}
                          >
                            Open {act.target_view}
                          </PaperGlassButton>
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
              </HybridCard>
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
