import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import MarkdownRenderer from '../components/MarkdownRenderer';
import SourcePanel from '../components/SourcePanel';
import {
  prepareSpeechText,
  splitSpeechChunks,
} from '../utils/speechController';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v5.2 Regressions: Composer, Scroll, Evidence, Markdown, Voice & AI Orb', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });

  it('guards IME Enter, Shift+Enter newline, and preserves typed question on API failure', async () => {
    const docMeta = {
      doc_id: 'doc_ime',
      filename: 'week8_notes.pdf',
      source_type: 'pdf',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      uploaded_at: '2026-12-05T10:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_ime',
          filename: 'week8_notes.pdf',
          source_type: 'pdf',
          location_label: 'Page 1',
          text: "Step 3: Drop Missing values\ndf = df.dropna(subset=['horsepower'])",
        },
      ],
    };

    let chatCalls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            default_groq_model: 'openai/gpt-oss-20b',
            active_document: docMeta,
          });
        }
        if (url.includes('/api/documents')) return jsonResponse([docMeta]);
        if (url.includes('/api/conversations')) return jsonResponse([]);
        if (url.endsWith('/api/chat')) {
          chatCalls += 1;
          return jsonResponse(
            {
              error: true,
              error_type: 'groq_unavailable',
              message: 'Temporary API failure.',
            },
            503
          );
        }
        throw new Error(`Unexpected fetch: ${url}`);
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('question-input')).toBeEnabled();
    });

    const input = screen.getByTestId('question-input');
    fireEvent.change(input, { target: { value: 'How is missing horsepower handled?' } });

    // 1. IME composition Enter MUST NOT submit
    fireEvent.compositionStart(input);
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true, keyCode: 229 });
    expect(chatCalls).toBe(0);
    fireEvent.compositionEnd(input);

    // 2. Shift+Enter MUST NOT submit
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: true });
    expect(chatCalls).toBe(0);

    // 3. Regular Enter submits -> fails -> typed draft MUST be restored inside textarea!
    fireEvent.keyDown(input, { key: 'Enter', shiftKey: false });
    await waitFor(() => {
      expect(screen.getByTestId('groq-error-card')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByTestId('question-input').value).toBe('How is missing horsepower handled?');
    });
  });

  it('SourcePanel switches Answer Sources vs All Passages and expands truncated passages', () => {
    const longPassageText = `${'Step 3 details '.repeat(22)}END_MARKER`;
    const activeDoc = {
      doc_id: 'doc_src',
      filename: 'WEEk-8(Linear-D4).pdf',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_src',
          location_label: 'Page 1',
          text: 'Step 1: Import libraries',
        },
        {
          passage_id: 'P2',
          doc_id: 'doc_src',
          location_label: 'Page 2',
          text: longPassageText,
        },
      ],
    };
    const citedList = [
      {
        citation_number: 1,
        passage_id: 'P2',
        doc_id: 'doc_src',
        filename: 'WEEk-8(Linear-D4).pdf',
        location_label: 'Page 2',
        quote: longPassageText,
      },
    ];

    render(
      <SourcePanel
        activeDoc={activeDoc}
        selectedCitation={{ messageId: 'm1', docId: 'doc_src', citation: citedList[0] }}
        answerCitations={citedList}
        latestAssistantMessageId="m1"
        onSelectCitation={() => {}}
      />
    );

    // Defaults to Answer Sources tab when answerCitations exist
    expect(screen.getByTestId('source-tab-cited')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('answer-sources-list')).toBeInTheDocument();

    // Switch to All Passages tab & test truncated Expand toggle
    fireEvent.click(screen.getByTestId('source-tab-all'));
    expect(screen.getByText(/Indexed Passages \(2\/2\)/)).toBeInTheDocument();
    expect(screen.queryByText(/END_MARKER/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('toggle-passage-expand'));
    expect(screen.getByText(/END_MARKER/)).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('toggle-passage-expand'));
    expect(screen.queryByText(/END_MARKER/)).not.toBeInTheDocument();
  });

  it('MarkdownRenderer renders safe links, unclosed code fences, ordered list continuity, tables, and Telugu/Hindi Unicode without XSS', () => {
    const sample = [
      '### సారాంశం · सारांश',
      '',
      '1. Objective',
      '- Sub-bullet detail',
      '2. Next Phase',
      '',
      'See [docs](https://scikit-learn.org) and ignore [bad](javascript:alert(1)).',
      '',
      '| Step | Action |',
      '| --- | --- |',
      '| 3 | Drop NaN rows |',
      '',
      '```python',
      'def clean(df):',
      '    return df.dropna()',
    ].join('\n');

    const { container } = render(<MarkdownRenderer text={sample} citations={[]} />);
    const ols = container.querySelectorAll('ol');
    expect(ols.length).toBe(2);
    expect(ols[1].getAttribute('start')).toBe('2');
    const link = screen.getByRole('link', { name: 'docs' });
    expect(link).toHaveAttribute('href', 'https://scikit-learn.org');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'bad' })).not.toBeInTheDocument();
    expect(screen.getByText(/సారాంశం/)).toBeInTheDocument();
    expect(screen.getByText(/Drop NaN rows/)).toBeInTheDocument();
    expect(screen.getByText(/return df\.dropna\(\)/)).toBeInTheDocument();
  });

  it('Speech helpers strip citations/markdown cleanly, support readCode toggle, and split long text', () => {
    const md =
      '### Missing Values [1]\nDrop rows using `dropna`.\n\n```python\ndf = df.dropna()\n```\nCheck **shape** [2].';
    const noCode = prepareSpeechText(md, { readCode: false });
    expect(noCode).not.toContain('[1]');
    expect(noCode).not.toContain('```');
    expect(noCode).toContain('See the code snippet on screen');
    expect(noCode).toContain('Check shape');

    const withCode = prepareSpeechText(md, { readCode: true });
    expect(withCode).toContain('df = df.dropna()');

    const longText = Array.from({ length: 12 }, (_, i) => `Sentence number ${i + 1} explains linear regression cleanly.`).join(' ');
    const chunks = splitSpeechChunks(longText, 120);
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks.every((c) => c.length <= 120)).toBe(true);
  });

  it('handles SpeechRecognition lifecycle, interim transcript, no-duplicate final text, errors & TTS controls + AIOrb states', async () => {
    const docMeta = {
      doc_id: 'doc_voice',
      filename: 'voice_notes.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      uploaded_at: '2026-12-05T10:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_voice',
          filename: 'voice_notes.txt',
          source_type: 'txt',
          location_label: 'Paragraph 1',
          text: 'Use df.dropna(subset=["horsepower"]) before training.',
        },
      ],
    };

    // Mock SpeechSynthesis
    const spokenUtterances = [];
    let voicesListeners = [];
    const mockSynth = {
      getVoices: vi.fn(() => [{ lang: 'en-US', name: 'Mock En' }]),
      addEventListener: vi.fn((evt, cb) => {
        if (evt === 'voiceschanged') voicesListeners.push(cb);
      }),
      removeEventListener: vi.fn((evt, cb) => {
        voicesListeners = voicesListeners.filter((f) => f !== cb);
      }),
      speak: vi.fn((u) => spokenUtterances.push(u)),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
    window.speechSynthesis = mockSynth;
    window.SpeechSynthesisUtterance = function MockUtterance(text) {
      this.text = text;
      this.lang = 'en-US';
      this.rate = 1;
      this.voice = null;
      this.onend = null;
      this.onerror = null;
    };

    // Mock SpeechRecognition
    const instances = [];
    class MockSpeechRecognition {
      constructor() {
        this.lang = 'en-US';
        this.interimResults = false;
        this.continuous = false;
        this.onstart = null;
        this.onresult = null;
        this.onerror = null;
        this.onend = null;
        instances.push(this);
      }
      start() {
        this.onstart?.();
      }
      stop() {
        this.onend?.();
      }
      abort() {
        this.onend?.();
      }
    }
    window.SpeechRecognition = MockSpeechRecognition;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            default_groq_model: 'openai/gpt-oss-20b',
            active_document: docMeta,
          });
        }
        if (url.includes('/api/documents')) return jsonResponse([docMeta]);
        if (url.includes('/api/conversations')) return jsonResponse([]);
        if (url.endsWith('/api/chat')) {
          return jsonResponse({
            answer: 'Use `df.dropna` cleanly [1].',
            grounded: true,
            evidence_status: 'supported',
            doc_id: 'doc_voice',
            filename: 'voice_notes.txt',
            model: 'openai/gpt-oss-20b',
            citations: [
              {
                citation_number: 1,
                passage_id: 'P1',
                doc_id: 'doc_voice',
                filename: 'voice_notes.txt',
                location_label: 'Paragraph 1',
                supporting_text: 'Use df.dropna(subset=["horsepower"]) before training.',
              },
            ],
            suggested_followups: [],
          });
        }
        throw new Error(`Unexpected fetch: ${url}`);
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('mic-button')).toBeEnabled();
    });

    // Auto-send voice must default OFF
    expect(screen.getByTestId('auto-send-voice-toggle')).toHaveAttribute('aria-pressed', 'false');

    // Start mic -> orb becomes listening -> interim shows -> final updates editable input once
    fireEvent.click(screen.getByTestId('mic-button'));
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'listening');
    expect(screen.getByTestId('mic-status-banner')).toBeInTheDocument();

    const rec1 = instances[0];
    act(() => {
      rec1.onresult({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: false, 0: { transcript: 'how drop' } },
        },
      });
    });
    expect(screen.getByTestId('mic-status-banner')).toHaveTextContent('how drop');

    act(() => {
      rec1.onresult({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, 0: { transcript: 'How to drop NaN?' } },
        },
      });
      rec1.onend();
    });

    expect(screen.getByTestId('question-input').value).toBe('How to drop NaN?');

    // Test permission denied error handling
    fireEvent.click(screen.getByTestId('mic-button'));
    const rec2 = instances[1];
    act(() => {
      rec2.onerror({ error: 'not-allowed' });
    });
    expect(screen.getByTestId('voice-warning')).toHaveTextContent(/permission denied/i);
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'error');

    // Submit typed/dictated question -> answer arrives -> Listen TTS bar works (Play/Pause/Resume/Stop)
    fireEvent.click(screen.getByTestId('ask-button'));
    await waitFor(() => {
      expect(screen.getByTestId('listen-btn')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTestId('listen-btn'));
    expect(mockSynth.speak).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'speaking');
    expect(screen.getByTestId('tts-player-bar')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('tts-pause-resume'));
    expect(mockSynth.pause).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('tts-pause-resume'));
    expect(mockSynth.resume).toHaveBeenCalledTimes(1);

    // Starting mic while TTS is speaking MUST cancel speechSynthesis before recording
    fireEvent.click(screen.getByTestId('mic-button'));
    expect(mockSynth.cancel).toHaveBeenCalled();

    // Switching language to Telugu inside Chat Options with only en-US voice emits clear missing-language warning on Listen
    fireEvent.click(screen.getByTestId('chat-options-trigger'));
    fireEvent.change(screen.getByLabelText('Answer language'), { target: { value: 'te' } });
    fireEvent.click(screen.getByTestId('listen-btn'));
    expect(screen.getByTestId('voice-warning')).toHaveTextContent(/No Telugu system voice/i);
  });

  it('keeps Smart Scroll Jump-to-latest button hidden at bottom and visible when scrolled upward', async () => {
    const docMeta = {
      doc_id: 'doc_scroll',
      filename: 'scroll_notes.txt',
      source_type: 'txt',
      status: 'ready',
      passage_count: 1,
      paragraph_count: 1,
      uploaded_at: '2026-12-05T10:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_scroll',
          filename: 'scroll_notes.txt',
          source_type: 'txt',
          location_label: 'Paragraph 1',
          text: 'Regression notes passage.',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            groq_key_configured: true,
            default_groq_model: 'openai/gpt-oss-20b',
            active_document: docMeta,
          });
        }
        if (url.includes('/api/documents')) return jsonResponse([docMeta]);
        if (url.includes('/api/conversations')) return jsonResponse([]);
        throw new Error(`Unexpected fetch: ${url}`);
      })
    );

    const { container } = render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('question-input')).toBeEnabled();
    });

    const scrollEl = container.querySelector('.messages-scroll');
    expect(scrollEl).toBeTruthy();
    Object.defineProperty(scrollEl, 'scrollHeight', { value: 1200, configurable: true });
    Object.defineProperty(scrollEl, 'clientHeight', { value: 400, configurable: true });
    Object.defineProperty(scrollEl, 'scrollTop', { value: 200, writable: true, configurable: true });

    fireEvent.scroll(scrollEl);
    expect(screen.getByTestId('jump-latest-btn')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('jump-latest-btn'));
    expect(screen.queryByTestId('jump-latest-btn')).not.toBeInTheDocument();
  });
});
