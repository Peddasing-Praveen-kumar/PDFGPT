import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotionPreferencesProvider } from '../components/spatial/MotionPreferences';
import { ORB_STATES, OrbStateProvider, normalizeOrbState } from '../components/spatial/OrbStateController';
import AnimatedCounter from '../components/spatial/AnimatedCounter';
import VisualExplanationRenderer from '../components/visuals/VisualExplanationRenderer';
import LessonPlayer from '../components/studio/LessonPlayer';
import VoiceTutorView from '../components/VoiceTutorView';
import ChatPanel from '../components/ChatPanel';
import TutorNotesView from '../components/TutorNotesView';

function jsonResponse(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('WorkshopNotes AI OMEGA V6.0 Suite', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage?.clear?.();
    delete window.SpeechRecognition;
    delete window.webkitSpeechRecognition;
    delete window.speechSynthesis;
    delete window.SpeechSynthesisUtterance;
  });

  it('normalizes all 10 Orb states and renders AnimatedCounter synchronously on frame 0', () => {
    expect(ORB_STATES).toHaveLength(10);
    expect(normalizeOrbState('idle')).toBe('IDLE');
    expect(normalizeOrbState('listening')).toBe('LISTENING');
    expect(normalizeOrbState('transcribing')).toBe('TRANSCRIBING');
    expect(normalizeOrbState('understanding')).toBe('UNDERSTANDING');
    expect(normalizeOrbState('retrieving')).toBe('RETRIEVING');
    expect(normalizeOrbState('processing')).toBe('GENERATING');
    expect(normalizeOrbState('speaking')).toBe('SPEAKING');
    expect(normalizeOrbState('paused')).toBe('PAUSED');
    expect(normalizeOrbState('completed')).toBe('COMPLETED');
    expect(normalizeOrbState('error')).toBe('ERROR');

    render(
      <MotionPreferencesProvider>
        <div>
          <AnimatedCounter value={3} padZero />
          <AnimatedCounter value={54} suffix="%" />
        </div>
      </MotionPreferencesProvider>
    );
    expect(screen.getByText('03')).toBeInTheDocument();
    expect(screen.getByText('54%')).toBeInTheDocument();
  });

  it('allows interactive OS Deadlock release, TCP Handshake stepping, and DB Normalization progression', () => {
    const { rerender } = render(
      <VisualExplanationRenderer
        visualSpec={{
          visual_type: 'os_deadlock',
          title: 'Deadlock Lab',
          summary: 'Break circular wait interactively',
          diagram_spec: { preset: 'os_deadlock' },
        }}
      />
    );
    expect(screen.getByText('Deadlock Cycle Detected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Release R1' }));
    expect(screen.getByText('Resolved (R1 Released)')).toBeInTheDocument();
    expect(screen.getByTestId('deadlock-status-text')).toHaveTextContent('Circular wait broken');
    fireEvent.click(screen.getByRole('button', { name: /Reset Deadlock/i }));
    expect(screen.getByText('Deadlock Cycle Detected')).toBeInTheDocument();

    rerender(
      <VisualExplanationRenderer
        visualSpec={{
          visual_type: 'tcp_handshake',
          title: 'TCP Handshake',
          summary: 'Three-way connection establishment',
          diagram_spec: { preset: 'tcp_handshake' },
        }}
      />
    );
    expect(screen.getByText(/Step 1\/3:/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next Packet' }));
    expect(screen.getByText(/Step 2\/3:/)).toBeInTheDocument();

    rerender(
      <VisualExplanationRenderer
        visualSpec={{
          visual_type: 'db_normalization',
          title: 'Normalization Steps',
          diagram_spec: { preset: 'db_normalization' },
        }}
      />
    );
    expect(screen.getByText('UNF — Repeating Groups')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '3NF' }));
    expect(screen.getByText('3NF — No Transitive Dependency')).toBeInTheDocument();
  });

  it('builds a synchronized Visual Lesson and steps through Play, Next, Prev, and Comprehension check', async () => {
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/lessons/generate')) {
        return jsonResponse({
          lesson_id: 'lsn_test1',
          title: 'OS Deadlock Interactive Walkthrough',
          topic: 'Deadlock',
          language: 'en',
          introduction: 'Learn mutual hold and circular wait.',
          visual_type: 'os_deadlock',
          diagram_spec: { preset: 'os_deadlock' },
          steps: [
            {
              step_id: 'step_1',
              title: 'Resource Ownership',
              narration: 'Process P1 holds R1.',
              visual_caption: 'P1 owns R1',
              active_elements: ['P1'],
              highlight_state: { phase: 'hold' },
              duration_hint_sec: 5,
            },
            {
              step_id: 'step_2',
              title: 'Deadlock Cycle',
              narration: 'Both wait in a closed cycle.',
              visual_caption: 'Circular wait cycle',
              active_elements: ['P1', 'P2'],
              highlight_state: { phase: 'deadlock' },
              duration_hint_sec: 6,
            },
          ],
          interactive_questions: [{ question: 'How do we break deadlock?', answer: 'Release R1 or R2.' }],
          practice_exercise: 'Click Release R1.',
          citations: [],
          grounded: true,
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionPreferencesProvider>
        <LessonPlayer activeDoc={{ doc_id: 'doc_1', filename: 'os.pdf' }} documents={[{ doc_id: 'doc_1', filename: 'os.pdf' }]} />
      </MotionPreferencesProvider>
    );

    fireEvent.change(screen.getByLabelText('Visual lesson topic'), { target: { value: 'OS Deadlock' } });
    fireEvent.click(screen.getByTestId('generate-lesson-btn'));

    await waitFor(() =>
      expect(screen.getAllByText('OS Deadlock Interactive Walkthrough').length).toBeGreaterThanOrEqual(1)
    );
    expect(screen.getByTestId('lesson-active-caption')).toHaveTextContent('Process P1 holds R1.');

    fireEvent.click(screen.getByTestId('lesson-next-btn'));
    expect(screen.getByTestId('lesson-active-caption')).toHaveTextContent('Both wait in a closed cycle.');

    fireEvent.click(screen.getByTestId('lesson-prev-btn'));
    expect(screen.getByTestId('lesson-active-caption')).toHaveTextContent('Process P1 holds R1.');

    fireEvent.click(screen.getByRole('button', { name: 'Reveal Answer' }));
    expect(screen.getByText('Release R1 or R2.')).toBeInTheDocument();
  });

  it('enforces half-duplex interrupt-to-speak in VoiceTutorView and logs session event on End Session', async () => {
    const cancelSpy = vi.fn();
    const speakSpy = vi.fn();
    window.speechSynthesis = {
      cancel: cancelSpy,
      speak: speakSpy,
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => [{ voiceURI: 'v1', name: 'English Voice', lang: 'en-US' }],
      speaking: false,
    };
    window.SpeechSynthesisUtterance = function Utterance(text) {
      this.text = text;
    };

    const startSpy = vi.fn();
    window.SpeechRecognition = function MockRec() {
      this.start = startSpy;
      this.stop = vi.fn();
    };

    let recordedEvent = null;
    const fetchMock = vi.fn((url, opts) => {
      if (url.endsWith('/api/chat')) {
        return jsonResponse({
          answer: 'Circular wait means P1 waits for P2 in a cycle.',
          grounded: true,
          citations: [],
          visual_spec: {
            visual_type: 'os_deadlock',
            title: 'Deadlock Visual',
            summary: 'Circular wait',
            diagram_spec: { preset: 'os_deadlock' },
          },
        });
      }
      if (url.endsWith('/api/tutor/session-event')) {
        recordedEvent = JSON.parse(opts.body);
        return jsonResponse({ recorded: true, event_id: 'ev_1' });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionPreferencesProvider>
        <OrbStateProvider>
          <VoiceTutorView activeDoc={{ doc_id: 'doc_os', filename: 'os.pdf' }} documents={[{ doc_id: 'doc_os', filename: 'os.pdf' }]} />
        </OrbStateProvider>
      </MotionPreferencesProvider>
    );

    fireEvent.click(screen.getByTestId('voice-settings-toggle'));
    expect(screen.getByTestId('voice-settings-drawer')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('voice-tutor-mic-btn'));
    expect(cancelSpy).toHaveBeenCalled();
    expect(startSpy).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Voice tutor question input'), { target: { value: 'Explain circular wait' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }));

    await waitFor(() => expect(screen.getByText(/Circular wait means P1 waits/)).toBeInTheDocument());
    expect(speakSpy).toHaveBeenCalled();
    expect(screen.getByTestId('visual-os-deadlock')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('end-voice-session-btn'));
    await waitFor(() => expect(recordedEvent).not.toBeNull());
    expect(recordedEvent.turns_count).toBe(1);
    expect(screen.getByText(/Session saved and all audio channels closed/)).toBeInTheDocument();
  });

  it('supports ChatPanel 10-mode selector, inline Visualize action, and TutorNotesView Exam Coach / Audio Briefing / Whiteboard', async () => {
    const fetchMock = vi.fn((url, opts) => {
      if (url.includes('/suggestions')) return jsonResponse({ suggestions: [] });
      if (url.endsWith('/api/visual/generate')) {
        return jsonResponse({
          visual_type: 'flowchart',
          title: 'Generated Concept Flow',
          summary: 'Step flow from assistant answer',
          diagram_spec: {
            nodes: [
              { id: 'n0', label: 'Start', kind: 'root' },
              { id: 'n1', label: 'Process', kind: 'step' },
            ],
            edges: [{ source: 'n0', target: 'n1', label: 'then' }],
          },
          grounded_from_notes: true,
        });
      }
      if (url.endsWith('/api/exam-coach')) {
        return jsonResponse({
          coach_mode: JSON.parse(opts.body).coach_mode,
          topic: 'OS',
          items: [{ question: 'Explain mutual exclusion.', marks: '5 Marks', model_answer: 'Only one process holds a resource at once.', key_terms: ['Mutex'], citations: [] }],
          citations: [],
        });
      }
      if (url.endsWith('/api/podcast/generate')) {
        return jsonResponse({
          podcast_id: 'pod_1',
          title: 'OS Briefing',
          topic: 'OS',
          language: 'en',
          chapters: [{ chapter_id: 'c1', title: 'Chapter 1', speaker: 'Workshop Narrator', narration: 'Welcome to the recap.' }],
          full_transcript: 'Welcome to the recap.',
          citations: [],
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const onChangeMode = vi.fn();
    const { unmount } = render(
      <MotionPreferencesProvider>
        <ChatPanel
          activeDoc={{ doc_id: 'd1', filename: 'os.pdf', passage_count: 4, passages: [{ passage_id: 'P1', text: 'OS deadlock notes' }] }}
          documents={[]}
          messages={[{ id: 'm1', kind: 'assistant', docId: 'd1', filename: 'os.pdf', content: 'A deadlock blocks execution.', grounded: true, citations: [] }]}
          answerMode="default"
          onChangeAnswerMode={onChangeMode}
          onAskQuestion={vi.fn()}
          onUploadFile={vi.fn()}
          onOpenPasteModal={vi.fn()}
          selectedCitation={null}
          onSelectCitation={vi.fn()}
        />
      </MotionPreferencesProvider>
    );

    fireEvent.change(screen.getByTestId('chat-answer-mode-select'), { target: { value: 'five_mark' } });
    expect(onChangeMode).toHaveBeenCalledWith('five_mark');

    fireEvent.click(screen.getByTestId('visualize-answer-btn'));
    await waitFor(() => expect(screen.getByTestId('visual-explanation-card')).toBeInTheDocument());
    expect(screen.getByText('Generated Concept Flow')).toBeInTheDocument();
    unmount();

    render(
      <TutorNotesView activeDoc={{ doc_id: 'd1', filename: 'os.pdf' }} documents={[{ doc_id: 'd1', filename: 'os.pdf' }]} />
    );

    fireEvent.click(screen.getByTestId('tab-exam-coach'));
    fireEvent.click(screen.getByRole('button', { name: /Run Exam Coach/i }));
    await waitFor(() => expect(screen.getByText(/Explain mutual exclusion\./)).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('tab-podcast-briefing'));
    expect(screen.getByText(/Narrated using single browser speech voice/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Generate Audio Briefing/i }));
    await waitFor(() => expect(screen.getByText('OS Briefing')).toBeInTheDocument());

    fireEvent.click(screen.getByTestId('tab-whiteboard'));
    expect(screen.getByRole('button', { name: /Clear Canvas/i })).toBeInTheDocument();
  });
});
