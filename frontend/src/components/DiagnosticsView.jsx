import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  RefreshCw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { fetchDiagnostics, fetchModels, probeDiagnostics } from '../api';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { GlassButton } from './retro/LiquidGlass';

const STATUS_META = {
  operational: { label: 'Operational', cls: 'status-ready' },
  not_tested: { label: 'Not Tested', cls: 'status-neutral' },
  not_configured: { label: 'Not Configured', cls: 'status-empty' },
  rate_limited: { label: 'Rate Limited', cls: 'ev-conflicting' },
  degraded: { label: 'Degraded', cls: 'ev-conflicting' },
  unavailable: { label: 'Unavailable', cls: 'ev-insufficient' },
};

export default function DiagnosticsView({ modelId, onSelectModel }) {
  const [diag, setDiag] = useState(null);
  const [modelsInfo, setModelsInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState(null);

  const loadSnapshot = async () => {
    setLoading(true);
    setError(null);
    try {
      const [d, m] = await Promise.all([fetchDiagnostics(), fetchModels(false)]);
      setDiag(d);
      setModelsInfo(m);
    } catch (err) {
      setError(err.message || 'Could not load API diagnostics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
  }, []);

  const handleRunProbe = async (includeCompletion = false) => {
    setProbing(true);
    setError(null);
    try {
      const updated = await probeDiagnostics({ includeCompletion, model: modelId });
      setDiag(updated);
      const refreshedModels = await fetchModels(false);
      setModelsInfo(refreshedModels);
    } catch (err) {
      setError(err.message || 'Live diagnostic probe failed.');
    } finally {
      setProbing(false);
    }
  };

  const authStatus = diag?.auth_status || 'not_tested';
  const statusInfo = STATUS_META[authStatus] || STATUS_META.not_tested;
  const rlHeaders = diag?.rate_limit_headers || {};
  const errorCounts = Object.entries(diag?.error_counts || {});
  const recent = diag?.recent_requests || [];
  const candidates = modelsInfo?.candidates || [];

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="API Intelligence"
          titleAccent="Console"
          description="Connection status, verified Groq model catalog, rate-limit headers, and circuit-breaker state."
          illustration="default"
          compact
          action={
            <div className="page-head-actions">
              <GlassButton
                type="button"
                size="sm"
                onClick={loadSnapshot}
                disabled={loading || probing}
              >
                <RefreshCw size={15} />
                <span>Refresh View</span>
              </GlassButton>
              <LiquidWaveButton
                size="sm"
                initialLabel="Verify Groq Auth (/models)"
                hoverLabel="Probe Models"
                loadingLabel="Checking…"
                loading={probing}
                disabled={probing}
                icon={<ShieldCheck size={15} />}
                onClick={() => handleRunProbe(false)}
                data-testid="run-diag-models-probe"
              />
              <GlassButton
                type="button"
                size="sm"
                onClick={() => handleRunProbe(true)}
                disabled={probing}
                data-testid="run-diag-completion-probe"
              >
                <Zap size={15} />
                <span>Run Completion Probe</span>
              </GlassButton>
            </div>
          }
        />

        {error && (
          <div className="upload-error-banner" role="alert">
            <AlertTriangle size={18} className="banner-icon" />
            <div className="banner-content">
              <strong>Diagnostic check notice</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        <div className="diag-kpi-grid" data-testid="diag-status-grid">
          <div className="bento-card diag-card">
            <div className="diag-card-head">
              <span>Backend Status</span>
              <CheckCircle2 size={16} />
            </div>
            <strong className="diag-value">{diag?.backend_reachable ? 'Reachable' : loading ? 'Checking…' : 'Unknown'}</strong>
            <small className="muted-sm">Circuit breaker: {diag?.circuit_state || 'closed'}</small>
          </div>

          <div className="bento-card diag-card">
            <div className="diag-card-head">
              <span>Groq Auth State</span>
              <Activity size={16} />
            </div>
            <strong className="diag-value" data-testid="diag-auth-status">{statusInfo.label}</strong>
            <small className="muted-sm">
              Key env source: <code>{diag?.env_source || 'unknown'}</code>
            </small>
          </div>

          <div className="bento-card diag-card">
            <div className="diag-card-head">
              <span>Configured Default Model</span>
              <Cpu size={16} />
            </div>
            <strong className="diag-value diag-mono">{diag?.configured_model || modelId}</strong>
            <small className="muted-sm">Active session model: {modelId}</small>
          </div>

          <div className="bento-card diag-card">
            <div className="diag-card-head">
              <span>Cache &amp; Concurrency</span>
              <Database size={16} />
            </div>
            <strong className="diag-value">
              {diag?.cache_stats?.embedding_cache_entries ?? 0} cached vectors
            </strong>
            <small className="muted-sm">
              Max concurrent slots: {diag?.max_concurrency ?? 6} · Timeout {diag?.timeouts?.read_seconds ?? 45}s
            </small>
          </div>
        </div>

        <div className="diag-two-col">
          <section className="bento-card">
            <h2>Last Observed Events</h2>
            <div className="diag-kv-list">
              <div className="diag-kv-row">
                <span>Last Success</span>
                <span>
                  {diag?.last_success
                    ? `${diag.last_success.operation} · ${diag.last_success.model} · ${diag.last_success.latency_ms} ms`
                    : 'No completed provider call yet'}
                </span>
              </div>
              <div className="diag-kv-row">
                <span>Last Failure</span>
                <span>
                  {diag?.last_failure
                    ? `${diag.last_failure.error_type}: ${diag.last_failure.message}`
                    : 'None recorded'}
                </span>
              </div>
              <div className="diag-kv-row">
                <span>Remaining Requests / Tokens</span>
                <span>
                  {rlHeaders['x-ratelimit-remaining-requests'] || '—'} req /{' '}
                  {rlHeaders['x-ratelimit-remaining-tokens'] || '—'} tokens
                </span>
              </div>
              <div className="diag-kv-row">
                <span>Retry-After Header</span>
                <span>{rlHeaders['retry-after'] || 'None'}</span>
              </div>
              <div className="diag-kv-row">
                <span>Error Categories</span>
                <span>
                  {errorCounts.length > 0
                    ? errorCounts.map(([k, v]) => `${k} (${v})`).join(', ')
                    : '0 errors'}
                </span>
              </div>
            </div>
          </section>

          <section className="bento-card">
            <h2>Evaluated Groq Models</h2>
            <p className="muted-sm">
              Only models confirmed present on your account catalog (via explicit verification) are marked available.
            </p>
            <div className="diag-model-list">
              {candidates.map((cand) => (
                <div key={cand.id} className="diag-model-row">
                  <div>
                    <div className="diag-model-title">
                      <code>{cand.id}</code>
                      <span className="mini-badge">{cand.tier}</span>
                      {cand.is_default && <span className="mini-active-tag">Default</span>}
                    </div>
                    <p className="muted-sm">{cand.notes}</p>
                  </div>
                  <div className="diag-model-actions">
                    <span className="muted-sm">
                      {modelsInfo?.checked_live
                        ? cand.verified_available
                          ? 'Available'
                          : 'Unavailable'
                        : cand.is_default
                          ? 'Configured'
                          : 'Unverified'}
                    </span>
                    {onSelectModel && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => onSelectModel(cand.id)}
                        disabled={modelId === cand.id}
                      >
                        {modelId === cand.id ? 'Selected' : 'Use'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {recent.length > 0 && (
          <section className="bento-card">
            <h2>Recent Sanitized Request Trace ({recent.length})</h2>
            <div className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Operation</th>
                    <th>Model</th>
                    <th>Status</th>
                    <th>Latency</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.map((item, idx) => (
                    <tr key={`${item.request_id}-${idx}`}>
                      <td><code>{item.request_id}</code></td>
                      <td>{item.operation}</td>
                      <td><code>{item.model}</code></td>
                      <td>{item.error_type || item.status}</td>
                      <td>{item.latency_ms !== null && item.latency_ms !== undefined ? `${item.latency_ms} ms` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
