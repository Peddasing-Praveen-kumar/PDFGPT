import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Captions,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Layers,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { generateStructuredLesson } from '../../api';
import { useSpeechSynthesis } from '../../utils/speechController';
import VisualExplanationRenderer from '../visuals/VisualExplanationRenderer';
import StudioEditorialBanner from '../retro/StudioEditorialBanner';
import LiquidWaveButton from '../retro/LiquidWaveButton';

const QUICK_TOPICS = [
  { label: 'OS Deadlock', topic: 'Operating System Deadlock and Circular Wait', hint: 'os_deadlock' },
  { label: 'TCP 3-Way Handshake', topic: 'TCP Three-Way Handshake Connection Setup', hint: 'tcp_handshake' },
  { label: 'DB Normalization', topic: 'Database Normalization from UNF to 3NF', hint: 'db_normalization' },
  { label: 'Data Structures', topic: 'Stack Queue BST and Hashing Operations', hint: 'data_structures' },
  { label: 'OSI Network Stack', topic: 'OSI Model Encapsulation and Transport Layers', hint: 'network_layers' },
];

/**
 * Synchronized Audio-Visual Interactive Lesson Player.
 * Drives step progression via Web SpeechSynthesis playback completion events when available,
 * with clean timer fallback and manual step/replay controls.
 */
