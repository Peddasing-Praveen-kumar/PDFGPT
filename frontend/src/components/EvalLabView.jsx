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
import { Loader2, Play, Sparkles } from 'lucide-react';
import { fetchEvalDataset, runEvalBenchmark } from '../api';

export default function EvalLabView({ theme = 'light' }) {
  const [dataset, setDataset] = useState([]);
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';
  const tickColor = isDark ? '#D1D5DB' : '#111111';
  const gridColor = isDark ? '#2C3447' : '#E5E7EB';

  useEffect(() => {
    let active = true;
    fetchEvalDataset()
      .then((d) => {
        if (active) setDataset(d.cases || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await runEvalBenchmark();
      setResults(res);
    } catch (err) {
      setError(err.message || 'Could not execute RAG benchmark.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header eval-technical-header">
          <div>
            <span className="page-kicker eval-kicker">Technical Retrieval Benchmark</span>
            <h2>RAG Evaluation Lab</h2>
            <p className="muted-sm">
              Execute reproducible benchmarks across the {dataset.length}-case workshop evaluation set comparing
              Baseline FAISS, Hybrid (FAISS + BM25 RRF), and Hybrid + Reranker. Retrieval recall quantifies passage ranking separately from end-to-end generation.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={handleRun} disabled={running}>
            {running ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
            <span>{running ? 'Running Benchmark…' : 'Run Real Benchmark'}</span>
          </button>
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
                <div className="kpi-label">Sample Indexing Time</div>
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
                <h3>Retriever Comparison Summary</h3>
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
                          <td>{row.recall_at_1}</td>
                          <td>{row.recall_at_3}</td>
                          <td>{row.mrr}</td>
                          <td>{row.p50_latency_ms} ms</td>
                          <td>{row.p95_latency_ms} ms</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="analytics-grid">
              <div className="chart-card">
                <h3>Retrieval Quality Comparison (Measured)</h3>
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
                        fill={isDark ? '#E5E7EB' : '#080808'}
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="recall_at_3"
                        name="Recall@3"
                        fill="#1D4ED8"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="mrr"
                        name="MRR"
                        fill="#97B5FA"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-card">
                <h3>Retrieval Latency (ms)</h3>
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
                        fill="#1D4ED8"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                      <Bar
                        dataKey="p95_latency_ms"
                        name="p95"
                        fill="#EFBE50"
                        radius={[6, 6, 0, 0]}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="chart-card">
              <h3>Per-Case Trace (Hybrid + Reranker)</h3>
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
                    {results.cases.map((c) => (
                      <tr key={c.id}>
                        <td><code>{c.id}</code></td>
                        <td>{c.category}</td>
                        <td>{c.top_hit_filename} ({c.top_hit_location})</td>
                        <td>{c.expect_answerable ? (c.hit_rank ? `#${c.hit_rank}` : 'Miss') : 'Abstain case'}</td>
                        <td>{c.latency_ms} ms</td>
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
            <h3><Sparkles size={16} /> Benchmark Dataset ({dataset.length} Cases Across 8 Categories)</h3>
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
