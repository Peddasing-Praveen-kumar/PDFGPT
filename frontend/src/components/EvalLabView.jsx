import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CheckCircle2, Info, Loader2, Play } from 'lucide-react';
import { fetchEvalDataset, runEvalBenchmark } from '../api';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';

export default function EvalLabView({ theme = 'light' }) {
  const [suite, setSuite] = useState('full');
  const [dataset, setDataset] = useState([]);
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#FCE9CD' : '#102344';
  const gridColor = isDark ? 'rgba(255,247,235,0.14)' : '#DFCFB7';

  useEffect(() => {
    let active = true;
    fetchEvalDataset(suite)
      .then((d) => {
        if (active) setDataset(d.cases || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [suite]);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await runEvalBenchmark(suite);
      setResults(res);
    } catch (err) {
      setError(err.message || 'Could not execute RAG benchmark.');
    } finally {
      setRunning(false);
    }
  };

  const categories = Object.entries(results?.category_breakdown || {});
  const categoryCount = new Set(dataset.map((c) => c.category)).size || 1;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="RAG Evaluation"
          titleAccent="Lab"
          description={`Retrieval benchmark across ${dataset.length} labeled cases comparing FAISS, Hybrid RRF, and Reranker.`}
          illustration="labs"
          compact
          action={
            <div className="page-head-actions">
              <select
                aria-label="Evaluation suite"
                className="select-compact"
                value={suite}
                onChange={(e) => {
                  setSuite(e.target.value);
                  setResults(null);
                }}
                disabled={running}
              >
                <option value="full">Extended Multi-Domain Suite (54 cases)</option>
                <option value="core">Core Regression Baseline (12 cases)</option>
              </select>
              <LiquidWaveButton
                size="sm"
                initialLabel="Run Real Benchmark"
                hoverLabel="Evaluate RAG"
                loadingLabel="Running Benchmark…"
                loading={running}
                disabled={running}
                icon={<Play size={15} />}
                onClick={handleRun}
              />
            </div>
          }
        />

        <div className="bento-card eval-methodology-note">
          <p className="eval-methodology-copy">
            <Info size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
            <strong>Methodology &amp; Scope:</strong> Recall@1, Recall@3, and MRR evaluate{' '}
            <em>offline passage retrieval</em> (`all-MiniLM-L6-v2`) separately from Groq LLM generation and
            citation verification. Unanswerable and prompt-injection cases track pattern detection and scope isolation.
          </p>
        </div>

        {error && <div className="inline-alert-error">{error}</div>}

        {results && (
          <>
            <div className="kpi-grid">
              <div className="bento-kpi-tile eval-tile">
                <div className="kpi-value">{results.dataset_size}</div>
                <div className="kpi-label">Evaluation Cases</div>
              </div>
              <div className="bento-kpi-tile eval-tile">
                <div className="kpi-value">{results.indexing_total_ms} ms</div>
                <div className="kpi-label">Indexing Time</div>
              </div>
              <div className="bento-kpi-tile eval-tile">
                <div className="kpi-value">{results.process_memory_mb} MB</div>
                <div className="kpi-label">Backend Process RSS</div>
              </div>
              <div className="bento-kpi-tile eval-tile eval-tile-blue">
                <div className="kpi-value">
                  {Math.round((results.comparison?.[2]?.recall_at_3 || 0) * 100)}%
                </div>
                <div className="kpi-label">Hybrid+Rerank Recall@3</div>
              </div>
            </div>

            {results.comparison?.length > 0 && (
              <div className="chart-card">
                <h2>Retriever Comparison Summary</h2>
                <div className="md-table-wrap">
                  <table className="md-table">
                    <thead>
                      <tr>
                        <th>Retriever</th>
                        <th>Recall@1</th>
                        <th>Recall@3</th>
                        <th>MRR</th>
                        <th>p50 Latency</th>
                        <th>p95 Latency</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results.comparison.map((row) => (
                        <tr key={row.label}>
                          <td><strong>{row.label}</strong></td>
                          <td className="mono-num">{row.recall_at_1}</td>
                          <td className="mono-num">{row.recall_at_3}</td>
                          <td className="mono-num">{row.mrr}</td>
                          <td className="mono-num">{row.p50_latency_ms} ms</td>
                          <td className="mono-num">{row.p95_latency_ms} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {categories.length > 0 && (
              <div className="chart-card">
                <h2>Category Breakdown (Hybrid + Reranker)</h2>
                <div className="md-table-wrap">
                  <table className="md-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Cases</th>
                        <th>Answerable</th>
                        <th>Recall@1</th>
                        <th>Recall@3</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map(([cat, stats]) => (
                        <tr key={cat}>
                          <td><code>{cat}</code></td>
                          <td className="mono-num">{stats.total}</td>
                          <td className="mono-num">{stats.answerable}</td>
                          <td className="mono-num">{stats.recall_at_1 ?? 'Abstention / Guard'}</td>
                          <td className="mono-num">{stats.recall_at_3 ?? 'Abstention / Guard'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="analytics-grid">
              <div className="chart-card">
                <h2>Retrieval Quality Comparison (Measured)</h2>
                <div className="chart-box" role="img" aria-label="Retrieval quality comparison chart">
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={results.comparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis domain={[0, 1]} tick={{ fontSize: 12, fill: tickColor }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="recall_at_1"
                        name="Recall@1"
                        fill={isDark ? '#FF934D' : '#F97316'}
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="recall_at_3"
                        name="Recall@3"
                        fill="#FFB86B"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="mrr"
                        name="MRR"
                        fill={isDark ? '#80786F' : '#242321'}
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-card">
                <h2>Retrieval Latency (ms)</h2>
                <div className="chart-box" role="img" aria-label="Retrieval latency comparison chart">
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={results.comparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: tickColor }} />
                      <YAxis unit="ms" tick={{ fontSize: 12, fill: tickColor }} />
                      <Tooltip />
                      <Legend />
                      <Bar
                        dataKey="p50_latency_ms"
                        name="Median (p50)"
                        fill="#F97316"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="p95_latency_ms"
                        name="p95"
                        fill="#242321"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="chart-card">
              <h2>Per-Case Trace (Hybrid + Reranker)</h2>
              <div className="md-table-wrap">
                <table className="md-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Category</th>
                      <th>Top Hit</th>
                      <th>Hit Rank</th>
                      <th>Latency</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(results.cases || []).map((c) => (
                      <tr key={c.id}>
                        <td><code>{c.id}</code></td>
                        <td>{c.category}</td>
                        <td>{c.top_hit_filename} ({c.top_hit_location})</td>
                        <td>{c.expect_answerable ? (c.hit_rank ? `#${c.hit_rank}` : 'Miss') : 'Abstain case'}</td>
                        <td className="mono-num">{c.latency_ms} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {!results && (
          <div className="chart-card">
            <h2>
              <CheckCircle2 size={16} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              Benchmark Dataset ({dataset.length} Cases Across {categoryCount} Categories)
            </h2>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Category</th>
                    <th>Question</th>
                    <th>Answerable</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.map((c) => (
                    <tr key={c.id}>
                      <td><code>{c.id}</code></td>
                      <td>{c.category}</td>
                      <td>{c.question}</td>
                      <td>{c.expect_answerable ? 'Yes' : 'No (must abstain)'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
