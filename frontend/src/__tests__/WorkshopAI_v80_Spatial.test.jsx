import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import FlashcardsView from '../components/FlashcardsView';
import QuizLabView from '../components/QuizLabView';
import DocumentsView from '../components/DocumentsView';
import OverviewDashboard from '../components/OverviewDashboard';
import ChatPanel from '../components/ChatPanel';
import ProgressRing from '../components/spatial/ProgressRing';
import SettingsView from '../components/SettingsView';
import { MotionPreferencesProvider } from '../components/spatial/MotionPreferences';

function jsonResponse(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('Workshop AI 8.0: Spatial OS, Flicker-Free Metrics & Custom Generation Studio', () => {
  it('prevents navigation metric flicker between Overview and Documents while forwarding Chat response_length', async () => {
    const docMeta = {
      doc_id: 'doc_lin',
      filename: 'WEEk-8(Linear-D4).pdf',
      source_type: 'pdf',
      passage_count: 14,
      page_count: 10,
      version: 1,
      uploaded_at: '2026-12-07T04:00:00Z',
      passages: [{ passage_id: 'P1', location_label: 'Page 1', text: 'Use df.dropna().' }],
    };
    const docsList = [
      docMeta,
      { ...docMeta, doc_id: 'doc_cn', filename: 'CN Lab Manual.pdf', is_active: false },
      { ...docMeta, doc_id: 'doc_v2', filename: 'summary.txt', is_active: false },
    ];
    let lastChatBody = null;
    let resolveSlowRevalidation;

    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
          document_count: 3,
          features: { auth_available: false, public_research: true, concept_labs: true },
        });
      }
      if (url.includes('/api/documents?include_passages=false')) {
        return jsonResponse(docsList);
      }
      if (url.endsWith('/api/analytics')) {
        const analyticsCalls = fetchMock.mock.calls.filter(([u]) => u.endsWith('/api/analytics')).length;
        if (analyticsCalls >= 2) {
          return new Promise((resolve) => {
            resolveSlowRevalidation = () =>
              resolve(
                new Response(
                  JSON.stringify({
                    documents_count: 3,
                    passages_count: 42,
                    recovery_sessions_count: 0,
                    recovery_completion_pct: 0,
                    average_quiz_score_pct: 54,
                    quiz_attempts_count: 2,
                    flashcards_reviewed: 0,
                    flashcards_total: 0,
                    recent_recovery: [],
                  }),
                  { status: 200, headers: { 'Content-Type': 'application/json' } }
                )
              );
          });
        }
        return jsonResponse({
          documents_count: 3,
          passages_count: 42,
          recovery_sessions_count: 0,
          recovery_completion_pct: 0,
          average_quiz_score_pct: 54,
          quiz_attempts_count: 2,
          flashcards_reviewed: 0,
          flashcards_total: 0,
          recent_recovery: [],
        });
      }
      if (url.endsWith('/api/conversations') || url.endsWith('/api/models?refresh=false')) {
        return jsonResponse([]);
      }
      if (url.includes('/suggestions')) {
        return jsonResponse({ suggestions: [] });
      }
      if (url.endsWith('/api/chat')) {
        lastChatBody = JSON.parse(options.body);
        return jsonResponse({
          answer: 'Concise answer: df.dropna() drops NaN rows. [1]',
          grounded: true,
          evidence_status: 'supported',
          citations: [],
          doc_id: 'doc_lin',
          filename: 'WEEk-8(Linear-D4).pdf',
          model: 'openai/gpt-oss-20b',
          suggested_followups: [],
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // Open Chat -> switch response length to Concise and send query
    await waitFor(() => expect(screen.getByTestId('document-status-pill')).toHaveTextContent('WEEk-8(Linear-D4).pdf'));
    fireEvent.click(screen.getByTestId('chat-options-trigger'));
    fireEvent.click(screen.getByRole('button', { name: /^Concise$/i }));
    fireEvent.change(screen.getByTestId('question-input'), { target: { value: 'How to handle missing rows?' } });
    fireEvent.click(screen.getByTestId('ask-button'));
    await waitFor(() => expect(lastChatBody?.response_length).toBe('concise'));

    // Navigate to Overview -> wait for measured 54% and 03
    fireEvent.click(screen.getByRole('button', { name: /^Overview$/i }));
    await waitFor(() => {
      expect(screen.getByText('54%')).toBeInTheDocument();
      expect(screen.getByText('03')).toBeInTheDocument();
    });

    // Switch Overview -> Documents -> back to Overview while analytics revalidation is STILL pending
    fireEvent.click(screen.getByRole('button', { name: /Documents/i }));
    await waitFor(() => expect(screen.getByText('Document Library')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /^Overview$/i }));

    // Immediately verify zero flicker to '—' or '01' before pending fetch resolves!
    expect(screen.getByText('54%')).toBeInTheDocument();
    expect(screen.getByText('03')).toBeInTheDocument();
    expect(screen.queryByText('—')).not.toBeInTheDocument();
    resolveSlowRevalidation?.();
  });

  it('validates Flashcards custom counts (1-100), triggers progressive batch job, and supports mid-run Cancel', async () => {
    window.localStorage.clear();
    let pollCount = 0;
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/flashcards')) return jsonResponse([]);
      if (url.endsWith('/api/generation/jobs')) {
        return jsonResponse({
          job_id: 'job_fc_30',
          target: 'flashcards',
          status: 'running',
          requested_count: 30,
          generated_count: 10,
          batches_completed: 1,
          batches_total: 3,
          items: [{ card_id: 'fc_1', topic: 'TCP', difficulty: 'medium', front: 'Q1', back: 'A1', interval_days: 1, repetitions: 0, citations: [] }],
        });
      }
      if (url.endsWith('/api/generation/jobs/job_fc_30')) {
        pollCount += 1;
        return jsonResponse({
          job_id: 'job_fc_30',
          target: 'flashcards',
          status: pollCount >= 2 ? 'cancelled' : 'running',
          requested_count: 30,
          generated_count: 10,
          batches_completed: 1,
          batches_total: 3,
          warning_message: pollCount >= 2 ? 'Saved 10 of 30 verified flashcards after cancellation.' : null,
          items: Array.from({ length: 10 }, (_, idx) => ({
            card_id: `fc_${idx + 1}`,
            topic: 'TCP',
            difficulty: 'medium',
            front: `TCP Concept ${idx + 1}`,
            back: `TCP Answer ${idx + 1}`,
            interval_days: 1,
            repetitions: 0,
            citations: [],
          })),
        });
      }
      if (url.endsWith('/api/generation/jobs/job_fc_30/cancel')) {
        return jsonResponse({
          job_id: 'job_fc_30',
          target: 'flashcards',
          status: 'cancelled',
          requested_count: 30,
          generated_count: 10,
          batches_completed: 1,
          batches_total: 3,
          warning_message: 'Cancellation requested; saved 10 of 30.',
          items: [],
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionPreferencesProvider>
        <FlashcardsView activeDoc={{ doc_id: 'd1', filename: 'cn.pdf' }} documents={[{ doc_id: 'd1', filename: 'cn.pdf' }]} />
      </MotionPreferencesProvider>
    );

    // Selecting decimal or >100 shows strict validation notice and blocks submission
    const numInput = screen.getByLabelText('Card Count');
    fireEvent.change(numInput, { target: { value: '120' } });
    expect(screen.getByTestId('gen-quantity-error')).toHaveTextContent('between 1 and 100');

    // Preset 30 selects cleanly -> Generate starts progressive job -> Cancel stops & preserves 10 cards
    fireEvent.click(screen.getByTestId('preset-fc-count-30'));
    expect(screen.queryByTestId('gen-quantity-error')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Generate Flashcards/i }));

    await waitFor(() => expect(screen.getByTestId('gen-progress-card')).toBeInTheDocument());
    fireEvent.click(screen.getByTestId('cancel-generation-btn'));

    await waitFor(() => expect(screen.getByText('Card 1 of 10')).toBeInTheDocument());
    expect(screen.getByText('TCP Concept 1')).toBeInTheDocument();
  });

  it('renders Quiz Lab Exam Mode, navigator chips, multi-select, fill-blank, and format breakdown', async () => {
    window.localStorage.clear();
    let submittedAnswers = null;
    const fetchMock = vi.fn((url, opts) => {
      if (url.endsWith('/api/quiz/attempts')) return jsonResponse([]);
      if (url.endsWith('/api/quiz/generate')) {
        return jsonResponse({
          quiz_id: 'qz_v8_exam',
          topic: 'Lab Rules',
          difficulty: 'mixed',
          doc_ids: ['d1'],
          mode: 'exam',
          time_limit_minutes: 20,
          questions: [
            { question_id: 'q1', question_type: 'multi_select', topic: 'Eval', difficulty: 'medium', prompt: 'Pick two metrics:', options: ['RMSE', 'R2', 'DNS'] },
            { question_id: 'q2', question_type: 'fill_blank', topic: 'Clean', difficulty: 'easy', prompt: 'Use df.____() to drop NaNs.', options: [] },
          ],
        });
      }
      if (url.endsWith('/api/quiz/submit')) {
        submittedAnswers = JSON.parse(opts.body).answers;
        return jsonResponse({
          attempt_id: 'att_1',
          quiz_id: 'qz_v8_exam',
          topic: 'Lab Rules',
          score_pct: 100,
          correct_count: 2,
          total_count: 2,
          created_at: '2026-12-07T08:00:00Z',
          results: [
            { question_id: 'q1', question_type: 'multi_select', prompt: 'Pick two metrics:', student_answer: 'RMSE | R2', correct_answer: 'RMSE | R2', is_correct: true, scoring_method: 'deterministic', score_fraction: 1, explanation: 'Both measure regression error.', feedback: 'Exact.', citations: [] },
            { question_id: 'q2', question_type: 'fill_blank', prompt: 'Use df.____() to drop NaNs.', student_answer: 'dropna', correct_answer: 'dropna', is_correct: true, scoring_method: 'deterministic', score_fraction: 1, explanation: 'Drops null rows.', feedback: 'Exact.', citations: [] },
          ],
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<QuizLabView activeDoc={{ doc_id: 'd1', filename: 'ml.pdf' }} documents={[{ doc_id: 'd1', filename: 'ml.pdf' }]} />);

    fireEvent.click(screen.getByRole('button', { name: /Exam Mode/i }));
    fireEvent.click(screen.getByRole('button', { name: /All Mixed/i }));
    fireEvent.click(screen.getByRole('button', { name: /Generate Quiz/i }));

    await waitFor(() => expect(screen.getByText('Exam Key Locked Server-Side')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('RMSE'));
    fireEvent.click(screen.getByLabelText('R2'));
    fireEvent.change(screen.getByPlaceholderText(/Fill in the blank/i), { target: { value: 'dropna' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Quiz Answers/i }));

    await waitFor(() => expect(screen.getByText('Quiz Result: 100%')).toBeInTheDocument());
    expect(submittedAnswers.q1).toEqual(['RMSE', 'R2']);
    expect(submittedAnswers.q2).toBe('dropna');
    expect(screen.getByText('multi select: 1/1')).toBeInTheDocument();
    expect(screen.getByText('fill blank: 1/1')).toBeInTheDocument();
  });

  it('switches DocumentsView cleanly between Dimensional Grid and List views', () => {
    const doc = { doc_id: 'd1', filename: 'Workshop.pdf', source_type: 'pdf', passage_count: 8, version: 1, is_active: true };
    render(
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
    );

    const gridBtn = screen.getByRole('button', { name: 'Grid view' });
    const listBtn = screen.getByRole('button', { name: 'List view' });
    expect(gridBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(listBtn);
    expect(listBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('verifies SettingsView controls and collapsible DocumentsView Technical details', () => {
    const onModelChange = vi.fn();
    const { unmount } = render(
      <MotionPreferencesProvider>
        <SettingsView
          theme="light"
          onToggleTheme={vi.fn()}
          modelId="openai/gpt-oss-20b"
          defaultModelId="openai/gpt-oss-20b"
          availableModels={['openai/gpt-oss-20b', 'llama-3.3-70b-versatile']}
          onModelChange={onModelChange}
        />
      </MotionPreferencesProvider>
    );

    expect(screen.getByTestId('settings-view')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('graphics-mode-balanced'));
    expect(document.documentElement.getAttribute('data-graphics')).toBe('balanced');
    fireEvent.click(screen.getByTestId('quality-tier-high'));
    fireEvent.change(screen.getByLabelText(/Active Groq Model ID/i), {
      target: { value: 'llama-3.3-70b-versatile' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply Model/i }));
    expect(onModelChange).toHaveBeenCalledWith('llama-3.3-70b-versatile');
    unmount();

    const doc = {
      doc_id: 'doc_ref_1',
      filename: 'Operating_Systems.pdf',
      source_type: 'pdf',
      passage_count: 1,
      version: 1,
      content_hash: 'abc123def4567890abcdef',
      is_active: true,
      passages: [{ passage_id: 'P1', location_label: 'Page 1', text: 'Mutual exclusion prevents race conditions.' }],
    };
    render(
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
    );

    const techSummary = screen.getByText(/Technical details/i);
    const detailsEl = techSummary.closest('details');
    expect(detailsEl).toBeTruthy();
    expect(detailsEl.open).toBe(false);
    fireEvent.click(techSummary);
    expect(screen.getByText(/doc_ref_1/)).toBeInTheDocument();
    expect(screen.getByText(/abc123def456/)).toBeInTheDocument();
  });

  it('verifies PDFGPT branding, EN · Balanced popover Escape/outside-click, Overview masonry, and ProgressRing edge values', () => {
    const onNavigate = vi.fn();
    const onTriggerUpload = vi.fn();
    const { unmount } = render(
      <MotionPreferencesProvider>
        <OverviewDashboard
          activeDoc={null}
          documents={[]}
          analyticsData={{
            documents_count: 0,
            passages_count: 0,
            recovery_sessions_count: 0,
            recovery_completion_pct: 0,
            average_quiz_score_pct: null,
            flashcards_total: 0,
            flashcards_reviewed: 0,
            topic_performance: [],
            adaptive_actions: [],
            recent_recovery: [],
          }}
          onNavigate={onNavigate}
          onTriggerUpload={onTriggerUpload}
        />
      </MotionPreferencesProvider>
    );

    expect(screen.getByText('Ask Your PDFs Anything.')).toBeInTheDocument();
    expect(screen.getByText('No handouts yet. Upload your first document.')).toBeInTheDocument();
    expect(document.querySelector('.haven-masonry-columns')).toBeTruthy();
    expect(document.querySelectorAll('.overview-studio-tile')).toHaveLength(6);
    expect(screen.getByRole('button', { name: /Visual Lessons/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /AI Tutor & Exam Coach/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Study Notes/i })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Quiz Lab/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Flashcards/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Workshop Recovery/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Live Voice Tutor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Concept Labs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Mind Maps/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Upload$/i }));
    expect(onTriggerUpload).toHaveBeenCalledTimes(1);
    unmount();

    const { rerender, unmount: unmountRing } = render(
      <MotionPreferencesProvider>
        <ProgressRing percentage={0} label="Zero test" />
      </MotionPreferencesProvider>
    );
    expect(screen.getByRole('img', { name: 'Zero test: 0%' })).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();

    rerender(
      <MotionPreferencesProvider>
        <ProgressRing percentage={100} label="Full test" />
      </MotionPreferencesProvider>
    );
    expect(screen.getByText('100%')).toBeInTheDocument();

    rerender(
      <MotionPreferencesProvider>
        <ProgressRing percentage={null} label="Missing test" />
      </MotionPreferencesProvider>
    );
    expect(screen.getByText('—')).toBeInTheDocument();
    unmountRing();

    const onChangeLanguage = vi.fn();
    const onChangeResponseLength = vi.fn();
    render(
      <MotionPreferencesProvider>
        <ChatPanel
          activeDoc={null}
          documents={[]}
          messages={[]}
          isAsking={false}
          isUploading={false}
          language="en"
          onChangeLanguage={onChangeLanguage}
          responseLength="balanced"
          onChangeResponseLength={onChangeResponseLength}
          retrievalMode="hybrid_rerank"
          onChangeRetrievalMode={vi.fn()}
          useStreaming={false}
          onToggleStreaming={vi.fn()}
          onAskQuestion={vi.fn()}
          onUploadFile={vi.fn()}
        />
      </MotionPreferencesProvider>
    );

    const orbStatus = screen.getByTestId('voice-orb-status');
    expect(orbStatus).toHaveAttribute('data-orb-state', 'disabled');
    expect(orbStatus).toHaveClass('visually-hidden');

    const trigger = screen.getByTestId('chat-options-trigger');
    expect(trigger).toHaveTextContent('EN · Balanced');
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: /Chat and RAG options/i })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Answer language'), { target: { value: 'te' } });
    expect(onChangeLanguage).toHaveBeenCalledWith('te');
    fireEvent.click(screen.getByRole('button', { name: 'Concise' }));
    expect(onChangeResponseLength).toHaveBeenCalledWith('concise');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Chat and RAG options/i })).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: /Chat and RAG options/i })).toBeInTheDocument();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog', { name: /Chat and RAG options/i })).not.toBeInTheDocument();
  });
});