export default function LessonPlayer({
  activeDoc,
  documents = [],
  language = 'en',
  initialLesson = null,
  sharedTts = null,
  onOrbTelemetry = null,
  compact = false,
}) {
  const [topic, setTopic] = useState(initialLesson?.topic || '');
  const [visualHint, setVisualHint] = useState(initialLesson?.visual_type || 'auto');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [lesson, setLesson] = useState(initialLesson);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [openQuestions, setOpenQuestions] = useState({});

  const localTts = useSpeechSynthesis({ language });
  const tts = sharedTts || localTts;

  const fallbackTimerRef = useRef(null);
  const playLoopRef = useRef(false);

  useEffect(() => {
    if (initialLesson) {
      setLesson(initialLesson);
      setActiveStepIdx(0);
      setIsPlaying(false);
      setIsPaused(false);
    }
  }, [initialLesson]);

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
  }, []);

  const steps = useMemo(() => (Array.isArray(lesson?.steps) ? lesson.steps : []), [lesson?.steps]);
  const currentStep = steps[activeStepIdx] || null;
  const playStepAtRef = useRef(null);

  const stopLessonPlayback = useCallback(() => {
    playLoopRef.current = false;
    clearFallbackTimer();
    tts.stop();
    setIsPlaying(false);
    setIsPaused(false);
    onOrbTelemetry?.({ orbState: 'IDLE', statusText: 'Lesson stopped' });
  }, [clearFallbackTimer, onOrbTelemetry, tts]);

  useEffect(() => () => {
    clearFallbackTimer();
  }, [clearFallbackTimer]);

  const playStepAt = useCallback(
    (idx) => {
      if (!lesson || !steps.length) return;
      if (idx < 0 || idx >= steps.length) {
        playLoopRef.current = false;
        setIsPlaying(false);
        setIsPaused(false);
        onOrbTelemetry?.({ orbState: 'COMPLETED', statusText: 'Visual lesson completed' });
        return;
      }

      clearFallbackTimer();
      setActiveStepIdx(idx);
      setIsPlaying(true);
      setIsPaused(false);
      playLoopRef.current = true;

      const step = steps[idx];
      onOrbTelemetry?.({
        orbState: 'SPEAKING',
        statusText: `Step ${idx + 1}/${steps.length}: ${step.title}`,
      });

      if (tts.supported && typeof window !== 'undefined' && window.speechSynthesis) {
        tts.speakMessage(`lesson-${lesson.lesson_id}-${idx}`, step.narration);
        const safetyMs = Math.max(4000, ((step.duration_hint_sec || 9) * 1000) / Math.max(0.5, tts.rate || 1));
        fallbackTimerRef.current = window.setTimeout(() => {
          if (playLoopRef.current && typeof window.speechSynthesis.speaking === 'boolean' && !window.speechSynthesis.speaking) {
            playStepAtRef.current?.(idx + 1);
          }
        }, safetyMs);
      } else {
        const delayMs = Math.max(3200, (step.duration_hint_sec || 6) * 550);
        fallbackTimerRef.current = window.setTimeout(() => {
          if (playLoopRef.current) playStepAtRef.current?.(idx + 1);
        }, delayMs);
      }
    },
    [clearFallbackTimer, lesson, onOrbTelemetry, steps, tts]
  );

  useEffect(() => {
    playStepAtRef.current = playStepAt;
  }, [playStepAt]);

  // Sync automatically when SpeechSynthesis transitions back to idle while lesson auto-advance loop is active
  const prevTtsSpeakingRef = useRef(false);
  useEffect(() => {
    const wasSpeaking = prevTtsSpeakingRef.current;
    prevTtsSpeakingRef.current = tts.isSpeaking;
    if (wasSpeaking && !tts.isSpeaking && !tts.isPaused && playLoopRef.current && isPlaying && !isPaused) {
      const nextIdx = activeStepIdx + 1;
      if (nextIdx < steps.length) {
        playStepAt(nextIdx);
      } else {
        playLoopRef.current = false;
        setIsPlaying(false);
        onOrbTelemetry?.({ orbState: 'COMPLETED', statusText: 'Lesson walkthrough completed' });
      }
    }
  }, [activeStepIdx, isPaused, isPlaying, onOrbTelemetry, playStepAt, steps.length, tts.isPaused, tts.isSpeaking]);

  const handlePause = () => {
    playLoopRef.current = false;
    clearFallbackTimer();
    tts.pause();
    setIsPaused(true);
    setIsPlaying(false);
    onOrbTelemetry?.({ orbState: 'PAUSED', statusText: 'Lesson paused' });
  };

  const handleResume = () => {
    if (tts.isPaused) {
      tts.resume();
      playLoopRef.current = true;
      setIsPaused(false);
      setIsPlaying(true);
      onOrbTelemetry?.({ orbState: 'SPEAKING', statusText: `Resumed step ${activeStepIdx + 1}` });
    } else {
      playStepAt(activeStepIdx);
    }
  };

  const handleGenerate = async (overrideTopic, overrideHint) => {
    const qTopic = String(overrideTopic ?? topic).trim();
    const qHint = overrideHint ?? visualHint;
    if (!qTopic) {
      setError('Enter a workshop topic or select a quick concept preset.');
      return;
    }
    setTopic(qTopic);
    setVisualHint(qHint);
    setError(null);
    stopLessonPlayback();
    setLoading(true);
    onOrbTelemetry?.({ orbState: 'GENERATING', statusText: `Building lesson for ${qTopic}` });

    try {
      const docIds = activeDoc?.doc_id
        ? [activeDoc.doc_id]
        : documents.slice(0, 3).map((d) => d.doc_id);
      const res = await generateStructuredLesson({
        topic: qTopic,
        doc_ids: docIds,
        visual_hint: qHint,
        language,
        difficulty,
      });
      setLesson(res);
      setActiveStepIdx(0);
      setOpenQuestions({});
      onOrbTelemetry?.({
        orbState: 'COMPLETED',
        retrievedCount: res.citations?.length || 0,
        statusText: `Lesson ready (${res.steps?.length || 0} steps)`,
      });
    } catch (err) {
      setError(err.message || 'Could not generate structured visual lesson.');
      onOrbTelemetry?.({ orbState: 'ERROR', errorDetail: err.message || 'Generation failed' });
    } finally {
      setLoading(false);
    }
  };

  const body = (
    <div className={`omega-lesson-shell ${compact ? 'compact' : ''}`} data-testid="omega-lesson-player">
      <div className="lesson-generator-bar">
        <div className="lesson-presets-row">
          {QUICK_TOPICS.map((preset) => (
            <button
              key={preset.hint}
              type="button"
              className={`secondary-btn compact-btn ${visualHint === preset.hint && topic === preset.topic ? 'active-chip' : ''}`}
              onClick={() => handleGenerate(preset.topic, preset.hint)}
              disabled={loading}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form
          className="lesson-form-row"
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerate();
          }}
        >
          <input
            type="text"
            className="omega-text-input"
            placeholder="Topic for audio-visual explanation (e.g. Binary Search Trees, Deadlock, Normalization)"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            aria-label="Visual lesson topic"
          />
          <select
            className="compact-select"
            aria-label="Visual diagram style"
            value={visualHint}
            onChange={(e) => setVisualHint(e.target.value)}
          >
            <option value="auto">Auto Visual</option>
            <option value="os_deadlock">OS Deadlock</option>
            <option value="tcp_handshake">TCP Handshake</option>
            <option value="db_normalization">DB Normalization</option>
            <option value="data_structures">Data Structures</option>
            <option value="network_layers">Network Layers</option>
            <option value="flowchart">Flowchart</option>
            <option value="sequence">Sequence Diagram</option>
            <option value="concept_map">Concept Map</option>
            <option value="timeline">Timeline</option>
            <option value="comparison_table">Comparison Table</option>
          </select>
          <select
            className="compact-select"
            aria-label="Lesson difficulty"
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
          >
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="exam">Exam Prep</option>
          </select>
          <LiquidWaveButton
            type="submit"
            disabled={loading}
            loading={loading}
            initialLabel="Build Visual Lesson"
            hoverLabel="Explore Topic"
            loadingLabel="Synthesizing..."
            icon={<Sparkles size={15} />}
            data-testid="generate-lesson-btn"
          />
        </form>
      </div>

      {error && <div className="inline-alert-error">{error}</div>}

      {lesson ? (
        <div className="lesson-stage-wrap">
          <div className="lesson-meta-bar">
            <div>
              <h3>{lesson.title}</h3>
              <p className="muted small">{lesson.introduction}</p>
            </div>
            <span className="evidence-pill">{lesson.grounded ? 'Notes-Grounded' : 'Conceptual Visual'}</span>
          </div>

          {/* Synchronized Transport Controls */}
          <div className="lesson-transport-bar" data-testid="lesson-transport-bar">
            <div className="transport-buttons">
              {isPlaying ? (
                <button type="button" className="primary-btn compact-btn" onClick={handlePause} data-testid="lesson-pause-btn">
                  <Pause size={14} /> Pause
                </button>
              ) : (
                <button type="button" className="primary-btn compact-btn" onClick={handleResume} data-testid="lesson-play-btn">
                  <Play size={14} /> {isPaused ? 'Resume' : 'Play Lesson'}
                </button>
              )}
              <button
                type="button"
                className="secondary-btn compact-btn"
                disabled={activeStepIdx <= 0}
                onClick={() => playStepAt(Math.max(0, activeStepIdx - 1))}
                data-testid="lesson-prev-btn"
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <button
                type="button"
                className="secondary-btn compact-btn"
                disabled={activeStepIdx >= steps.length - 1}
                onClick={() => playStepAt(Math.min(steps.length - 1, activeStepIdx + 1))}
                data-testid="lesson-next-btn"
              >
                Next <ChevronRight size={14} />
              </button>
              <button
                type="button"
                className="ghost-btn compact-btn"
                onClick={() => playStepAt(activeStepIdx)}
              >
                <RotateCcw size={13} /> Replay Step
              </button>
            </div>

            <div className="transport-right">
              <label className="rate-pill-label">
                Speed
                <select
                  aria-label="Lesson speech speed"
                  className="compact-select"
                  value={tts.rate}
                  onChange={(e) => tts.setRate(Number(e.target.value))}
                >
                  <option value={0.85}>0.85x</option>
                  <option value={1}>1.0x</option>
                  <option value={1.2}>1.2x</option>
                  <option value={1.4}>1.4x</option>
                </select>
              </label>
              <button
                type="button"
                className={`ghost-btn compact-btn ${showCaptions ? 'active-chip' : ''}`}
                onClick={() => setShowCaptions((v) => !v)}
              >
                <Captions size={14} /> {showCaptions ? 'Captions On' : 'Captions Off'}
              </button>
            </div>
          </div>

          {/* Clickable Stepper Pills */}
          <div className="lesson-steps-pills" role="tablist" aria-label="Lesson steps">
            {steps.map((st, idx) => (
              <button
                key={st.step_id || idx}
                type="button"
                role="tab"
                aria-selected={idx === activeStepIdx}
                className={`lesson-step-pill ${idx === activeStepIdx ? 'active' : idx < activeStepIdx ? 'done' : ''}`}
                onClick={() => {
                  clearFallbackTimer();
                  setActiveStepIdx(idx);
                  if (isPlaying) playStepAt(idx);
                }}
              >
                <span>Step {idx + 1}</span>
                <strong>{st.title}</strong>
              </button>
            ))}
          </div>

          {/* Interactive Synchronized Visual Renderer */}
          <VisualExplanationRenderer
            visualSpec={{
              visual_type: lesson.visual_type,
              title: lesson.title,
              summary: currentStep?.visual_caption || lesson.summary,
              diagram_spec: lesson.diagram_spec,
            }}
            activeStep={currentStep}
            onSelectVisualType={(nextType) => handleGenerate(topic || lesson.topic, nextType)}
          />

          {showCaptions && currentStep && (
            <div className="lesson-caption-box" data-testid="lesson-active-caption" role="status" aria-live="polite">
              <div className="caption-step-tag">
                <BookOpenCheck size={14} /> Step {activeStepIdx + 1} of {steps.length}: {currentStep.title}
              </div>
              <p>{currentStep.narration}</p>
            </div>
          )}

          {/* Checkpoints & Practice Exercise */}
          {!compact && (
            <div className="lesson-extras-grid">
              {lesson.interactive_questions?.length > 0 && (
                <div className="lesson-extra-card">
                  <h4><HelpCircle size={15} /> Comprehension Check</h4>
                  {lesson.interactive_questions.map((iq, idx) => (
                    <div key={idx} className="checkpoint-qa">
                      <p className="checkpoint-q">{iq.question}</p>
                      <button
                        type="button"
                        className="ghost-btn compact-btn"
                        onClick={() => setOpenQuestions((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                      >
                        {openQuestions[idx] ? 'Hide Answer' : 'Reveal Answer'}
                      </button>
                      {openQuestions[idx] && <p className="checkpoint-a">{iq.answer}</p>}
                    </div>
                  ))}
                </div>
              )}

              {lesson.practice_exercise && (
                <div className="lesson-extra-card">
                  <h4><CheckCircle2 size={15} /> Practice Task</h4>
                  <p>{lesson.practice_exercise}</p>
                  {lesson.summary && <p className="muted small">Summary: {lesson.summary}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="lesson-empty-hero">
          <Layers size={28} />
          <h4>Interactive Audio-Visual Lesson Studio</h4>
          <p className="muted small">
            Select a preset above or enter any topic from your workshop notes to generate a narrated,
            step-synchronized interactive visual explanation.
          </p>
        </div>
      )}
    </div>
  );

  if (compact) return body;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Visual Lesson"
          titleAccent="Studio"
          description="Explore concepts with narrated diagrams, one step at a time."
          illustration="lessons"
          compact={Boolean(lesson)}
        />
        {body}
      </div>
    </div>
  );
}
