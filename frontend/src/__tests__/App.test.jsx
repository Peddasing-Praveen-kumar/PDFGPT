import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';

function jsonResponse(body, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

describe('Chat with Your Workshop Notes UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads v1, answers results.csv with clickable citation, handles failed replace, replaces with v2, and handles follow-up + Groq errors', async () => {
    const v1Meta = {
      doc_id: 'doc_v1',
      filename: 'workshop_handout_v1.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 2,
      paragraph_count: 2,
      uploaded_at: '2026-12-05T07:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_v1',
          filename: 'workshop_handout_v1.txt',
          source_type: 'txt',
          text: 'Section 1: Intro\nWelcome to the workshop.',
          section_number: 1,
          paragraph_number: 1,
          location_label: 'Section 1 · Paragraph 1',
        },
        {
          passage_id: 'P2',
          doc_id: 'doc_v1',
          filename: 'workshop_handout_v1.txt',
          source_type: 'txt',
          text: 'Section 2: Lab 2\nSubmit results.csv after Lab 2.',
          section_number: 2,
          paragraph_number: 2,
          location_label: 'Section 2 · Paragraph 2',
        },
      ],
    };

    const v2Meta = {
      doc_id: 'doc_v2',
      filename: 'workshop_handout_v2.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 2,
      paragraph_count: 2,
      uploaded_at: '2026-12-05T07:05:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_v2',
          filename: 'workshop_handout_v2.txt',
          source_type: 'txt',
          text: 'Section 1: Intro\nWelcome to the workshop.',
          section_number: 1,
          paragraph_number: 1,
          location_label: 'Section 1 · Paragraph 1',
        },
        {
          passage_id: 'P2',
          doc_id: 'doc_v2',
          filename: 'workshop_handout_v2.txt',
          source_type: 'txt',
          text: 'Section 2: Lab 2\nSubmit summary.pdf after Lab 2.',
          section_number: 2,
          paragraph_number: 2,
          location_label: 'Section 2 · Paragraph 2',
        },
      ],
    };

    let uploadCall = 0;
    let chatCall = 0;
    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/health')) {
        return jsonResponse({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: null,
        });
      }

      if (url.endsWith('/api/upload')) {
        uploadCall += 1;
        if (uploadCall === 1) {
          return jsonResponse(v1Meta, 200);
        }
        if (uploadCall === 2) {
          return jsonResponse(
            {
              error_type: 'no_readable_text',
              message:
                'This PDF contains no readable text. You can upload a text-based PDF or paste the notes.',
            },
            422
          );
        }
        return jsonResponse(v2Meta, 200);
      }

      if (url.endsWith('/api/chat')) {
        chatCall += 1;
        const body = JSON.parse(options.body);
        if (chatCall === 1) {
          expect(body.doc_id).toBe('doc_v1');
          return jsonResponse({
            answer: 'Hand in results.csv after Lab 2. [1]',
            grounded: true,
            citations: [
              {
                citation_number: 1,
                passage_id: 'P2',
                filename: 'workshop_handout_v1.txt',
                source_type: 'txt',
                section_number: 2,
                paragraph_number: 2,
                location_label: 'Section 2 · Paragraph 2',
                supporting_text: 'Section 2: Lab 2\nSubmit results.csv after Lab 2.',
                score: 0.92,
              },
            ],
            retrieved_passage_ids: ['P2', 'P1'],
            rejected_citation_ids: [],
            doc_id: 'doc_v1',
            filename: 'workshop_handout_v1.txt',
            model: 'openai/gpt-oss-20b',
          });
        }
        if (chatCall === 2) {
          // Verify v1 chat history was NOT sent after replacement to v2
          expect(body.doc_id).toBe('doc_v2');
          expect(body.history).toEqual([]);
          return jsonResponse({
            answer: 'Hand in summary.pdf after Lab 2. [1]',
            grounded: true,
            citations: [
              {
                citation_number: 1,
                passage_id: 'P2',
                filename: 'workshop_handout_v2.txt',
                source_type: 'txt',
                section_number: 2,
                paragraph_number: 2,
                location_label: 'Section 2 · Paragraph 2',
                supporting_text: 'Section 2: Lab 2\nSubmit summary.pdf after Lab 2.',
                score: 0.94,
              },
            ],
            retrieved_passage_ids: ['P2', 'P1'],
            rejected_citation_ids: [],
            doc_id: 'doc_v2',
            filename: 'workshop_handout_v2.txt',
            model: 'openai/gpt-oss-20b',
          });
        }
        if (chatCall === 3) {
          // Follow-up retains v2 history
          expect(body.history).toHaveLength(2);
          return jsonResponse({
            answer: "The uploaded notes don't specify a deadline for submitting summary.pdf.",
            grounded: false,
            citations: [],
            retrieved_passage_ids: ['P2'],
            rejected_citation_ids: [],
            doc_id: 'doc_v2',
            filename: 'workshop_handout_v2.txt',
            model: 'openai/gpt-oss-20b',
          });
        }
        return jsonResponse(
          {
            error_type: 'groq_unavailable',
            message: 'Could not connect to the Groq API. Check your network connection.',
          },
          503
        );
      }

      throw new Error(`Unexpected fetch: ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // Upload Version 1
    const fileInput = screen.getByTestId('header-file-input');
    const v1File = new File(['Submit results.csv after Lab 2.'], 'workshop_handout_v1.txt', {
      type: 'text/plain',
    });
    fireEvent.change(fileInput, { target: { files: [v1File] } });

    await waitFor(() => {
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('workshop_handout_v1.txt');
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('Ready for questions');
    });

    // Ask question 1
    fireEvent.change(screen.getByTestId('question-input'), {
      target: { value: 'Which file do I hand in after the second exercise?' },
    });
    fireEvent.click(screen.getByTestId('ask-button'));

    await waitFor(() => {
      expect(screen.getByText(/Hand in results.csv after Lab 2./i)).toBeInTheDocument();
    });

    // Click citation chip -> shows exact source text in source panel
    fireEvent.click(screen.getByTestId('citation-chip'));
    await waitFor(() => {
      expect(screen.getAllByTestId('source-supporting-text')[0]).toHaveTextContent(
        'Submit results.csv after Lab 2.'
      );
    });

    // Attempt invalid replacement (scanned PDF) -> keeps v1 active
    const badPdf = new File(['%PDF'], 'scanned.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [badPdf] } });

    await waitFor(() => {
      expect(screen.getByTestId('upload-error-banner')).toHaveTextContent('no readable text');
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('workshop_handout_v1.txt');
    });

    // Replace with Version 2
    const v2File = new File(['Submit summary.pdf after Lab 2.'], 'workshop_handout_v2.txt', {
      type: 'text/plain',
    });
    fireEvent.change(fileInput, { target: { files: [v2File] } });

    await waitFor(() => {
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('workshop_handout_v2.txt');
    });

    // Ask identical question -> answers summary.pdf
    fireEvent.change(screen.getByTestId('question-input'), {
      target: { value: 'Which file do I hand in after the second exercise?' },
    });
    fireEvent.click(screen.getByTestId('ask-button'));

    await waitFor(() => {
      expect(screen.getByText(/Hand in summary.pdf after Lab 2./i)).toBeInTheDocument();
    });

    // Ask follow-up "When is it due?"
    fireEvent.change(screen.getByTestId('question-input'), {
      target: { value: 'When is it due?' },
    });
    fireEvent.click(screen.getByTestId('ask-button'));

    await waitFor(() => {
      expect(screen.getByTestId('not-found-tag')).toHaveTextContent('Not specified in the uploaded notes');
    });

    // Simulate Groq API connection error -> distinct error card, NOT "not found"
    fireEvent.change(screen.getByTestId('question-input'), {
      target: { value: 'Where is office hours?' },
    });
    fireEvent.click(screen.getByTestId('ask-button'));

    await waitFor(() => {
      expect(screen.getByTestId('groq-error-card')).toHaveTextContent('groq_unavailable');
    });

    // Verify both desktop and mobile source cards render when a citation is clicked
    expect(screen.getByTestId('desktop-source-card')).toBeInTheDocument();
    expect(screen.getByTestId('mobile-source-card')).toBeInTheDocument();
  });

  it('supports pasting notes, configuring Groq model ID, and retrying failed Groq requests', async () => {
    let chatCalls = 0;
    const pastedMeta = {
      doc_id: 'doc_pasted',
      filename: 'Pasted Handout.txt',
      source_type: 'pasted',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      uploaded_at: '2026-12-05T07:10:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_pasted',
          filename: 'Pasted Handout.txt',
          source_type: 'pasted',
          text: 'Section 1: Help\nInstructors sit in Room 312.',
          section_number: 1,
          paragraph_number: 1,
          location_label: 'Section 1 · Paragraph 1',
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
          active_document: null,
        });
      }
      if (url.endsWith('/api/upload-text')) {
        return jsonResponse(pastedMeta, 200);
      }
      if (url.endsWith('/api/chat')) {
        chatCalls += 1;
        const body = JSON.parse(options.body);
        expect(body.model).toBe('openai/gpt-oss-120b');
        if (chatCalls === 1) {
          return jsonResponse(
            {
              error_type: 'groq_timeout',
              message: 'The Groq API timed out while generating an answer.',
            },
            504
          );
        }
        return jsonResponse({
          answer: 'Instructors are in Room 312. [1]',
          grounded: true,
          citations: [
            {
              citation_number: 1,
              passage_id: 'P1',
              filename: 'Pasted Handout.txt',
              source_type: 'pasted',
              section_number: 1,
              paragraph_number: 1,
              location_label: 'Section 1 · Paragraph 1',
              supporting_text: 'Section 1: Help\nInstructors sit in Room 312.',
              score: 0.91,
            },
          ],
          retrieved_passage_ids: ['P1'],
          rejected_citation_ids: [],
          doc_id: 'doc_pasted',
          filename: 'Pasted Handout.txt',
          model: 'openai/gpt-oss-120b',
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    vi.stubGlobal('fetch', fetchMock);
    render(<App />);

    // Open Paste Notes modal and submit notes
    fireEvent.click(screen.getAllByRole('button', { name: /Paste Notes/i })[0]);
    fireEvent.change(screen.getByLabelText(/Handout Label/i), {
      target: { value: 'Pasted Handout.txt' },
    });
    fireEvent.change(screen.getByLabelText(/Notes Text/i), {
      target: { value: 'Section 1: Help\nInstructors sit in Room 312.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Use These Notes/i }));

    await waitFor(() => {
      expect(screen.getByTestId('document-status-pill')).toHaveTextContent('Pasted Handout.txt');
    });

    // Change Groq model ID via Settings view, then return to AI Chat
    fireEvent.click(screen.getByRole('button', { name: /Workspace Settings/i }));
    const modelInput = await screen.findByLabelText(/Active Groq Model ID/i);
    fireEvent.change(modelInput, {
      target: { value: 'openai/gpt-oss-120b' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Apply Model/i }));
    fireEvent.click(screen.getByRole('button', { name: /AI Chat/i }));

    // Ask question -> first attempt fails with timeout -> Retry succeeds
    fireEvent.change(screen.getByTestId('question-input'), {
      target: { value: 'Where are the instructors?' },
    });
    fireEvent.click(screen.getByTestId('ask-button'));

    await waitFor(() => {
      expect(screen.getByTestId('groq-error-card')).toHaveTextContent('groq_timeout');
    });

    fireEvent.click(screen.getByRole('button', { name: /Retry Question/i }));

    await waitFor(() => {
      expect(screen.getByText(/Instructors are in Room 312./i)).toBeInTheDocument();
    });
    expect(screen.getAllByText('Where are the instructors?')).toHaveLength(1);
  });
});
