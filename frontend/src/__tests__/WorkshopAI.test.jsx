import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MarkdownRenderer from '../components/MarkdownRenderer';

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

describe('Workshop AI 3.0 Platform Features', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders untrusted markdown/script tags safely without HTML injection', () => {
    const { container } = render(
      <MarkdownRenderer
        text={'**Safe Bold** `<script>alert(1)</script>` and <img src=x onerror=alert(1)> [1]'}
        citations={[
          {
            citation_number: 1,
            passage_id: 'P1',
            filename: 'notes.txt',
            location_label: 'Paragraph 1',
            supporting_text: 'Safe text',
          },
        ]}
        messageId="m1"
        messageDocId="d1"
      />
    );
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('Safe Bold')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '[1]' })).toBeInTheDocument();
  });

  it('navigates Overview, Documents delete confirmation, Recovery, Quiz Lab, and Theme toggle', async () => {
    const docMeta = {
      doc_id: 'd1',
      filename: 'workshop_handout_v1.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 5,
      paragraph_count: 5,
      size_bytes: 1259,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-05T08:00:00Z',
      passages: [
        {
          passage_id: 'P3',
          doc_id: 'd1',
          filename: 'workshop_handout_v1.txt',
          source_type: 'txt',
          text: 'Submit results.csv after Lab 2.',
          section_number: 2,
          paragraph_number: 3,
          location_label: 'Section 2 · Paragraph 3',
        },
      ],
    };

    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
          document_count: 1,
        });
      }
      if (url.includes('/api/documents?')) {
        return jsonResponse([docMeta]);
      }
      if (url.endsWith('/api/conversations')) {
        return jsonResponse([]);
      }
      if (url.endsWith('/api/analytics')) {
        return jsonResponse({
          documents_count: 1,
          passages_count: 5,
          conversations_count: 0,
          recovery_sessions_count: 0,
          recovery_completion_pct: 0,
          quiz_attempts_count: 0,
          average_quiz_score_pct: null,
          flashcards_total: 0,
          flashcards_reviewed: 0,
          topic_performance: [],
          recent_topics: [],
          weak_topics: [],
          recommendations: ['Start a 15-minute Missed Workshop Recovery on workshop_handout_v1.txt.'],
          recent_conversations: [],
          recent_quizzes: [],
          recent_recovery: [],
        });
      }
      if (url.endsWith('/api/recovery') && (!options || !options.method || options.method === 'GET')) {
        return jsonResponse([]);
      }
      if (url.endsWith('/api/recovery') && options?.method === 'POST') {
        return jsonResponse({
          session_id: 'rec_1',
          topic: 'Lab 2 Data Cleaning & Submission',
          doc_ids: ['d1'],
          filenames: ['workshop_handout_v1.txt'],
          knowledge_level: 'beginner',
          duration_minutes: 15,
          language: 'en',
          objective: 'Catch up',
          prerequisites: ['Python venv'],
          essential_topics: ['Lab 2'],
          steps: [
            {
              step_id: 'step_1',
              category: 'Concept',
              title: 'Export results.csv',
              explanation: 'Submit results.csv after Lab 2.',
              cited_passage_ids: ['P3'],
              citations: [
                {
                  citation_number: 1,
                  passage_id: 'P3',
                  filename: 'workshop_handout_v1.txt',
                  source_type: 'txt',
                  location_label: 'Section 2 · Paragraph 3',
                  supporting_text: 'Submit results.csv after Lab 2.',
                  score: 0.9,
                },
              ],
            },
          ],
          final_assessment_prompt: 'Summarize Lab 2.',
          revision_topics: ['snake_case'],
          completed_steps: [],
          created_at: '2026-12-05T08:00:00Z',
          updated_at: '2026-12-05T08:00:00Z',
        });
      }
      if (url.endsWith('/api/recovery/rec_1/progress')) {
        return jsonResponse({
          session_id: 'rec_1',
          topic: 'Lab 2 Data Cleaning & Submission',
          doc_ids: ['d1'],
          filenames: ['workshop_handout_v1.txt'],
          knowledge_level: 'beginner',
          duration_minutes: 15,
          language: 'en',
          objective: 'Catch up',
          prerequisites: ['Python venv'],
          essential_topics: ['Lab 2'],
          steps: [
            {
              step_id: 'step_1',
              category: 'Concept',
              title: 'Export results.csv',
              explanation: 'Submit results.csv after Lab 2.',
              cited_passage_ids: ['P3'],
              citations: [],
            },
          ],
          final_assessment_prompt: 'Summarize Lab 2.',
          revision_topics: ['snake_case'],
          completed_steps: ['step_1'],
          created_at: '2026-12-05T08:00:00Z',
          updated_at: '2026-12-05T08:01:00Z',
        });
      }
      if (url.endsWith('/api/quiz/attempts')) {
        return jsonResponse([]);
      }
      if (url.endsWith('/api/quiz/generate')) {
        return jsonResponse({
          quiz_id: 'quiz_1',
          topic: 'Lab 2',
          difficulty: 'intermediate',
          doc_ids: ['d1'],
          questions: [
            {
              question_id: 'q_1',
              question_type: 'mcq',
              topic: 'Lab 2',
              difficulty: 'intermediate',
              prompt: 'Which file is submitted after Lab 2?',
              options: ['results.csv', 'summary.pdf'],
            },
          ],
        });
      }
      if (url.endsWith('/api/quiz/submit')) {
        return jsonResponse({
          attempt_id: 'att_1',
          quiz_id: 'quiz_1',
          topic: 'Lab 2',
          score_pct: 100,
          correct_count: 1,
          total_count: 1,
          results: [
            {
              question_id: 'q_1',
              question_type: 'mcq',
              prompt: 'Which file is submitted after Lab 2?',
              student_answer: 'results.csv',
              correct_answer: 'results.csv',
              is_correct: true,
              scoring_method: 'deterministic',
              score_fraction: 1.0,
              explanation: 'Section 2 requires results.csv.',
              feedback: 'Exact match.',
              citations: [],
            },
          ],
          created_at: '2026-12-05T08:02:00Z',
        });
      }
      return jsonResponse({});
    });

    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    // Dark mode toggle updates data-theme
    const themeBtn = screen.getByRole('button', { name: /Switch to dark mode/i });
    fireEvent.click(themeBtn);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    // Switch to Overview dashboard
    fireEvent.click(screen.getByRole('button', { name: /^Overview$/i }));
    await waitFor(
      () => {
        expect(screen.getByText('Ask Your PDFs Anything.')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Switch to Documents and verify Delete via actions menu requires confirmation modal
    fireEvent.click(screen.getByRole('button', { name: /Documents/i }));
    await waitFor(() => {
      expect(screen.getByText('Document Library')).toBeInTheDocument();
    });
    fireEvent.click(screen.getAllByRole('button', { name: /More actions for/i })[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete/i }));
    expect(screen.getByText('Delete Handout?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));

    // Switch to Recovery and generate + mark step complete
    fireEvent.click(screen.getByRole('button', { name: /Recovery/i }));
    await waitFor(() => {
      expect(screen.getByText('Missed Workshop Recovery')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Generate Recovery Plan/i }));
    await waitFor(() => {
      expect(screen.getByText('Export results.csv')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Mark Export results.csv complete/i }));
    await waitFor(() => {
      expect(screen.getByText('100%')).toBeInTheDocument();
    });

    // Switch to Quiz Lab and complete deterministic quiz
    fireEvent.click(screen.getByRole('button', { name: /Quiz Lab/i }));
    await waitFor(() => {
      expect(screen.getByText('Smart Quiz Lab')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Generate Quiz/i }));
    await waitFor(() => {
      expect(screen.getByText('Which file is submitted after Lab 2?')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByLabelText('results.csv'));
    fireEvent.click(screen.getByRole('button', { name: /Submit Quiz Answers/i }));
    await waitFor(() => {
      expect(screen.getByText('Quiz Result: 100%')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /^New Quiz$/i })).toBeInTheDocument();
  }, 12000);

  it('closes PasteNotesModal and Delete confirmation modal cleanly with Escape key', async () => {
    const docMeta = {
      doc_id: 'd1',
      filename: 'workshop_handout_v1.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      size_bytes: 120,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-05T08:00:00Z',
      passages: [],
    };
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
          document_count: 1,
        });
      }
      if (url.includes('/api/documents?')) {
        return jsonResponse([docMeta]);
      }
      if (url.endsWith('/api/conversations')) {
        return jsonResponse([]);
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    // Open Paste Notes modal and close with Escape
    fireEvent.click(screen.getAllByRole('button', { name: /Paste Notes/i })[0]);
    expect(screen.getByText('Paste Workshop Notes')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Paste Workshop Notes')).not.toBeInTheDocument();
    });

    // Open Documents -> Delete confirmation via actions menu -> close with Escape
    fireEvent.click(screen.getByRole('button', { name: /Documents/i }));
    await waitFor(() => {
      expect(screen.getByText('Document Library')).toBeInTheDocument();
    });
    fireEvent.click(screen.getAllByRole('button', { name: /More actions for/i })[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: /Delete/i }));
    expect(screen.getByText('Delete Handout?')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Delete Handout?')).not.toBeInTheDocument();
    });
  });

  it('prevents overlapping chat submissions and preserves New Quiz reset flow', async () => {
    const docMeta = {
      doc_id: 'd1',
      filename: 'workshop_handout_v1.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      size_bytes: 120,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-05T08:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'd1',
          filename: 'workshop_handout_v1.txt',
          source_type: 'txt',
          text: 'Submit results.csv after Lab 2.',
          location_label: 'Section 1 · Paragraph 1',
        },
      ],
    };

    let chatCalls = 0;
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
          document_count: 1,
        });
      }
      if (url.includes('/api/documents?')) return jsonResponse([docMeta]);
      if (url.endsWith('/api/conversations')) return jsonResponse([]);
      if (url.endsWith('/api/chat')) {
        chatCalls += 1;
        return new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                ok: true,
                status: 200,
                json: () =>
                  Promise.resolve({
                    answer: 'Submit results.csv [1].',
                    grounded: true,
                    citations: [],
                    retrieved_passage_ids: ['P1'],
                    rejected_citation_ids: [],
                    doc_id: 'd1',
                    filename: 'workshop_handout_v1.txt',
                    model: 'openai/gpt-oss-20b',
                    evidence_status: 'supported',
                  }),
              }),
            80
          )
        );
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    const input = await screen.findByTestId('question-input');
    fireEvent.change(input, { target: { value: 'Which file?' } });
    fireEvent.submit(input.closest('form'));
    // Attempt immediate second submit while request is in flight
    fireEvent.submit(input.closest('form'));

    await waitFor(() => {
      expect(screen.getByText(/Submit results.csv/i)).toBeInTheDocument();
    });
    expect(chatCalls).toBe(1);
  });

  it('supports v5.0 FloatingNav dropdown menus, Landing Bento preview, Overview 2x2 stats, and StudioSubNav switching', async () => {
    const docMeta = {
      doc_id: 'd_v5',
      filename: 'ml_workshop.pdf',
      source_type: 'pdf',
      status: 'ready',
      passage_count: 8,
      page_count: 3,
      size_bytes: 2048,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-05T09:00:00Z',
      passages: [],
    };
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
        });
      }
      if (url.includes('/api/documents?')) return jsonResponse([docMeta]);
      if (url.endsWith('/api/conversations')) return jsonResponse([]);
      if (url.endsWith('/api/analytics')) {
        return jsonResponse({
          documents_count: 1,
          passages_count: 8,
          conversations_count: 0,
          recovery_sessions_count: 0,
          recovery_completion_pct: 0,
          quiz_attempts_count: 0,
          average_quiz_score_pct: null,
          flashcards_total: 4,
          flashcards_reviewed: 2,
          topic_performance: [],
          recent_topics: [],
          weak_topics: [],
          recommendations: [],
          recent_recovery: [],
        });
      }
      if (url.endsWith('/api/flashcards')) return jsonResponse([]);
      if (url.endsWith('/api/eval/dataset')) return jsonResponse({ cases: [{ id: 'c1', category: 'factual', question: 'Q1?', expect_answerable: true }] });
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // Open Learning Studio menu from FloatingNav -> Escape closes -> reopen and navigate Flashcards
    const studioTrigger = screen.getByRole('button', { name: /Learning Studio/i });
    fireEvent.click(studioTrigger);
    expect(screen.getByRole('menu', { name: /Learning Studio modules/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: /Learning Studio modules/i })).not.toBeInTheDocument();

    fireEvent.click(studioTrigger);
    fireEvent.click(screen.getByRole('menuitem', { name: /Flashcards/i }));
    await waitFor(() => {
      expect(screen.getByText(/Flashcards & Spaced Repetition/i)).toBeInTheDocument();
    });

    // StudioSubNav switches to Study Notes directly
    fireEvent.click(screen.getByRole('button', { name: /Study Notes/i }));
    await waitFor(() => {
      expect(screen.getByText(/AI Tutor & Smart Study Notes/i)).toBeInTheDocument();
    });

    // Insights dropdown opens RAG Evaluation Lab
    fireEvent.click(screen.getByRole('button', { name: /Insights/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /RAG Evaluation Lab/i }));
    await waitFor(
      () => {
        expect(screen.getByRole('heading', { name: /RAG Evaluation Lab/i })).toBeInTheDocument();
        expect(screen.getByText(/Benchmark Dataset/i)).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Overview dashboard shows real metrics ('—' when no quiz attempts, 2/4 flashcards)
    fireEvent.click(screen.getByRole('button', { name: /^Overview$/i }));
    await waitFor(() => {
      expect(screen.getByText('2/4')).toBeInTheDocument();
      expect(screen.getByText('—')).toBeInTheDocument();
      expect(screen.getByText('Flashcard Deck Progress')).toBeInTheDocument();
    });

    // Clicking brand opens Landing page with interactive v1/v2 preview
    fireEvent.click(screen.getByTitle('View PDFGPT landing tour'));
    await waitFor(() => {
      expect(screen.getByText('Learn from the workshops you missed.')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /^v2$/i }));
    expect(screen.getByText(/summary\.pdf after the second exercise/i)).toBeInTheDocument();
  });

  it('v5.1 fixes: accessible topbar button names, Overview Quick Ask race lock, Studio model propagation, and SSE EOF/CRLF flush', async () => {
    const docMeta = {
      doc_id: 'd_v51',
      filename: 'handout_v51.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      size_bytes: 120,
      version: 1,
      is_active: true,
      uploaded_at: '2026-12-05T12:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'd_v51',
          filename: 'handout_v51.txt',
          source_type: 'txt',
          text: 'Submit results.csv after Lab 2.',
          location_label: 'Section 1 · Paragraph 1',
        },
      ],
    };

    let chatCalls = 0;
    let lastQuizBody = null;
    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: docMeta,
          document_count: 1,
        });
      }
      if (url.includes('/api/documents?')) return jsonResponse([docMeta]);
      if (url.endsWith('/api/conversations')) return jsonResponse([]);
      if (url.endsWith('/api/analytics')) {
        return jsonResponse({
          documents_count: 1,
          passages_count: 1,
          conversations_count: 0,
          recovery_sessions_count: 0,
          recovery_completion_pct: 0,
          quiz_attempts_count: 0,
          average_quiz_score_pct: null,
          flashcards_total: 0,
          flashcards_reviewed: 0,
          topic_performance: [],
          recent_topics: [],
          weak_topics: [],
          recommendations: [],
          recent_recovery: [],
        });
      }
      if (url.endsWith('/api/chat')) {
        chatCalls += 1;
        return new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                ok: true,
                status: 200,
                json: () =>
                  Promise.resolve({
                    answer: 'Submit results.csv [1].',
                    grounded: true,
                    citations: [],
                    retrieved_passage_ids: ['P1'],
                    rejected_citation_ids: [],
                    doc_id: 'd_v51',
                    filename: 'handout_v51.txt',
                    model: 'openai/gpt-oss-120b',
                    evidence_status: 'supported',
                  }),
              }),
            40
          )
        );
      }
      if (url.endsWith('/api/quiz/attempts')) return jsonResponse([]);
      if (url.endsWith('/api/quiz/generate')) {
        lastQuizBody = JSON.parse(options.body);
        return jsonResponse({
          quiz_id: 'q_v51',
          topic: 'Lab 2',
          difficulty: 'intermediate',
          doc_ids: ['d_v51'],
          questions: [
            {
              question_id: 'q_1',
              question_type: 'mcq',
              topic: 'Lab 2',
              difficulty: 'intermediate',
              prompt: 'Question?',
              options: ['A', 'B'],
            },
          ],
        });
      }
      if (url.endsWith('/api/chat/stream')) {
        const encoder = new TextEncoder();
        const crlfNoTrailingBlankLine =
          `event: delta\r\ndata: ${JSON.stringify({ token: '{"answer": "Streamed' })}\r\n\r\n` +
          `event: verified\r\ndata: ${JSON.stringify({ answer: 'Streamed CRLF answer [1]', grounded: true, citations: [] })}`;
        const chunks = [encoder.encode(crlfNoTrailingBlankLine)];
        let idx = 0;
        return Promise.resolve({
          ok: true,
          status: 200,
          body: {
            getReader: () => ({
              read: async () => {
                if (idx < chunks.length) {
                  return { done: false, value: chunks[idx++] };
                }
                return { done: true, value: undefined };
              },
            }),
          },
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // Wait for health hydration -> accessible labels exist cleanly on icon/responsive buttons
    await waitFor(() => {
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('handout_v51.txt');
    });
    expect(screen.getAllByRole('button', { name: /Paste Notes/i })[0]).toHaveAttribute('aria-label', 'Paste Notes');
    expect(screen.getByRole('button', { name: /Replace active handout/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View PDFGPT landing tour/i })).toBeInTheDocument();

    // Update model in Settings and confirm Quiz Lab receives and sends the configured model
    fireEvent.click(screen.getByRole('button', { name: /Workspace Settings/i }));
    const settingsModelInput = await screen.findByLabelText(/Active Groq Model ID/i);
    fireEvent.change(settingsModelInput, { target: { value: 'openai/gpt-oss-120b' } });
    fireEvent.click(screen.getByRole('button', { name: /Apply Model/i }));

    fireEvent.click(screen.getByRole('button', { name: /Learning Studio/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Quiz Lab/i }));
    await waitFor(() => expect(screen.getByText('Smart Quiz Lab')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /Generate Quiz/i }));
    await waitFor(() => expect(lastQuizBody?.model).toBe('openai/gpt-oss-120b'));

    // Navigate to Overview (confirm no embedded Quick Ask clutter) then test starter-chip double-click race lock in AI Chat
    fireEvent.click(screen.getByRole('button', { name: /^Overview$/i }));
    expect(screen.queryByPlaceholderText(/Ask a quick question/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^AI Chat$/i }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Summarize the key topics covered in/i })).toBeInTheDocument()
    );
    const starterContainer = screen.getByRole('button', { name: /Summarize the key topics covered in/i }).closest('.starter-chips-row');
    const pills = Array.from(starterContainer.querySelectorAll('button'));
    expect(pills.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(pills[0]);
    fireEvent.click(pills[1]);
    await waitFor(() => expect(screen.getByText(/Submit results.csv/i)).toBeInTheDocument());
    expect(chatCalls).toBe(1);

    // Direct SSE CRLF + unflushed EOF frame check via api.js
    const { streamChatQuestion } = await import('../api');
    const streamed = await streamChatQuestion({ question: 'Test CRLF EOF', history: [], docId: 'd_v51' });
    expect(streamed.answer).toBe('Streamed CRLF answer [1]');
  });
});
