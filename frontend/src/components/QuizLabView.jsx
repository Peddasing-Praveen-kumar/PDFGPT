import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BrainCircuit,
  CheckCircle2,
  Clock,
  Flag,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  cancelGenerationJob,
  fetchQuizAttempts,
  generateQuiz,
  runProgressiveGenerationJob,
  submitQuiz,
} from '../api';
import SourceCard from './SourceCard';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import ProgressRing from './spatial/ProgressRing';
import { MotionNumber, ParticleBurst } from './motion/MotionEngine';
import GenerationConfig, {
  loadStudioPrefs,
  saveStudioPrefs,
  validateStrictQuantity,
} from './studio/GenerationConfig';

export default function QuizLabView({ activeDoc, documents, modelId }) {
  const saved = useMemo(
    () =>
      loadStudioPrefs('quiz', {
        questionCount: 5,
        difficulty: 'intermediate',
        language: 'en',
        questionTypes: ['mcq', 'true_false', 'short_answer'],
        mode: 'practice',
        timeLimitMinutes: '',
        includeExplanations: true,
        includeCitations: true,
      }),
    []
  );

  const [topic, setTopic] = useState('Workshop Lab Exercises & Rules');
  const [difficulty, setDifficulty] = useState(saved.difficulty);
  const [questionCount, setQuestionCount] = useState(saved.questionCount);
  const [countDraft, setCountDraft] = useState(String(saved.questionCount));
  const [language, setLanguage] = useState(saved.language);
  const [questionTypes, setQuestionTypes] = useState(saved.questionTypes);
  const [quizMode, setQuizMode] = useState(saved.mode);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(saved.timeLimitMinutes);
  const [includeExplanations, setIncludeExplanations] = useState(saved.includeExplanations);
  const [includeCitations, setIncludeCitations] = useState(saved.includeCitations);
  const [focusSectionsRaw, setFocusSectionsRaw] = useState('');

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [flaggedIds, setFlaggedIds] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [result, setResult] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [jobProgress, setJobProgress] = useState(null);
  const activeJobIdRef = useRef(null);
  const qCardRefs = useRef({});

  useEffect(() => {
    saveStudioPrefs('quiz', {
      questionCount,
      difficulty,
      language,
      questionTypes,
      mode: quizMode,
      timeLimitMinutes,
      includeExplanations,
      includeCitations,
    });
  }, [
    questionCount,
    difficulty,
    language,
    questionTypes,
    quizMode,
    timeLimitMinutes,
    includeExplanations,
    includeCitations,
  ]);

  useEffect(() => {
    let active = true;
    fetchQuizAttempts()
      .then((list) => {
        if (active) setAttempts(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!quiz || result || secondsLeft === null || secondsLeft <= 0) return undefined;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev !== null && prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [quiz, result, secondsLeft]);

  const toggleType = (t) => {
    if (t === 'mixed') {
      setQuestionTypes(['mixed']);
      return;
    }
    setQuestionTypes((prev) => {
      const cleaned = prev.filter((x) => x !== 'mixed');
      if (cleaned.includes(t)) {
        return cleaned.length > 1 ? cleaned.filter((x) => x !== t) : cleaned;
      }
      return [...cleaned, t];
    });
  };

  const handleCountChange = (val) => {
    setQuestionCount(val);
    setCountDraft(String(val));
  };

  const handleCancelJob = async () => {
    const jid = activeJobIdRef.current;
    if (!jid) return;
    try {
      await cancelGenerationJob(jid);
    } catch {
      // Ignore cancel race
    }
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    const check = validateStrictQuantity(countDraft, 1, 50, 'questions');
    if (!check.valid) {
      setError(check.error);
      return;
    }
    const targetCount = check.value;
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    setFlaggedIds({});
    setActiveCitation(null);
    setJobProgress(null);
    activeJobIdRef.current = null;

    const focusSections = focusSectionsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const parsedTimer = timeLimitMinutes ? Number.parseInt(timeLimitMinutes, 10) : undefined;
    const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);

    try {
      let created;
      if (targetCount > 10) {
        setJobProgress({
          active: true,
          generatedCount: 0,
          requestedCount: targetCount,
          batchesCompleted: 0,
          batchesTotal: Math.ceil(targetCount / 8),
          warningMessage: null,
        });
        const jobRes = await runProgressiveGenerationJob({
          target: 'quiz',
          quiz: {
            topic,
            doc_ids: docIds,
            question_count: targetCount,
            difficulty,
            question_types: questionTypes,
            mode: quizMode,
            time_limit_minutes: parsedTimer || undefined,
            include_explanations: includeExplanations,
            include_citations: includeCitations,
            focus_sections: focusSections,
            language,
            model: modelId || undefined,
          },
          onJobCreated: (j) => {
            activeJobIdRef.current = j.job_id;
          },
          onProgress: (j) => {
            setJobProgress({
              active: j.status === 'running',
              generatedCount: j.generated_count,
              requestedCount: j.requested_count,
              batchesCompleted: j.batches_completed,
              batchesTotal: j.batches_total,
              warningMessage: j.warning_message || null,
            });
          },
        });
        created = {
          quiz_id: jobRes.quiz_id,
          topic: jobRes.quiz_meta?.topic || topic,
          difficulty: jobRes.quiz_meta?.difficulty || difficulty,
          doc_ids: jobRes.quiz_meta?.doc_ids || docIds,
          questions: jobRes.items || [],
          mode: jobRes.quiz_meta?.mode || quizMode,
          time_limit_minutes: parsedTimer || null,
          partial_warning: jobRes.warning_message || null,
        };
      } else {
        const isBaseline =
          quizMode === 'practice' &&
          !parsedTimer &&
          includeExplanations &&
          includeCitations &&
          focusSections.length === 0 &&
          ['beginner', 'intermediate', 'advanced'].includes(difficulty) &&
          questionTypes.every((qt) => ['mcq', 'true_false', 'short_answer', 'scenario'].includes(qt));
        const payload = isBaseline
          ? {
              topic,
              doc_ids: docIds,
              question_count: targetCount,
              difficulty,
              question_types: questionTypes,
              language,
              model: modelId || undefined,
            }
          : {
              topic,
              doc_ids: docIds,
              question_count: targetCount,
              difficulty,
              question_types: questionTypes,
              mode: quizMode,
              time_limit_minutes: parsedTimer || undefined,
              include_explanations: includeExplanations,
              include_citations: includeCitations,
              focus_sections: focusSections,
              language,
              model: modelId || undefined,
            };
        created = await generateQuiz(payload);
      }

      if (created?.questions?.length > 0) {
        setQuiz(created);
        setSecondsLeft(created.time_limit_minutes ? created.time_limit_minutes * 60 : parsedTimer ? parsedTimer * 60 : null);
      } else {
        setError('No questions were generated. Try broadening your topic or handout selection.');
      }
    } catch (err) {
      setError(err.message || 'Could not generate quiz.');
    } finally {
      activeJobIdRef.current = null;
      setLoading(false);
    }
  };

  const handleToggleMultiSelect = (qid, opt) => {
    setAnswers((prev) => {
      const currentList = Array.isArray(prev[qid]) ? prev[qid] : [];
      const next = currentList.includes(opt)
        ? currentList.filter((o) => o !== opt)
        : [...currentList, opt];
      return { ...prev, [qid]: next };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!quiz) return;
    setSubmitting(true);
    setError(null);
    try {
      const totalSecs =
        quiz.time_limit_minutes && secondsLeft !== null
          ? Math.max(0, quiz.time_limit_minutes * 60 - secondsLeft)
          : undefined;
      const scored = await submitQuiz({
        quiz_id: quiz.quiz_id,
        answers,
        elapsed_seconds: totalSecs,
        model: modelId || undefined,
      });
      setResult(scored);
      setAttempts((prev) => [scored, ...prev]);
    } catch (err) {
      setError(err.message || 'Could not score quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = quiz
    ? quiz.questions.filter((q) => {
        const val = answers[q.question_id];
        return Array.isArray(val) ? val.length > 0 : String(val || '').trim().length > 0;
      }).length
    : 0;

  const answeredPct = quiz?.questions?.length
    ? Math.round((answeredCount / quiz.questions.length) * 100)
    : 0;

  const formatTimer = (secs) => {
    if (secs === null || secs === undefined) return '';
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatBreakdown = useMemo(() => {
    if (!result?.results?.length) return [];
    const map = new Map();
    result.results.forEach((r) => {
      const key = r.question_type || 'mcq';
      if (!map.has(key)) map.set(key, { type: key, correct: 0, total: 0 });
      const entry = map.get(key);
      entry.total += 1;
      if (r.is_correct) entry.correct += 1;
    });
    return Array.from(map.values());
  }, [result]);

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Smart Quiz"
          titleAccent="Lab"
          description="Generate 1 to 50 grounded questions across MCQ, Multi-Select, True/False, Fill-Blank, Short Answer, Scenario, and Code."
          illustration="quiz"
          compact={Boolean(quiz || result)}
        />

        <form className="studio-form-card" onSubmit={handleGenerate} noValidate>
          <div>
            <label className="field-label" htmlFor="quiz-topic">Topic Focus</label>
            <input
              id="quiz-topic"
              type="text"
              className="text-input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <GenerationConfig
            modeTabs={{
              label: 'Quiz Mode',
              value: quizMode,
              onChange: setQuizMode,
              note: quizMode === 'exam' ? 'Server locks answers & explanations until final submission' : 'Practice review & instant rationales on completion',
              options: [
                { id: 'practice', label: 'Practice Mode' },
                { id: 'exam', label: 'Exam Mode' },
              ],
            }}
            quantity={{
              id: 'quiz-count',
              label: 'Questions',
              value: questionCount,
              draftValue: countDraft,
              min: 1,
              max: 50,
              batchSize: 8,
              presets: [5, 10, 15, 20, 25, 30, 50],
              unitLabel: 'questions',
              onChange: handleCountChange,
              onDraftChange: (raw) => {
                setCountDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 50) {
                  setQuestionCount(parsed);
                }
              },
            }}
            selectFields={[
              {
                id: 'quiz-diff',
                label: 'Difficulty',
                value: difficulty,
                onChange: setDifficulty,
                options: [
                  { value: 'beginner', label: 'Beginner' },
                  { value: 'intermediate', label: 'Intermediate' },
                  { value: 'advanced', label: 'Advanced' },
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                  { value: 'mixed', label: 'Mixed Levels' },
                ],
              },
              {
                id: 'quiz-timer',
                label: 'Timer (optional)',
                value: timeLimitMinutes,
                onChange: setTimeLimitMinutes,
                options: [
                  { value: '', label: 'Untimed' },
                  { value: '10', label: '10 minutes' },
                  { value: '20', label: '20 minutes' },
                  { value: '30', label: '30 minutes' },
                  { value: '45', label: '45 minutes' },
                  { value: '60', label: '60 minutes' },
                ],
              },
              {
                id: 'quiz-lang',
                label: 'Language',
                value: language,
                onChange: setLanguage,
                options: [
                  { value: 'en', label: 'English' },
                  { value: 'te', label: 'Telugu' },
                  { value: 'hi', label: 'Hindi' },
                ],
              },
            ]}
            multiChoice={{
              label: 'Formats',
              selected: questionTypes,
              onToggle: toggleType,
              options: [
                { id: 'mcq', label: 'MCQ' },
                { id: 'multi_select', label: 'Multi-Select' },
                { id: 'true_false', label: 'True / False' },
                { id: 'fill_blank', label: 'Fill Blank' },
                { id: 'short_answer', label: 'Short Answer' },
                { id: 'scenario', label: 'Scenario' },
                { id: 'code', label: 'Code / CLI' },
                { id: 'mixed', label: 'All Mixed' },
              ],
            }}
            toggles={[
              { id: 'quiz-expl', label: 'Show detailed explanations after submit', checked: includeExplanations, onChange: setIncludeExplanations },
              { id: 'quiz-cites', label: 'Include passage citations', checked: includeCitations, onChange: setIncludeCitations },
            ]}
            focusSectionsValue={focusSectionsRaw}
            onChangeFocusSections={setFocusSectionsRaw}
            progress={jobProgress ? { ...jobProgress, onCancel: handleCancelJob } : null}
          />

          {error && <div className="inline-alert-error">{error}</div>}

          <LiquidWaveButton
            type="submit"
            disabled={loading || (!activeDoc && documents.length === 0)}
            loading={loading}
            initialLabel={quiz ? 'Generate New Quiz' : 'Generate Quiz'}
            hoverLabel="New Questions"
            loadingLabel="Generating Fresh Quiz…"
            icon={<BrainCircuit size={15} />}
          />
        </form>

        {quiz && !result && (
          <form className="quiz-runner-card" onSubmit={handleSubmit}>
            <div className="quiz-runner-head">
              <div>
                <div className="quiz-mode-badges">
                  {quiz.mode === 'exam' && (
                    <span className="verified-pill">
                      <ShieldCheck size={12} />
                      <span>Exam Key Locked Server-Side</span>
                    </span>
                  )}
                  {secondsLeft !== null && (
                    <span className={`pill-subtle mono-num ${secondsLeft === 0 ? 'warning-pill' : ''}`}>
                      <Clock size={12} />
                      <span>{secondsLeft === 0 ? "Time's up (review & submit)" : formatTimer(secondsLeft)}</span>
                    </span>
                  )}
                </div>
                <h2>
                  {quiz.topic} ({quiz.questions.length} questions)
                </h2>
                <span className="muted-sm">
                  Answered {answeredCount} of {quiz.questions.length} ({answeredPct}%)
                </span>
              </div>
              <div className="quiz-progress-wrap">
                <div
                  className="quiz-progress-track"
                  role="progressbar"
                  aria-label="Quiz completion progress"
                  aria-valuenow={answeredPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="quiz-progress-fill"
                    style={{ width: `${answeredPct}%` }}
                  />
                </div>
              </div>
            </div>

            {quiz.partial_warning && (
              <div className="gen-partial-notice">{quiz.partial_warning}</div>
            )}

            {/* Question Navigator Strip */}
            {quiz.questions.length > 4 && (
              <div className="quiz-navigator-grid" role="navigation" aria-label="Question navigator">
                {quiz.questions.map((q, nIdx) => {
                  const ans = answers[q.question_id];
                  const hasAns = Array.isArray(ans) ? ans.length > 0 : String(ans || '').trim().length > 0;
                  const isFlagged = Boolean(flaggedIds[q.question_id]);
                  return (
                    <button
                      key={q.question_id}
                      type="button"
                      className={`quiz-nav-chip ${hasAns ? 'answered' : ''} ${isFlagged ? 'flagged' : ''}`}
                      onClick={() => qCardRefs.current[q.question_id]?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })}
                      title={`Jump to Question ${nIdx + 1}`}
                    >
                      {nIdx + 1}{isFlagged ? '*' : ''}
                    </button>
                  );
                })}
              </div>
            )}

            {quiz.questions.map((q, idx) => {
              const isFlagged = Boolean(flaggedIds[q.question_id]);
              return (
                <div
                  key={q.question_id}
                  ref={(el) => { qCardRefs.current[q.question_id] = el; }}
                  className="quiz-q-card motion-card-pop"
                  style={{ '--motion-stagger-i': Math.min(idx, 6) }}
                >
                  <div className="quiz-q-meta">
                    <span className="pill-subtle">Question {idx + 1}/{quiz.questions.length}</span>
                    <span className="pill-subtle">{q.question_type.replace('_', ' ')}</span>
                    <span className="pill-subtle">{q.difficulty}</span>
                    <button
                      type="button"
                      className={`btn btn-ghost btn-sm quiz-flag-btn ${isFlagged ? 'flagged' : ''}`}
                      onClick={() => setFlaggedIds((p) => ({ ...p, [q.question_id]: !p[q.question_id] }))}
                      aria-pressed={isFlagged}
                    >
                      <Flag size={12} />
                      <span>{isFlagged ? 'Flagged' : 'Mark review'}</span>
                    </button>
                  </div>
                  <p className="quiz-q-prompt">{q.prompt}</p>

                  {q.question_type === 'multi_select' && q.options?.length > 0 ? (
                    <div className="quiz-options">
                      {q.options.map((opt) => {
                        const selectedArr = Array.isArray(answers[q.question_id]) ? answers[q.question_id] : [];
                        const checked = selectedArr.includes(opt);
                        return (
                          <label
                            key={opt}
                            className={`quiz-option-item motion-btn ${checked ? 'selected' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleToggleMultiSelect(q.question_id, opt)}
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  ) : q.options && q.options.length > 0 ? (
                    <div className="quiz-options">
                      {q.options.map((opt) => (
                        <label
                          key={opt}
                          className={`quiz-option-item motion-btn ${answers[q.question_id] === opt ? 'selected' : ''}`}
                        >
                          <input
                            type="radio"
                            name={q.question_id}
                            value={opt}
                            checked={answers[q.question_id] === opt}
                            onChange={(e) =>
                              setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                            }
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  ) : q.question_type === 'fill_blank' ? (
                    <input
                      type="text"
                      className="text-input"
                      placeholder="Fill in the blank term or value..."
                      value={answers[q.question_id] || ''}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault();
                      }}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                      }
                    />
                  ) : (
                    <textarea
                      rows={q.question_type === 'code' ? 3 : 2}
                      className={`textarea-input ${q.question_type === 'code' ? 'mono-code-input' : ''}`}
                      placeholder={q.question_type === 'code' ? 'Write Python / CLI command cleanly...' : 'Write your concise answer...'}
                      value={answers[q.question_id] || ''}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                      }
                    />
                  )}
                </div>
              );
            })}

            <LiquidWaveButton
              type="submit"
              disabled={submitting || quiz.questions.length === 0}
              loading={submitting}
              initialLabel="Submit Quiz Answers"
              hoverLabel="Grade Quiz"
              loadingLabel="Grading…"
              icon={<CheckCircle2 size={15} />}
            />
          </form>
        )}

        {result && (
          <div className="quiz-results-card motion-card-pop" style={{ position: 'relative' }}>
            <ParticleBurst
              active={Boolean(result.correct_count > 0)}
              triggerKey={`${result.quiz_id || ''}-${result.score_pct || 0}`}
            />
            <div className="quiz-score-banner">
              <div className="quiz-score-ring-wrap">
                <ProgressRing
                  percentage={result.score_pct}
                  size={96}
                  strokeWidth={9}
                  strokeColor="var(--orange)"
                  trackColor="rgba(255,255,255,0.22)"
                  label="Quiz Score"
                  sublabel="Score"
                  className="quiz-result-ring"
                />
                <div className="quiz-score-copy">
                  <h2>
                    <MotionNumber
                      prefix="Quiz Result: "
                      value={result.score_pct}
                      suffix="%"
                      className="quiz-result-score-text"
                    />
                  </h2>
                  <p>
                    {result.correct_count} of {result.total_count} questions answered correctly.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="btn hero-btn-light btn-sm"
                onClick={() => {
                  setResult(null);
                  setQuiz(null);
                  setAnswers({});
                  setFlaggedIds({});
                  setSecondsLeft(null);
                  setActiveCitation(null);
                }}
              >
                New Quiz
              </button>
            </div>

            {formatBreakdown.length > 0 && (
              <div className="quiz-breakdown-strip">
                {formatBreakdown.map((b) => (
                  <span key={b.type} className="pill-subtle mono-num">
                    {b.type.replace('_', ' ')}: {b.correct}/{b.total}
                  </span>
                ))}
              </div>
            )}

            {result.results.map((r, idx) => (
              <div key={r.question_id} className={`quiz-res-item ${r.is_correct ? 'ok' : 'bad'}`}>
                <div className="quiz-res-head">
                  {r.is_correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                  <strong>Q{idx + 1}: {r.prompt}</strong>
                  <span className="pill-subtle">
                    {r.is_correct ? 'Correct' : 'Incorrect'} ·{' '}
                    {r.scoring_method === 'deterministic' ? 'Deterministic' : 'AI-Assisted Scoring'}
                  </span>
                </div>
                <p>
                  <strong>Your answer:</strong> {r.student_answer || '(blank)'} ·{' '}
                  <strong>Reference:</strong> {r.correct_answer}
                </p>
                {r.explanation && <p className="muted-sm">{r.explanation}</p>}
                {r.feedback && <p className="muted-sm quiz-res-feedback">{r.feedback}</p>}
                {r.citations?.length > 0 && (
                  <div className="citation-chips-row">
                    {r.citations.map((cit, cIdx) => (
                      <button
                        key={`${r.question_id}-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                        type="button"
                        className="citation-chip"
                        onClick={() => setActiveCitation(cit)}
                      >
                        [{cit.citation_number}] {cit.filename} · {cit.location_label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {activeCitation && (
              <div className="rec-source-drawer">
                <SourceCard citation={activeCitation} onClose={() => setActiveCitation(null)} />
              </div>
            )}
          </div>
        )}

        {attempts.length > 0 && (
          <div className="attempts-card">
            <h2>Recent Quiz Attempts</h2>
            <div className="attempts-list">
              {attempts.slice(0, 6).map((a) => (
                <div key={a.attempt_id} className="attempt-row">
                  <span>
                    {a.topic}
                    {a.difficulty ? ` (${a.difficulty})` : ''}
                  </span>
                  <strong>{a.score_pct}% ({a.correct_count}/{a.total_count})</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
