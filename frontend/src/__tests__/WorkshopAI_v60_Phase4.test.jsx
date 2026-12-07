import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanel from '../components/ChatPanel';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 4: Groq Whisper Audio Recording & 8-State Voice Orb', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete navigator.mediaDevices;
    delete window.MediaRecorder;
  });

  it('records audio via MediaRecorder opt-in, discloses Whisper policy, stops/transcribes into editable textarea, and supports Cancel discard', async () => {
    const tracksStop = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => ({
          getTracks: () => [{ stop: tracksStop }],
        })),
      },
    });

    const recorders = [];
    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      constructor() {
        this.state = 'inactive';
        this.ondataavailable = null;
        this.onstop = null;
        recorders.push(this);
      }
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['AUDIO_DATA'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    window.MediaRecorder = MockMediaRecorder;

    const fetchMock = vi.fn(async (url) => {
      if (url.endsWith('/api/audio/transcribe')) {
        return jsonResponse({
          text: 'How do I inspect packet drops in Lab 10?',
          model: 'whisper-large-v3-turbo',
          mode: 'transcribe',
          language: 'en',
          latency_ms: 210,
          provider: 'groq_whisper',
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const docMeta = {
      doc_id: 'doc_whisper',
      filename: 'CN_Lab_Manual.pdf',
      passage_count: 1,
      passages: [{ passage_id: 'P1', location_label: 'Page 1', text: 'Inspect interface CRC errors.' }],
    };

    render(
      <ChatPanel
        activeDoc={docMeta}
        documents={[docMeta]}
        messages={[]}
        isUploading={false}
        isAsking={false}
        onAskQuestion={vi.fn()}
        onOpenPasteModal={vi.fn()}
        onUploadFile={vi.fn()}
        onSelectCitation={vi.fn()}
      />
    );

    const recBtn = screen.getByTestId('whisper-record-btn');
    await act(async () => {
      fireEvent.click(recBtn);
    });

    expect(screen.getByTestId('whisper-status-banner')).toHaveTextContent(/Audio sent to Groq Whisper only when stopped/i);
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'recording');

    // Test Stop & Transcribe -> fills textarea cleanly without auto-submitting
    await act(async () => {
      fireEvent.click(screen.getByTestId('whisper-stop-btn'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('question-input').value).toBe('How do I inspect packet drops in Lab 10?');
    });
    expect(tracksStop).toHaveBeenCalled();

    // Test Cancel -> discards clip and makes zero network requests
    const callsAfterFirst = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/audio/transcribe')).length;
    await act(async () => {
      fireEvent.click(recBtn);
    });
    await act(async () => {
      fireEvent.click(screen.getByTestId('whisper-cancel-btn'));
    });
    const callsAfterCancel = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/audio/transcribe')).length;
    expect(callsAfterCancel).toBe(callsAfterFirst);
  });

  it('keeps orb state in retrieving/generating (NOT speaking) during text generation', () => {
    const docMeta = { doc_id: 'd1', filename: 'notes.txt', passage_count: 1, passages: [] };
    const { rerender } = render(
      <ChatPanel
        activeDoc={docMeta}
        documents={[docMeta]}
        messages={[]}
        isUploading={false}
        isAsking={true}
        streamingDraft=""
        onAskQuestion={vi.fn()}
        onOpenPasteModal={vi.fn()}
        onUploadFile={vi.fn()}
        onSelectCitation={vi.fn()}
      />
    );
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'retrieving');

    rerender(
      <ChatPanel
        activeDoc={docMeta}
        documents={[docMeta]}
        messages={[]}
        isUploading={false}
        isAsking={true}
        streamingDraft='{"answer":"Draft token'
        onAskQuestion={vi.fn()}
        onOpenPasteModal={vi.fn()}
        onUploadFile={vi.fn()}
        onSelectCitation={vi.fn()}
      />
    );
    expect(screen.getByTestId('voice-orb-status')).toHaveAttribute('data-orb-state', 'generating');
  });
});
