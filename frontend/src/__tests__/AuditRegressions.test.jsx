import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { vi } from 'vitest';
import App from '../App';
import ChatPanel from '../components/ChatPanel';
import DocumentsView from '../components/DocumentsView';
import EvalLabView from '../components/EvalLabView';
import LoginView from '../components/LoginView';
import MarkdownRenderer from '../components/MarkdownRenderer';
import PasteNotesModal from '../components/PasteNotesModal';
import QuizLabView from '../components/QuizLabView';
import RecoveryView from '../components/RecoveryView';
import FloatingNav from '../components/bento/FloatingNav';
import StudioSubNav from '../components/bento/StudioSubNav';
import OverviewDashboard from '../components/OverviewDashboard';
import { MotionProvider } from '../components/motion/MotionEngine';
import {
  fetchHealth,
  getSessionToken,
  setAuthExpiredHandler,
  setSessionToken,
  uploadHandoutFile,
  uploadHandoutFileResilient,
} from '../api';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Audit Regression Suite: Workspace State Preservation & Timer Safety', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  test('renaming a secondary (non-active) document preserves the active document and chat messages', async () => {
    const docA = {
      doc_id: 'doc_a',
      filename: 'alpha_notes.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      is_active: true,
      uploaded_at: '2026-12-08T01:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_a',
          filename: 'alpha_notes.txt',
          source_type: 'txt',
          text: 'Alpha primary fact: port 7711.',
          location_label: 'Paragraph 1',
        },
      ],
    };
    let docB = {
      doc_id: 'doc_b',
      filename: 'beta_secondary.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      is_active: false,
      uploaded_at: '2026-12-08T00:30:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_b',
          filename: 'beta_secondary.txt',
          source_type: 'txt',
          text: 'Beta secondary note.',
          location_label: 'Paragraph 1',
        },
      ],
    };

    const fetchMock = vi.fn(async (url, init = {}) => {
      const sUrl = String(url);
      if (sUrl.endsWith('/api/health')) {
        return jsonResponse({ status: 'ok', groq_key_configured: true, auth_required: false, active_document: docA });
      }
      if (sUrl.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: false, auth_required: false, user: null });
      }
      if (sUrl.includes('/api/documents?include_passages=false')) {
        return jsonResponse([docA, docB]);
      }
      if (sUrl.endsWith('/api/document')) {
        return jsonResponse(docA);
      }
      if (sUrl.endsWith('/api/conversations')) {
        return jsonResponse([]);
      }
      if (sUrl.endsWith('/api/models?refresh=false')) {
        return jsonResponse({ default_model: 'openai/gpt-oss-20b', candidates: [] });
      }
      if (sUrl.endsWith('/api/analytics')) {
        return jsonResponse({ documents_count: 2, passages_count: 2, weekly_activity: [] });
      }
      if (sUrl.endsWith('/api/documents/doc_b') && init.method === 'PATCH') {
        const body = JSON.parse(init.body);
        docB = { ...docB, filename: body.filename, is_active: false };
        return jsonResponse(docB);
      }
      if (sUrl.includes('/suggestions')) {
        return jsonResponse({ doc_id: 'doc_a', suggestions: ['What port does Alpha use?'] });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    window.history.replaceState({}, '', '?view=documents');
    render(<App />);

    const docsNavBtn = await screen.findByRole('button', { name: /Documents \(2\)/i });
    fireEvent.click(docsNavBtn);

    await screen.findByText('beta_secondary.txt', {}, { timeout: 6000 });
    await screen.findByText(/^Active$/, {}, { timeout: 3000 });
    const moreBtn = screen.getByRole('button', { name: 'More actions for beta_secondary.txt' });
    fireEvent.click(moreBtn);
    expect(moreBtn.closest('.doc-card')).toHaveClass('doc-card-menu-open');
    fireEvent.click(await screen.findByRole('menuitem', { name: /Rename/i }));

    const renameInput = screen.getByDisplayValue('beta_secondary.txt');
    fireEvent.change(renameInput, { target: { value: 'beta_renamed.txt' } });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    await waitFor(() => {
      expect(screen.getByText('beta_renamed.txt')).toBeInTheDocument();
      expect(screen.getByText(/^Active$/)).toBeInTheDocument();
    });

    expect(screen.getAllByText('alpha_notes.txt').length).toBeGreaterThanOrEqual(1);
  });

  test('MarkdownRenderer CodeBlock cleans copy timer on unmount without firing late updates', async () => {
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    const { unmount } = render(<MarkdownRenderer text={'```python\nprint("hello")\n```'} />);
    const copyBtn = screen.getByRole('button', { name: 'Copy code' });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Copied code' })).toBeInTheDocument();
    });

    unmount();
    expect(clearTimeoutSpy).toHaveBeenCalled();
  });

  test('URL query ?view=studio_hub opens Learning Studio Hub directly', async () => {
    window.history.replaceState({}, '', '/?view=studio_hub');
    const fetchMock = vi.fn(async (url) => {
      const sUrl = String(url);
      if (sUrl.endsWith('/api/health')) {
        return jsonResponse({ status: 'ok', groq_key_configured: true, auth_required: false });
      }
      if (sUrl.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: false, auth_required: false, user: null });
      }
      return jsonResponse([]);
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('learning-studio-hub')).toBeInTheDocument();
    });
    window.history.replaceState({}, '', '/');
  });

  test('PasteNotesModal preserves typed notes when parent re-renders with new callback props', () => {
    const firstSubmit = vi.fn();
    const { rerender } = render(
      <PasteNotesModal isOpen isSubmitting={false} onClose={() => {}} onSubmit={firstSubmit} />
    );
    const bodyInput = screen.getByLabelText('Notes Text');
    fireEvent.change(bodyInput, { target: { value: 'Preserved lecture content' } });

    rerender(
      <PasteNotesModal isOpen isSubmitting={false} onClose={() => {}} onSubmit={vi.fn()} />
    );
    expect(screen.getByLabelText('Notes Text')).toHaveValue('Preserved lecture content');
  });

  test('EvalLabView executes RAG benchmark suite and surfaces backend error states cleanly', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          dataset: [{ case_id: 'c1', category: 'factual', question: 'Q1' }],
        })
      )
      .mockResolvedValueOnce(
        jsonResponse({
          dataset_size: 54,
          indexing_total_ms: 42.5,
          process_memory_mb: 198.2,
          comparison: [
            { label: 'FAISS Baseline', recall_at_1: 0.83, recall_at_3: 0.87, mrr: 0.88, p50_latency_ms: 9.5, p95_latency_ms: 12.2 },
            { label: 'Hybrid (FAISS+BM25)', recall_at_1: 0.89, recall_at_3: 0.92, mrr: 0.94, p50_latency_ms: 9.4, p95_latency_ms: 13.4 },
            { label: 'Hybrid + Rerank', recall_at_1: 0.98, recall_at_3: 0.96, mrr: 0.99, p50_latency_ms: 9.6, p95_latency_ms: 19.2 },
          ],
          category_breakdown: {
            factual: { total: 10, answerable: 10, recall_at_1: 1.0, recall_at_3: 1.0 },
          },
          cases: [
            {
              id: 'eval_01',
              category: 'factual',
              top_hit_filename: 'os.pdf',
              top_hit_location: 'Page 1',
              expect_answerable: true,
              hit_rank: 1,
              latency_ms: 9.2,
            },
          ],
        })
      )
      .mockResolvedValueOnce(jsonResponse({ detail: 'Simulated suite failure' }, 500));

    vi.stubGlobal('fetch', mockFetch);

    render(<EvalLabView theme="light" />);
    const runBtn = await screen.findByRole('button', { name: /Run Real Benchmark/i });
    fireEvent.click(runBtn);

    await waitFor(() => {
      expect(screen.getByText('42.5 ms')).toBeInTheDocument();
      expect(screen.getByText('Hybrid + Rerank')).toBeInTheDocument();
      expect(screen.getByText('eval_01')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Run Real Benchmark/i }));
    await waitFor(() => {
      expect(screen.getByText(/Simulated suite failure/i)).toBeInTheDocument();
    });
  });

  test('api helpers propagate structured API errors and HTTP status details cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(jsonResponse({ detail: 'Rate limit exceeded' }, 429))
        .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
        .mockRejectedValueOnce(new Error('Network down'))
    );

    const sampleFile = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    await expect(uploadHandoutFile(sampleFile)).rejects.toThrow(/Rate limit exceeded/i);
    await expect(uploadHandoutFile(sampleFile)).rejects.toThrow(/HTTP 502.*starting up, restarting, or out of memory/i);
    await expect(fetchHealth()).rejects.toThrow(/Cannot connect to the Python backend/i);
  });

  test('PasteNotesModal renders and clears upload error messages cleanly', () => {
    const onClearError = vi.fn();
    render(
      <PasteNotesModal
        isOpen
        isSubmitting={false}
        error="Pasted notes contain no readable text."
        onClearError={onClearError}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    );

    expect(screen.getByTestId('paste-notes-error')).toHaveTextContent('no readable text');
    fireEvent.change(screen.getByLabelText('Notes Text'), { target: { value: 'Updated notes' } });
    expect(onClearError).toHaveBeenCalledTimes(1);
  });

  test('PasteNotesModal does not steal focus from the filename input after opening', async () => {
    render(
      <PasteNotesModal
        isOpen
        isSubmitting={false}
        onClose={() => {}}
        onSubmit={() => {}}
      />
    );
    const titleInput = screen.getByLabelText('Handout Label / Filename');
    titleInput.focus();
    expect(document.activeElement).toBe(titleInput);
    await new Promise((r) => setTimeout(r, 40));
    expect(document.activeElement).toBe(titleInput);
  });

  test('LoginView omits Forgot Password recovery links and server env vars on auth failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(jsonResponse({ detail: 'Invalid email or password.' }, 401))
    );

    render(
      <LoginView
        onAuthSuccess={() => {}}
        authMeta={{ password_reset_available: false }}
      />
    );

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'student@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass1' } });
    fireEvent.click(screen.getByTestId('login-submit-btn'));

    const errBanner = await screen.findByTestId('login-error');
    expect(errBanner).toHaveTextContent('Invalid email or password.');
    expect(screen.queryByTestId('forgot-password-link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('smtp-config-notice')).not.toBeInTheDocument();
  });

  test('authenticated active view persists across browser reload without resetting to AI Chat', async () => {
    const signedInUser = {
      user_id: 'user_reload_1',
      email: 'reload@student.edu',
      full_name: 'Ria Student',
      default_workspace_id: 'ws_reload_1',
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const sUrl = String(url);
        if (sUrl.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            features: { auth_available: true },
          });
        }
        if (sUrl.endsWith('/api/auth/me')) {
          return jsonResponse({
            authenticated: true,
            auth_required: true,
            user: signedInUser,
          });
        }
        if (sUrl.endsWith('/api/analytics')) {
          return jsonResponse({
            documents_count: 1,
            passages_count: 3,
            recovery_sessions_count: 0,
            recovery_completion_pct: 0,
            quiz_attempts_count: 0,
            average_quiz_score_pct: null,
            flashcards_reviewed: 0,
            flashcards_total: 0,
            topic_performance: [],
            weekly_activity: [],
            adaptive_actions: [],
            recent_recovery: [],
          });
        }
        return jsonResponse([]);
      })
    );

    const { unmount } = render(<App />);
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: /Workspace Settings/i })).toBeInTheDocument();
        expect(screen.getByText(/Learning Studio/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Navigate to Settings, then simulate full browser reload (unmount + fresh render)
    fireEvent.click(screen.getByRole('button', { name: /Workspace Settings/i }));
    expect(await screen.findByTestId('settings-view', {}, { timeout: 5000 })).toBeInTheDocument();
    unmount();

    render(<App />);
    expect(await screen.findByTestId('settings-view', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByTestId('question-input')).not.toBeInTheDocument();
  });

  test('StudioSubNav renders header collapse toggle and switches cleanly between expanded and collapsed states', () => {
    const onSelectView = vi.fn();
    render(
      <StudioSubNav
        activeView="quiz"
        studioSubTab="tutor"
        onSelectView={onSelectView}
        onSelectStudioTab={vi.fn()}
      />
    );
    const nav = screen.getByTestId('studio-sidebar-nav');
    expect(nav.querySelector('.studio-subnav-header')).toBeInTheDocument();
    expect(nav.querySelector('.studio-subnav-divider')).toBeInTheDocument();
    expect(screen.getByText('Learning Studio')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse module rail' }));
    expect(nav).toHaveClass('is-collapsed');
    expect(screen.queryByText('Learning Studio')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Expand module rail' }));
    expect(nav).not.toHaveClass('is-collapsed');
  });

  test('QuizLabView blocks Enter key premature submit on fill-blank and resets flags/timer on New Quiz', async () => {
    let submitCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).endsWith('/api/quiz/attempts')) return jsonResponse([]);
        if (String(url).endsWith('/api/quiz/generate')) {
          return jsonResponse({
            quiz_id: 'qz_reg_enter',
            topic: 'Enter Guard',
            difficulty: 'intermediate',
            doc_ids: ['d1'],
            mode: 'practice',
            time_limit_minutes: 10,
            questions: [
              {
                question_id: 'q1',
                question_type: 'fill_blank',
                topic: 'Norm',
                difficulty: 'easy',
                prompt: 'The form eliminating partial dependencies is ____.',
                options: [],
              },
            ],
          });
        }
        if (String(url).endsWith('/api/quiz/submit')) {
          submitCalls += 1;
          return jsonResponse({
            attempt_id: 'att_enter_1',
            quiz_id: 'qz_reg_enter',
            topic: 'Enter Guard',
            score_pct: 100,
            correct_count: 1,
            total_count: 1,
            created_at: '2026-12-09T14:00:00Z',
            results: [
              {
                question_id: 'q1',
                question_type: 'fill_blank',
                prompt: 'The form eliminating partial dependencies is ____.',
                student_answer: '2NF',
                correct_answer: '2NF',
                is_correct: true,
                scoring_method: 'deterministic',
                score_fraction: 1,
                explanation: '2NF removes partial dependencies.',
                feedback: 'Exact fill-in-the-blank answer matched deterministically.',
                citations: [],
              },
            ],
          });
        }
        return jsonResponse({});
      })
    );

    render(<QuizLabView activeDoc={{ doc_id: 'd1', filename: 'db.pdf' }} documents={[{ doc_id: 'd1', filename: 'db.pdf' }]} />);
    fireEvent.click(screen.getByRole('button', { name: /Generate Quiz/i }));

    const input = await screen.findByPlaceholderText(/Fill in the blank/i);
    fireEvent.change(input, { target: { value: '2NF' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });
    expect(submitCalls).toBe(0);

    fireEvent.click(screen.getByRole('button', { name: /Mark review/i }));
    expect(screen.getByRole('button', { name: /Flagged/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Submit Quiz Answers/i }));
    expect(await screen.findByText('Quiz Result: 100%')).toBeInTheDocument();
    expect(submitCalls).toBe(1);

    fireEvent.click(screen.getByRole('button', { name: /^New Quiz$/i }));
    expect(screen.queryByText('Quiz Result: 100%')).not.toBeInTheDocument();
  });

  test('FloatingNav search loads selected saved thread, renders distinct passage locations, and mobile drawer exposes Sign out', () => {
    const onSelectView = vi.fn();
    const onLoadConversation = vi.fn();
    const onSignOut = vi.fn();
    render(
      <MotionProvider>
        <FloatingNav
          activeView="overview"
          onSelectView={onSelectView}
          onSelectStudioView={vi.fn()}
          onOpenLanding={vi.fn()}
          onOpenCommandPalette={vi.fn()}
          activeDoc={{
            doc_id: 'doc_1',
            filename: 'notes.pdf',
            passages: [
              { doc_id: 'doc_1', passage_id: 'P1', location_label: 'Page 1', text: 'Attenuation measures signal loss' },
              { doc_id: 'doc_1', passage_id: 'P2', location_label: 'Page 2', text: 'Attenuation across fiber cables' },
            ],
          }}
          docCount={1}
          documents={[]}
          conversations={[{ conv_id: 'conv_abc', title: 'Fiber Attenuation Thread', message_count: 3 }]}
          onLoadConversation={onLoadConversation}
          groqKeyConfigured
          onUploadFile={vi.fn()}
          onOpenPasteModal={vi.fn()}
          theme="light"
          onToggleTheme={vi.fn()}
          authUser={{ user_id: 'u1', email: 'student@uni.edu', display_name: 'Student' }}
          authAvailable
          onOpenLogin={vi.fn()}
          onSignOut={onSignOut}
        />
      </MotionProvider>
    );

    const searchInput = screen.getByTestId('toolbar-search-input');
    fireEvent.focus(searchInput);
    fireEvent.change(searchInput, { target: { value: 'Attenuation' } });

    expect(screen.getByText('Source Page 1')).toBeInTheDocument();
    expect(screen.getByText('Source Page 2')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Fiber Attenuation Thread'));
    expect(onLoadConversation).toHaveBeenCalledWith('conv_abc');
    expect(onSelectView).toHaveBeenCalledWith('chat');

    fireEvent.click(screen.getByRole('button', { name: 'Mobile More Menu' }));
    const mobileSignOut = screen.getByTestId('mobile-signout-btn');
    fireEvent.click(mobileSignOut);
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  test('DocumentsView closes card action menu on Escape and RecoveryView validates custom duration strictly', async () => {
    const doc = {
      doc_id: 'doc_escape',
      filename: 'escape_notes.pdf',
      source_type: 'pdf',
      passage_count: 2,
      page_count: 1,
      size_bytes: 512,
      version: 1,
      uploaded_at: '2026-12-09T10:00:00Z',
      passages: [],
    };
    const fetchMock = vi.fn(async (url) => {
      if (String(url).endsWith('/api/recovery')) return jsonResponse([]);
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionProvider>
        <DocumentsView
          documents={[doc]}
          activeDoc={doc}
          selectedDocIds={[]}
          onToggleSelectedDoc={vi.fn()}
          onUploadFile={vi.fn()}
          onOpenPasteModal={vi.fn()}
          isUploading={false}
          onDocumentsChanged={vi.fn()}
          onOpenChat={vi.fn()}
          onNavigate={vi.fn()}
        />
        <RecoveryView activeDoc={doc} documents={[doc]} />
      </MotionProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: 'More actions for escape_notes.pdf' }));
    expect(screen.getByRole('menuitem', { name: /Rename/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menuitem', { name: /Rename/i })).not.toBeInTheDocument();

    const minsInput = screen.getByLabelText('Custom Session Minutes');
    fireEvent.change(minsInput, { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: /Generate Recovery Plan/i }));
    expect(await screen.findByText(/Count must stay between 5 and 180 minutes/i)).toBeInTheDocument();
    expect(fetchMock.mock.calls.filter(([, opts]) => (opts?.method || 'GET') === 'POST')).toHaveLength(0);
  });

  test('ChatPanel catches inline visual layout switch failures cleanly without unhandled rejection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (String(url).includes('/api/visual/generate')) {
          return jsonResponse({ error_type: 'groq_rate_limit', message: 'Visual endpoint rate limited.' }, 429);
        }
        return jsonResponse({ suggestions: [] });
      })
    );

    render(
      <MotionProvider>
        <ChatPanel
          activeDoc={{ doc_id: 'd1', filename: 'os.pdf', passages: [] }}
          documents={[{ doc_id: 'd1', filename: 'os.pdf', passages: [] }]}
          messages={[
            {
              id: 'm1',
              kind: 'assistant',
              docId: 'd1',
              content: 'Deadlock involves circular wait [1].',
              grounded: true,
              citations: [],
              visualSpec: {
                visual_type: 'flowchart',
                title: 'Deadlock Flow',
                diagram_spec: { nodes: [{ id: '1', label: 'P1' }], edges: [] },
              },
            },
          ]}
          isUploading={false}
          isAsking={false}
          onUploadFile={vi.fn()}
          onOpenPasteModal={vi.fn()}
          onAskQuestion={vi.fn()}
        />
      </MotionProvider>
    );

    const layoutSelect = await screen.findByLabelText('Visual layout type');
    fireEvent.change(layoutSelect, { target: { value: 'concept_map' } });
    expect(await screen.findByText(/Visual endpoint rate limited/i)).toBeInTheDocument();
  });

  test('App automatically recovers from transient HTTP 502 cold-start health error and opens LoginView', async () => {
    let healthCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        const sUrl = String(url);
        if (sUrl.endsWith('/api/health')) {
          healthCalls += 1;
          if (healthCalls === 1) {
            return jsonResponse({ error_type: 'server_error', message: 'Backend waking up' }, 502);
          }
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            active_document: null,
            features: { auth_available: true, auth_required: true, demo_login_enabled: false },
          });
        }
        if (sUrl.endsWith('/api/auth/me')) {
          return jsonResponse({
            authenticated: false,
            auth_required: true,
            demo_login_enabled: false,
            user: null,
          });
        }
        return jsonResponse([]);
      })
    );

    render(<App />);
    expect(await screen.findByTestId('login-view', {}, { timeout: 3000 })).toBeInTheDocument();
    expect(healthCalls).toBeGreaterThanOrEqual(2);
  });

  test('uploadHandoutFileResilient recovers from cold-start 502 and completes background upload job', async () => {
    let jobStarts = 0;
    let jobPolls = 0;
    const progressEvents = [];

    const fetchMock = vi.fn(async (url) => {
      const sUrl = String(url);
      if (sUrl.endsWith('/api/upload/jobs')) {
        jobStarts += 1;
        if (jobStarts === 1) {
          return new Response('Bad Gateway', { status: 502 });
        }
        return jsonResponse(
          {
            job_id: 'upj_123',
            filename: 'notes.pdf',
            status: 'running',
            stage: 'parsing',
            stage_label: 'Extracting passages…',
            progress_pct: 12,
          },
          202
        );
      }
      if (sUrl.endsWith('/api/health')) {
        return jsonResponse({ status: 'ok', groq_key_configured: true });
      }
      if (sUrl.endsWith('/api/auth/me')) {
        return jsonResponse({ authenticated: true, auth_required: true });
      }
      if (sUrl.endsWith('/api/upload/jobs/upj_123')) {
        jobPolls += 1;
        if (jobPolls === 1) {
          return jsonResponse({
            job_id: 'upj_123',
            filename: 'notes.pdf',
            status: 'running',
            stage: 'indexing',
            stage_label: 'Indexing passages (10/20)…',
            progress_pct: 55,
          });
        }
        return jsonResponse({
          job_id: 'upj_123',
          filename: 'notes.pdf',
          status: 'ready',
          stage: 'ready',
          stage_label: 'Indexed 20 passages cleanly.',
          progress_pct: 100,
          document: { doc_id: 'doc_up1', filename: 'notes.pdf', passage_count: 20, status: 'ready' },
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const pdfFile = new File(['%PDF-1.4\nsample'], 'notes.pdf', { type: 'application/pdf' });
    const doc = await uploadHandoutFileResilient(pdfFile, {
      forceResilient: true,
      onProgress: (info) => progressEvents.push(info),
    });
    expect(doc.doc_id).toBe('doc_up1');
    expect(jobStarts).toBe(2);
    expect(jobPolls).toBe(2);
    expect(progressEvents.some((e) => e.phase === 'waking')).toBe(true);
    expect(progressEvents.some((e) => e.progressPct === 55)).toBe(true);
  });

  test('OverviewDashboard preserves Upload PDF/TXT CTA on empty workspace even after analytics returns empty_workspace', () => {
    const onTriggerUpload = vi.fn();
    render(
      <MotionProvider>
        <OverviewDashboard
          activeDoc={null}
          documents={[]}
          analyticsData={{
            documents_count: 0,
            passages_count: 0,
            recovery_sessions_count: 0,
            recovery_completion_pct: 0,
            flashcards_reviewed: 0,
            flashcards_total: 0,
            adaptive_actions: [
              {
                rule_id: 'empty_workspace',
                action: 'Upload or paste your first workshop handout',
                reason: 'Triggered because your document library currently has 0 indexed handouts.',
                target_view: 'documents',
              },
            ],
          }}
          userName="Tester"
          onNavigate={vi.fn()}
          onSelectStudioTab={vi.fn()}
          onTriggerUpload={onTriggerUpload}
          onOpenPasteModal={vi.fn()}
        />
      </MotionProvider>
    );

    const uploadBtn = screen.getByRole('button', { name: /Upload PDF\/TXT/i });
    fireEvent.click(uploadBtn);
    expect(onTriggerUpload).toHaveBeenCalledTimes(1);
  });

  test('401 session_expired clears bearer session token and notifies authExpiredHandler', async () => {
    const onExpired = vi.fn();
    setAuthExpiredHandler(onExpired);
    setSessionToken('stale_bearer_tok_123');
    expect(getSessionToken()).toBe('stale_bearer_tok_123');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        jsonResponse({ error_type: 'session_expired', message: 'Your sign-in session expired.' }, 401)
      )
    );

    const sampleFile = new File(['notes'], 'notes.txt', { type: 'text/plain' });
    await expect(uploadHandoutFile(sampleFile)).rejects.toThrow(/expired/i);
    expect(getSessionToken()).toBe('');
    expect(onExpired).toHaveBeenCalledTimes(1);
    setAuthExpiredHandler(null);
  });

  test('signing out from Insights unmounts AnalyticsView cleanly before revoking session (no trailing 401 analytics fetch)', async () => {
    let signedOut = false;
    const unauthAnalyticsCalls = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url, init = {}) => {
        const sUrl = String(url);
        if (sUrl.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            active_document: { doc_id: 'd1', filename: 'notes.pdf', passage_count: 1, passages: [] },
            features: { auth_available: true, auth_required: true, demo_login_enabled: false },
          });
        }
        if (sUrl.endsWith('/api/auth/me')) {
          return jsonResponse(
            signedOut
              ? { authenticated: false, auth_required: true, demo_login_enabled: false, user: null }
              : {
                  authenticated: true,
                  auth_required: true,
                  demo_login_enabled: false,
                  csrf_token: 'c1',
                  user: { user_id: 'u1', display_name: 'Signout Tester', default_workspace_id: 'ws_u1' },
                }
          );
        }
        if (sUrl.endsWith('/api/auth/logout') && init.method === 'POST') {
          signedOut = true;
          return jsonResponse({ logged_out: true });
        }
        if (sUrl.endsWith('/api/analytics')) {
          if (signedOut) {
            unauthAnalyticsCalls.push(sUrl);
            return jsonResponse({ error_type: 'authentication_required', message: 'Sign in required' }, 401);
          }
          return jsonResponse({ documents_count: 1, passages_count: 1, flashcards_total: 0, flashcards_reviewed: 0, weekly_activity: [] });
        }
        if (sUrl.includes('/api/documents')) return jsonResponse([{ doc_id: 'd1', filename: 'notes.pdf', passage_count: 1, is_active: true }]);
        if (sUrl.includes('/api/conversations')) return jsonResponse([]);
        if (sUrl.includes('/api/models')) return jsonResponse({ default_model: 'openai/gpt-oss-20b', available_models: [] });
        return jsonResponse({});
      })
    );

    window.history.replaceState({}, '', '?view=analytics');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Learning Analytics/i }, { timeout: 5000 })).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nav-signout-btn'));
    expect(await screen.findByTestId('login-view', {}, { timeout: 5000 })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 40));
    expect(unauthAnalyticsCalls).toHaveLength(0);
  });
});
