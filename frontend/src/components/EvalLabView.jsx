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

export default function EvalLabView() {
  const [dataset, setDataset] = useState([]);
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);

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
        <div className="page-head">
          <div>
            <h2>RAG Evaluation Lab</h2>
            <p className="muted-sm">
              Execute real retrieval benchmarks on the {dataset.length}-case workshop dataset comparing
              Baseline FAISS, Hybrid (FAISS + BM25 RRF), and Hybrid + Reranker.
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
              <div className="kpi-card">
                <div className="kpi-value">{results.dataset_size}</div>
                <div className="kpi-label">Evaluation Cases</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">{results.indexing_total_ms} ms</div>
                <div className="kpi-label">Sample Indexing Time</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">{results.process_memory_mb} MB</div>
                <div className="kpi-label">Backend Process RSS</div>
              </div>
              <div className="kpi-card">
                <div className="kpi-value">
                  {Math.round((results.comparison?.[2]?.recall_at_3 || 0) * 100)}%
                </div>
                <div className="kpi-label">Hybrid+Rerank Recall@3</div>
              </div>
            </div>

            <div className="analytics-grid">
              <div className="chart-card">
                <h3>Retrieval Quality Comparison (Measured)</h3>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={results.comparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 1]} tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="recall_at_1" name="Recall@1" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="recall_at_3" name="Recall@3" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="mrr" name="MRR" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="chart-card">
                <h3>Retrieval Latency (ms)</h3>
                <div className="chart-box">
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={results.comparison}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis unit="ms" tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="p50_latency_ms" name="Median (p50)" fill="#7C3AED" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="p95_latency_ms" name="p95" fill="#F59E0B" radius={[4, 4, 0, 0]} />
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
                        <td>{c.id}</td>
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
                      <td>{c.id}</td>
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
