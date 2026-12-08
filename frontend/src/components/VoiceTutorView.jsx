import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Captions,
  Eye,
  MessageSquareText,
  Mic,
  MicOff,
  Pause,
  PhoneOff,
  Play,
  RotateCcw,
  Send,
  Settings2,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Square,
  Volume2,
  Waves,
} from 'lucide-react';
import {
  generateVisualExplanation,
  recordTutorSessionEvent,
  sendChatQuestion,
} from '../api';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import { LiquidGlassSurface } from './retro/LiquidGlass';
import {
  useAudioLevelAnalyser,
  useSpeechRecognition,
  useSpeechSynthesis,
  useVoiceSettings,
  useWhisperRecorder,
} from '../utils/speechController';
import { ORB_STATE_LABELS, useOrbState } from './spatial/OrbStateController';
import AIOrb from './bento/AIOrb';
import LessonPlayer from './studio/LessonPlayer';
import VisualExplanationRenderer from './visuals/VisualExplanationRenderer';

/**
 * WorkshopNotes AI OMEGA Live Voice Tutor Room.
 * Combines 10-state 3D GLSL Orb, half-duplex interrupt-to-speak mic + Groq Whisper recorder,
 * real Web Audio AnalyserNode level metering, synchronized Visual Lesson Studio, and strict lifecycle cleanup.
 */
