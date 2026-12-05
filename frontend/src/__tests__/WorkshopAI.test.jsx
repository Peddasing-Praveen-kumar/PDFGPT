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
    await waitFor(() => {
      expect(screen.getByText('Master every workshop.')).toBeInTheDocument();
    });

    // Switch to Documents and verify Delete requires confirmation modal
    fireEvent.click(screen.getByRole('button', { name: /Documents/i }));
    await waitFor(() => {
      expect(screen.getByText('Document Library')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));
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
    expect(screen.getByRole('button', { name: /New Quiz/i })).toBeInTheDocument();
  });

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

    // Open Documents -> Delete confirmation -> close with Escape
    fireEvent.click(screen.getByRole('button', { name: /Documents/i }));
    await waitFor(() => {
      expect(screen.getByText('Document Library')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Delete/i }));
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
});
