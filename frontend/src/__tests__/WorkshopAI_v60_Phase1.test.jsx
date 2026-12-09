import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import DiagnosticsView from '../components/DiagnosticsView';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 1: Diagnostics Telemetry, Verified Models & Partial Stream Safety', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens API Diagnostics Console, keeps Not Tested until verified, and updates telemetry on live probe', async () => {
    let probed = false;
    const docMeta = {
      doc_id: 'd_phase1',
      filename: 'lab_handout.pdf',
      source_type: 'pdf',
      status: 'ready',
      passage_count: 2,
      paragraph_count: 2,
      size_bytes: 512,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-07T04:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'd_phase1',
          filename: 'lab_handout.pdf',
          source_type: 'pdf',
          location_label: 'Page 1',
          text: 'Lab step 1: check diagnostics.',
        },
      ],
    };

    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
        });
      }
      if (url.includes('/api/documents')) return jsonResponse([docMeta]);
      if (url.includes('/api/conversations')) return jsonResponse([]);
      if (url.includes('/api/models')) {
        return jsonResponse({
          checked_live: probed,
          default_model: 'openai/gpt-oss-20b',
          available_models: probed ? ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'] : [],
          candidates: [
            {
              id: 'openai/gpt-oss-20b',
              tier: 'default',
              notes: 'Default interactive model',
              is_default: true,
              verified_available: probed,
            },
            {
              id: 'openai/gpt-oss-120b',
              tier: 'high-capability',
              notes: 'Deeper reasoning',
              is_default: false,
              verified_available: probed,
            },
          ],
        });
      }
      if (url.endsWith('/api/diagnostics')) {
        return jsonResponse({
          backend_reachable: true,
          circuit_state: 'closed',
          auth_status: probed ? 'operational' : 'not_tested',
          env_source: 'backend_env_file',
          configured_model: 'openai/gpt-oss-20b',
          max_concurrency: 6,
          timeouts: { read_seconds: 45 },
          cache_stats: { embedding_cache_entries: 12 },
          rate_limit_headers: probed
            ? {
                'x-ratelimit-remaining-requests': '998',
                'x-ratelimit-remaining-tokens': '7500',
              }
            : {},
          error_counts: {},
          last_success: probed
            ? { operation: 'models_probe', model: 'openai/gpt-oss-20b', latency_ms: 142.3 }
            : null,
          last_failure: null,
          recent_requests: probed
            ? [
                {
                  request_id: 'req_probe1',
                  operation: 'models_probe',
                  model: 'openai/gpt-oss-20b',
                  status: 'ok',
                  latency_ms: 142.3,
                },
              ]
            : [],
        });
      }
      if (url.endsWith('/api/diagnostics/probe')) {
        probed = true;
        return jsonResponse({
          backend_reachable: true,
          circuit_state: 'closed',
          auth_status: 'operational',
          env_source: 'backend_env_file',
          configured_model: 'openai/gpt-oss-20b',
          max_concurrency: 6,
          timeouts: { read_seconds: 45 },
          cache_stats: { embedding_cache_entries: 12 },
          available_models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'],
          rate_limit_headers: {
            'x-ratelimit-remaining-requests': '998',
            'x-ratelimit-remaining-tokens': '7500',
          },
          error_counts: {},
          last_success: { operation: 'models_probe', model: 'openai/gpt-oss-20b', latency_ms: 142.3 },
          last_failure: null,
          recent_requests: [
            {
              request_id: 'req_probe1',
              operation: 'models_probe',
              model: 'openai/gpt-oss-20b',
              status: 'ok',
              latency_ms: 142.3,
            },
          ],
        });
      }
      return jsonResponse({});
    });

    vi.stubGlobal('fetch', fetchMock);
    const { unmount } = render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Insights/i })).toBeInTheDocument();
    });

    // Insights goes directly to Learning Analytics; API Diagnostics is hidden from user nav
    fireEvent.click(screen.getByRole('button', { name: /Insights/i }));
    expect(screen.queryByRole('menuitem', { name: /API Diagnostics/i })).not.toBeInTheDocument();
    unmount();

    render(<DiagnosticsView modelId="openai/gpt-oss-20b" onSelectModel={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByText('API Intelligence Console')).toBeInTheDocument();
      expect(screen.getByText('12 cached vectors')).toBeInTheDocument();
    });
    expect(screen.getByTestId('diag-auth-status')).toHaveTextContent('Not Tested');
    expect(screen.getByText('backend_env_file')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('run-diag-models-probe'));

    await waitFor(() => {
      expect(screen.getByTestId('diag-auth-status')).toHaveTextContent('Operational');
    });
    expect(screen.getByText(/998 req \/ 7500 tokens/i)).toBeInTheDocument();
    expect(screen.getByText('req_probe1')).toBeInTheDocument();
    expect(screen.getAllByText('Available').length).toBeGreaterThanOrEqual(2);
  });

  it('preserves partial unverified stream draft clearly inside error card on mid-stream interruption', async () => {
    const docMeta = {
      doc_id: 'd_stream_err',
      filename: 'week8.pdf',
      source_type: 'pdf',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      size_bytes: 256,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-07T04:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'd_stream_err',
          filename: 'week8.pdf',
          source_type: 'pdf',
          location_label: 'Page 1',
          text: 'Regression step drops missing horsepower values.',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
            default_groq_model: 'openai/gpt-oss-20b',
            groq_key_configured: true,
            active_document: docMeta,
          });
        }
        if (url.includes('/api/documents')) return jsonResponse([docMeta]);
        if (url.includes('/api/conversations')) return jsonResponse([]);
        if (url.includes('/api/models')) {
          return jsonResponse({ checked_live: false, candidates: [] });
        }
        if (url.endsWith('/api/chat/stream')) {
          const encoder = new TextEncoder();
          const sseFrames =
            `event: delta\ndata: ${JSON.stringify({ token: '{"answer": "Partial explanation before timeout' })}\n\n` +
            `event: error\ndata: ${JSON.stringify({
              error_type: 'groq_timeout',
              message: 'Groq timed out mid-stream.',
              status_code: 504,
              partial_received: true,
            })}\n\n`;
          const chunks = [encoder.encode(sseFrames)];
          let i = 0;
          return {
            ok: true,
            status: 200,
            body: {
              getReader: () => ({
                read: async () => {
                  if (i < chunks.length) return { done: false, value: chunks[i++] };
                  return { done: true, value: undefined };
                },
              }),
            },
          };
        }
        return jsonResponse({});
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('question-input')).toBeEnabled();
    });

    fireEvent.click(screen.getByTestId('chat-options-trigger'));
    fireEvent.click(screen.getByRole('button', { name: /^Stream/i }));
    const input = screen.getByTestId('question-input');
    fireEvent.change(input, { target: { value: 'Explain missing horsepower step' } });
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });

    await waitFor(() => {
      expect(screen.getByTestId('groq-error-card')).toBeInTheDocument();
    });
    expect(screen.getByTestId('partial-stream-draft')).toHaveTextContent(
      'Incomplete unverified output received before interruption'
    );
    expect(screen.getByTestId('partial-stream-draft')).toHaveTextContent(
      'Partial explanation before timeout'
    );
    // Question text should remain recoverable in composer or retry button
    expect(screen.getByRole('button', { name: /Retry Question/i })).toBeInTheDocument();
  });
});