export default function VoiceTutorView({
  activeDoc,
  documents = [],
  health,
  onNavigate,
  onOrbStateSync = null,
}) {
  const { settings, updateSettings } = useVoiceSettings();
  const { orbState, statusText, retrievedCount, setOrbTelemetry } = useOrbState();

  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      text: activeDoc
        ? `Ready for live voice tutoring on ${activeDoc.filename}. Ask a question by voice or tap a preset for a visual walkthrough.`
        : 'Ready for live voice tutoring. Upload notes in Documents or ask a question below.',
      visual_spec: null,
    },
  ]);
  const [composerText, setComposerText] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [showVisualSplit, setShowVisualSplit] = useState(true);
  const [activeVisualSpec, setActiveVisualSpec] = useState(null);
  const [busy, setBusy] = useState(false);
  const [sessionEndMessage, setSessionEndMessage] = useState('');
  const [micDevices, setMicDevices] = useState([]);
  const [turnsCount, setTurnsCount] = useState(0);
  const [sessionSeconds, setSessionSeconds] = useState(0);

  const sessionStartRef = useRef(Date.now());
  const pushToTalkHeldRef = useRef(false);

  const syncTelemetry = useCallback(
    (patch) => {
      setOrbTelemetry(patch);
      if (patch?.orbState) onOrbStateSync?.(patch.orbState);
    },
    [onOrbStateSync, setOrbTelemetry]
  );

  const analyser = useAudioLevelAnalyser();

  const tts = useSpeechSynthesis({
    language: settings.language,
    onPlaybackComplete: () => {
      syncTelemetry({ orbState: 'COMPLETED', statusText: 'Explanation finished' });
    },
  });

  // Keep TTS engine synced to persisted OMEGA Voice Settings
  useEffect(() => {
    tts.setRate(settings.rate);
    tts.setPitch(settings.pitch);
    tts.setVolume(settings.volume);
    tts.setReadCode(settings.readCode);
    if (settings.selectedVoiceURI) tts.setSelectedVoiceURI(settings.selectedVoiceURI);
  }, [settings.pitch, settings.rate, settings.readCode, settings.selectedVoiceURI, settings.volume, tts]);

  const stopAllAudioIo = useCallback(() => {
    tts.stop();
    analyser.stopAnalyser();
  }, [analyser, tts]);

  const submitVoiceQuery = useCallback(
    async (rawQuestion, { viaVoice = false } = {}) => {
      const q = String(rawQuestion || '').trim();
      if (!q || busy) return;

      tts.stop();
      setSessionEndMessage('');
      setBusy(true);
      const userId = `u_${Date.now()}`;
      setMessages((prev) => [...prev, { id: userId, role: 'user', text: q, viaVoice }]);
      syncTelemetry({ orbState: 'UNDERSTANDING', statusText: 'Understanding question...' });

      const docIds = activeDoc?.doc_id
        ? [activeDoc.doc_id]
        : documents.slice(0, 3).map((d) => d.doc_id);

      try {
        syncTelemetry({ orbState: 'RETRIEVING', statusText: 'Searching verified note passages...' });
        const res = await sendChatQuestion({
          question: q,
          doc_ids: docIds,
          language: settings.language,
          model: health?.default_groq_model || undefined,
          answer_mode: settings.importantOnly ? 'quick' : 'detailed',
          include_visual: true,
        });

        const cleanAnswer = String(res?.answer || '').trim() || 'No grounded answer returned.';
        const citationsCount = Array.isArray(res?.citations) ? res.citations.length : 0;

        setTurnsCount((c) => c + 1);
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: 'assistant',
            text: cleanAnswer,
            citations: res?.citations || [],
            visual_spec: res?.visual_spec || null,
          },
        ]);

        if (res?.visual_spec && res.visual_spec.visual_type !== 'none') {
          setActiveVisualSpec(res.visual_spec);
          setShowVisualSplit(true);
        }

        syncTelemetry({
          orbState: tts.supported ? 'SPEAKING' : 'COMPLETED',
          retrievedCount: citationsCount,
          statusText: tts.supported ? 'Speaking grounded explanation' : 'Response ready',
        });

        if (tts.supported) {
          tts.speakMessage(`tutor_${Date.now()}`, cleanAnswer, {
            rateOverride: settings.rate,
            pitchOverride: settings.pitch,
            volumeOverride: settings.volume,
            readCodeOverride: settings.readCode,
          });
        }
      } catch (err) {
        syncTelemetry({
          orbState: 'ERROR',
          errorDetail: err?.message || 'Tutor query failed',
          statusText: err?.message || 'Could not complete voice query',
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: 'assistant',
            text: err?.message || 'Voice tutor query failed. Please retry or check your backend connection.',
            isError: true,
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [activeDoc?.doc_id, busy, documents, health?.default_groq_model, settings.importantOnly, settings.language, settings.pitch, settings.rate, settings.readCode, settings.volume, syncTelemetry, tts]
  );

  // Web Speech API live recognizer with mandatory TTS interrupt guard before starting capture
  const speechRec = useSpeechRecognition({
    language: settings.language,
    onBeforeStart: () => {
      tts.stop();
      syncTelemetry({ orbState: 'LISTENING', statusText: 'Listening via Web Speech...' });
    },
    onFinalTranscript: (transcript) => {
      const text = String(transcript || '').trim();
      if (!text) return;
      if (settings.autoSubmitVoice) {
        submitVoiceQuery(text, { viaVoice: true });
      } else {
        setComposerText(text);
        syncTelemetry({ orbState: 'IDLE', statusText: 'Transcript ready in box' });
      }
    },
  });

  // High-accuracy Whisper clip recorder with real Web Audio AnalyserNode metering + TTS interrupt guard
  const whisper = useWhisperRecorder({
    language: settings.language,
    deviceId: settings.micDeviceId,
    onBeforeStart: () => {
      tts.stop();
      syncTelemetry({ orbState: 'LISTENING', statusText: 'Recording HD audio for Whisper...' });
    },
    onStreamReady: (stream) => {
      analyser.attachStream(stream);
    },
    onStreamEnd: () => {
      analyser.stopAnalyser();
    },
    onTranscriptReady: (transcript) => {
      syncTelemetry({ orbState: 'TRANSCRIBING', statusText: 'Transcript received' });
      if (settings.autoSubmitVoice) {
        submitVoiceQuery(transcript, { viaVoice: true });
      } else {
        setComposerText(transcript);
        syncTelemetry({ orbState: 'IDLE', statusText: 'Edit transcript and send' });
      }
    },
  });

  // Reflect live recording / transcribing states into 10-state orb
  useEffect(() => {
    if (whisper.recording) {
      syncTelemetry({ orbState: 'LISTENING', audioLevel: analyser.audioLevel, statusText: `Recording (${whisper.elapsedSeconds}s)...` });
    } else if (whisper.transcribing) {
      syncTelemetry({ orbState: 'TRANSCRIBING', statusText: 'Transcribing with Groq Whisper...' });
    } else if (speechRec.listening) {
      syncTelemetry({ orbState: 'LISTENING', statusText: 'Listening for your voice...' });
    }
  }, [analyser.audioLevel, speechRec.listening, syncTelemetry, whisper.elapsedSeconds, whisper.recording, whisper.transcribing]);

  // Session duration timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setSessionSeconds(Math.round((Date.now() - sessionStartRef.current) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Strict teardown on unmount — guarantees no dangling audio/mic handles when user navigates away
  useEffect(() => {
    return () => {
      tts.stop();
      speechRec.stop();
      whisper.cancel();
      analyser.stopAnalyser();
    };
  }, [analyser, speechRec, tts, whisper]);

  const handleLoadMicrophones = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setMicDevices(list.filter((d) => d.kind === 'audioinput'));
    } catch {
      // Ignore enumerate failure if permission not granted yet
    }
  };

  const handleInterruptToSpeak = () => {
    tts.stop();
    if (speechRec.supported) {
      speechRec.toggle();
    } else if (whisper.supported) {
      whisper.start();
    } else {
      syncTelemetry({ orbState: 'IDLE', statusText: 'Audio interrupted' });
    }
  };

  const handleEndSession = async () => {
    tts.stop();
    speechRec.stop();
    whisper.cancel();
    analyser.stopAnalyser();
    syncTelemetry({ orbState: 'IDLE', statusText: 'Voice session ended cleanly' });
    const elapsed = Math.max(1, Math.round((Date.now() - sessionStartRef.current) / 1000));
    try {
      await recordTutorSessionEvent({
        topic: activeDoc?.filename || 'General Workshop Tutoring',
        duration_seconds: elapsed,
        language: settings.language,
        turns_count: turnsCount,
      });
    } catch {
      // Non-fatal telemetry logging
    }
    setSessionEndMessage('Session saved and all audio channels closed.');
  };

  const handleVisualizeMessage = async (msg) => {
    if (msg.visual_spec && msg.visual_spec.visual_type !== 'none') {
      setActiveVisualSpec(msg.visual_spec);
      setShowVisualSplit(true);
      return;
    }
    try {
      syncTelemetry({ orbState: 'GENERATING', statusText: 'Generating interactive diagram...' });
      const res = await generateVisualExplanation({
        question: msg.text.slice(0, 140),
        answer_text: msg.text,
        doc_ids: activeDoc?.doc_id ? [activeDoc.doc_id] : [],
        language: settings.language,
      });
      setActiveVisualSpec(res);
      setShowVisualSplit(true);
      syncTelemetry({ orbState: 'COMPLETED', statusText: 'Visual diagram ready' });
    } catch (err) {
      syncTelemetry({ orbState: 'ERROR', statusText: err?.message || 'Visual failed' });
    }
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isListeningNow = speechRec.listening || whisper.recording;
  const activeMicError = speechRec.error || whisper.error;

  return (
    <div className="view-scroll omega-voice-tutor-page" data-testid="voice-tutor-room">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Live Voice"
          titleAccent="Tutor Room"
          description="Real-time spoken tutoring with waveform visualization and synchronized diagrams."
          illustration="voice"
          compact
        />
        <LiquidGlassSurface as="header" variant="toolbar" className="voice-tutor-topbar retro-voice-topbar">
          <div className="voice-topbar-left">
            <span className="voice-room-badge" data-testid="voice-tutor-orb-state" data-orb-state={orbState}>
              <Waves size={15} />
              {ORB_STATE_LABELS[orbState] || statusText}
            </span>
            <span className="voice-session-timer" title="Active tutor session time">
              {formatTimer(sessionSeconds)} · {turnsCount} turns
            </span>
          </div>

          <div className="voice-topbar-actions">
            <select
              aria-label="Tutor voice language"
              className="compact-select"
              value={settings.language}
              onChange={(e) => updateSettings({ language: e.target.value })}
            >
              <option value="en">English (en-US)</option>
              <option value="te">Telugu (te-IN)</option>
              <option value="hi">Hindi (hi-IN)</option>
            </select>

            <button
              type="button"
              className={`secondary-btn compact-btn ${showVisualSplit ? 'active-chip' : ''}`}
              onClick={() => setShowVisualSplit((v) => !v)}
            >
              <Eye size={14} /> {showVisualSplit ? 'Hide Visual Studio' : 'Show Visual Studio'}
            </button>

            <button
              type="button"
              className={`secondary-btn compact-btn ${showSettings ? 'active-chip' : ''}`}
              onClick={() => {
                setShowSettings((v) => !v);
                handleLoadMicrophones();
              }}
              data-testid="voice-settings-toggle"
            >
              <Sliders size={14} /> Voice Settings
            </button>

            <button
              type="button"
              className="secondary-btn compact-btn danger-outline-btn"
              onClick={handleEndSession}
              data-testid="end-voice-session-btn"
            >
              <PhoneOff size={14} /> End Session
            </button>

            {onNavigate && (
              <button type="button" className="ghost-btn compact-btn" onClick={() => onNavigate('chat')}>
                <MessageSquareText size={14} /> AI Chat
              </button>
            )}
          </div>
        </LiquidGlassSurface>

        {sessionEndMessage && <div className="inline-alert-success">{sessionEndMessage}</div>}
        {activeMicError && <div className="inline-alert-error">{activeMicError}</div>}
        {tts.voiceWarning && <div className="inline-alert-info">{tts.voiceWarning}</div>}

        {showSettings && (
          <section className="voice-settings-drawer" data-testid="voice-settings-drawer">
            <div className="settings-grid">
              <label>
                Speech Speed ({settings.rate.toFixed(2)}x)
                <input
                  type="range"
                  min="0.75"
                  max="1.5"
                  step="0.05"
                  value={settings.rate}
                  onChange={(e) => updateSettings({ rate: Number(e.target.value) })}
                />
              </label>
              <label>
                Pitch ({settings.pitch.toFixed(2)})
                <input
                  type="range"
                  min="0.75"
                  max="1.35"
                  step="0.05"
                  value={settings.pitch}
                  onChange={(e) => updateSettings({ pitch: Number(e.target.value) })}
                />
              </label>
              <label>
                Volume ({Math.round(settings.volume * 100)}%)
                <input
                  type="range"
                  min="0.2"
                  max="1"
                  step="0.05"
                  value={settings.volume}
                  onChange={(e) => updateSettings({ volume: Number(e.target.value) })}
                />
              </label>
              <label>
                Browser Voice
                <select
                  value={settings.selectedVoiceURI}
                  onChange={(e) => updateSettings({ selectedVoiceURI: e.target.value })}
                >
                  <option value="">Auto ({settings.language.toUpperCase()})</option>
                  {tts.voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </label>
              {micDevices.length > 0 && (
                <label>
                  Microphone Device
                  <select
                    value={settings.micDeviceId}
                    onChange={(e) => updateSettings({ micDeviceId: e.target.value })}
                  >
                    <option value="">Default System Microphone</option>
                    {micDevices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Microphone ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="settings-toggles-row">
              <label className="check-pill">
                <input
                  type="checkbox"
                  checked={settings.autoSubmitVoice}
                  onChange={(e) => updateSettings({ autoSubmitVoice: e.target.checked })}
                />
                Auto-send spoken queries
              </label>
              <label className="check-pill">
                <input
                  type="checkbox"
                  checked={settings.importantOnly}
                  onChange={(e) => updateSettings({ importantOnly: e.target.checked })}
                />
                Speak concise important points only
              </label>
              <label className="check-pill">
                <input
                  type="checkbox"
                  checked={settings.showCaptions}
                  onChange={(e) => updateSettings({ showCaptions: e.target.checked })}
                />
                Live subtitles
              </label>
              <label className="check-pill">
                <input
                  type="checkbox"
                  checked={settings.readCode}
                  onChange={(e) => updateSettings({ readCode: e.target.checked })}
                />
                Read code snippets aloud
              </label>
            </div>
          </section>
        )}

        <div className={`voice-tutor-grid ${showVisualSplit ? 'split-open' : 'single-col'}`}>
          {/* LEFT: 3D Intelligence Core + Controls + Captions */}
          <div className="voice-stage-panel">
            <AIOrb
              state={orbState}
              size="xl"
              caption={statusText || ORB_STATE_LABELS[orbState]}
              modelLabel={health?.default_groq_model || ''}
              listening={isListeningNow}
              audioLevel={analyser.audioLevel}
              frequencyBins={analyser.frequencyBins}
              signalSource={whisper.recording ? 'mic' : 'state'}
              retrievedCount={retrievedCount}
              showWaveform={true}
            />

            <div className="voice-controls-dock">
              <button
                type="button"
                className={`primary-btn ${speechRec.listening ? 'orb-circle-active' : ''}`}
                onClick={speechRec.toggle}
                disabled={busy || !speechRec.supported}
                data-testid="voice-tutor-mic-btn"
              >
                {speechRec.listening ? <MicOff size={16} /> : <Mic size={16} />}
                {speechRec.listening ? 'Stop Web Speech' : 'Tap to Speak'}
              </button>

              {whisper.supported && (
                <button
                  type="button"
                  className={`secondary-btn ${whisper.recording ? 'active-chip' : ''}`}
                  onClick={() => (whisper.recording ? whisper.stopAndTranscribe() : whisper.start())}
                  disabled={busy || whisper.transcribing}
                  data-testid="voice-whisper-btn"
                >
                  <AudioLines size={16} />
                  {whisper.recording
                    ? `Finish Clip (${whisper.elapsedSeconds}s)`
                    : whisper.transcribing
                      ? 'Transcribing...'
                      : 'Record Whisper Clip'}
                </button>
              )}

              {whisper.supported && (
                <button
                  type="button"
                  className="secondary-btn"
                  onPointerDown={() => {
                    pushToTalkHeldRef.current = true;
                    whisper.start();
                  }}
                  onPointerUp={() => {
                    if (pushToTalkHeldRef.current) {
                      pushToTalkHeldRef.current = false;
                      whisper.stopAndTranscribe();
                    }
                  }}
                  onPointerLeave={() => {
                    if (pushToTalkHeldRef.current) {
                      pushToTalkHeldRef.current = false;
                      whisper.stopAndTranscribe();
                    }
                  }}
                  title="Hold to record a voice question, release to transcribe"
                >
                  Hold Push-to-Talk
                </button>
              )}

              {(tts.isSpeaking || tts.isPaused) && (
                <>
                  <button
                    type="button"
                    className="primary-btn compact-btn"
                    onClick={handleInterruptToSpeak}
                    data-testid="interrupt-to-speak-btn"
                  >
                    <Mic size={14} /> Interrupt AI
                  </button>
                  <button type="button" className="ghost-btn compact-btn" onClick={() => (tts.isSpeaking ? tts.pause() : tts.resume())}>
                    {tts.isSpeaking ? <Pause size={14} /> : <Play size={14} />}
                    {tts.isSpeaking ? 'Pause' : 'Resume'}
                  </button>
                  <button type="button" className="ghost-btn compact-btn" onClick={tts.prevSentence} aria-label="Previous sentence">
                    <SkipBack size={14} />
                  </button>
                  <button type="button" className="ghost-btn compact-btn" onClick={tts.nextSentence} aria-label="Next sentence">
                    <SkipForward size={14} />
                  </button>
                  <button type="button" className="ghost-btn compact-btn" onClick={tts.stop}>
                    <Square size={14} /> Stop
                  </button>
                </>
              )}
            </div>

            {speechRec.interimTranscript && (
              <div className="interim-transcript-pill">
                <Captions size={14} /> {speechRec.interimTranscript}
              </div>
            )}

            {tts.isSpeaking && tts.sentences?.length > 0 && tts.activeSentenceIndex >= 0 && settings.showCaptions && (
              <div className="live-spoken-sentence" data-testid="voice-live-subtitle">
                <Volume2 size={14} />
                <span>{tts.sentences[tts.activeSentenceIndex]}</span>
              </div>
            )}

            {/* Text fallback / voice edit composer */}
            <form
              className="voice-text-composer"
              onSubmit={(e) => {
                e.preventDefault();
                submitVoiceQuery(composerText, { viaVoice: false });
                setComposerText('');
              }}
            >
              <input
                type="text"
                className="omega-text-input"
                placeholder="Ask the AI Voice Tutor or refine transcript..."
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                disabled={busy}
                aria-label="Voice tutor question input"
              />
              <button type="submit" className="primary-btn" disabled={busy || !composerText.trim()}>
                <Send size={15} /> Ask
              </button>
            </form>

            {/* Session Transcript Stream */}
            <div className="voice-transcript-stream" data-testid="voice-tutor-transcript">
              {messages.map((m) => (
                <div key={m.id} className={`voice-turn-card role-${m.role}`}>
                  <div className="voice-turn-head">
                    <strong>{m.role === 'user' ? (m.viaVoice ? 'You (Voice)' : 'You') : 'Workshop AI Tutor'}</strong>
                    {m.role === 'assistant' && !m.isError && (
                      <div className="turn-inline-actions">
                        {tts.supported && (
                          <button
                            type="button"
                            className="ghost-btn compact-btn"
                            onClick={() => tts.speakMessage(m.id, m.text)}
                          >
                            <RotateCcw size={12} /> Speak
                          </button>
                        )}
                        <button
                          type="button"
                          className="ghost-btn compact-btn"
                          onClick={() => handleVisualizeMessage(m)}
                        >
                          <Sparkles size={12} /> Visualize
                        </button>
                      </div>
                    )}
                  </div>
                  <p>{m.text}</p>
                </div>
              ))}
            </div>
          </div>

          {/* RIGHT: Synchronized Visual Diagram + Interactive Lesson Player */}
          {showVisualSplit && (
            <div className="voice-lesson-panel">
              {activeVisualSpec && (
                <VisualExplanationRenderer
                  visualSpec={activeVisualSpec}
                  onSelectVisualType={async (nextType) => {
                    const lastAssistant = [...messages].reverse().find((x) => x.role === 'assistant');
                    const res = await generateVisualExplanation({
                      question: activeVisualSpec.title || 'Workshop Concept',
                      answer_text: lastAssistant?.text || activeVisualSpec.summary || '',
                      doc_ids: activeDoc?.doc_id ? [activeDoc.doc_id] : [],
                      preferred_type: nextType,
                      language: settings.language,
                    });
                    setActiveVisualSpec(res);
                  }}
                />
              )}

              <LessonPlayer
                activeDoc={activeDoc}
                documents={documents}
                language={settings.language}
                sharedTts={tts}
                onOrbTelemetry={syncTelemetry}
                compact={true}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
