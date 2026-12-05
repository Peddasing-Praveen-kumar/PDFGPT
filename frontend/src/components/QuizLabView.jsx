import React, { useEffect, useState } from 'react';
import { BrainCircuit, CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { fetchQuizAttempts, generateQuiz, submitQuiz } from '../api';
import SourceCard from './SourceCard';
import { QuizTrophyIllustration } from './bento/Illustrations';

export default function QuizLabView({ activeDoc, documents, modelId }) {
  const [topic, setTopic] = useState('Workshop Lab Exercises & Rules');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [questionCount, setQuestionCount] = useState(4);
  const [language, setLanguage] = useState('en');
  const [questionTypes, setQuestionTypes] = useState(['mcq', 'true_false', 'short_answer']);

  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchQuizAttempts()
      .then((list) => {
        if (active) setAttempts(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const toggleType = (t) => {
    setQuestionTypes((prev) =>
      prev.includes(t)
        ? prev.length > 1
          ? prev.filter((x) => x !== t)
          : prev
        : [...prev, t]
    );
  };

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    setAnswers({});
    setActiveCitation(null);
    try {
      const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);
      const created = await generateQuiz({
        topic,
        doc_ids: docIds,
        question_count: Number(questionCount),
        difficulty,
        question_types: questionTypes,
        language,
        model: modelId || undefined,
      });
      setQuiz(created);
    } catch (err) {
      setError(err.message || 'Could not generate quiz.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!quiz) return;
    setSubmitting(true);
    setError(null);
    try {
      const scored = await submitQuiz({ quiz_id: quiz.quiz_id, answers, model: modelId || undefined });
      setResult(scored);
      setAttempts((prev) => [scored, ...prev]);
    } catch (err) {
      setError(err.message || 'Could not score quiz.');
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = quiz
    ? quiz.questions.filter((q) => String(answers[q.question_id] || '').trim().length > 0).length
    : 0;
  const ringRadius = 34;
  const ringCirc = 2 * Math.PI * ringRadius;
  const scoreStroke = result ? (result.score_pct / 100) * ringCirc : 0;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header accent-banner-orange">
          <div>
            <span className="page-kicker">Interactive Assessment Studio</span>
            <h1>Smart Quiz Lab</h1>
            <p className="muted-sm">
              Practice with note-grounded questions. Reference answers stay locked until submission, with deterministic MCQ grading and verified citations.
            </p>
          </div>
          <QuizTrophyIllustration className="page-banner-art" />
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-grid-3">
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

            <div>
              <label className="field-label" htmlFor="quiz-diff">Difficulty</label>
              <select
                id="quiz-diff"
                className="text-input"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label className="field-label" htmlFor="quiz-count">Questions</label>
              <select
                id="quiz-count"
                className="text-input"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
              >
                <option value={3}>3 Questions</option>
                <option value={4}>4 Questions</option>
                <option value={6}>6 Questions</option>
                <option value={8}>8 Questions</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="doc-selector-row">
              <span className="field-label">Types:</span>
              {[
                ['mcq', 'MCQ'],
                ['true_false', 'True / False'],
                ['short_answer', 'Short Answer'],
                ['scenario', 'Scenario'],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`doc-scope-pill ${questionTypes.includes(id) ? 'selected' : ''}`}
                  aria-pressed={questionTypes.includes(id)}
                  onClick={() => toggleType(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <label className="field-label" htmlFor="quiz-lang">Language</label>
              <select
                id="quiz-lang"
                className="text-input"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                <option value="en">English</option>
                <option value="te">Telugu</option>
                <option value="hi">Hindi</option>
              </select>
            </div>
          </div>

          {error && <div className="inline-alert-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || (!activeDoc && documents.length === 0)}
          >
            {loading ? <Loader2 size={15} className="spin" /> : <BrainCircuit size={15} />}
            <span>{loading ? 'Generating Grounded Quiz…' : 'Generate Quiz'}</span>
          </button>
        </form>

        {quiz && !result && (
          <form className="quiz-runner-card" onSubmit={handleSubmit}>
            <div className="quiz-runner-head">
              <div>
                <h2>
                  {quiz.topic} ({quiz.questions.length} questions)
                </h2>
                <span className="muted-sm">
                  Answered {answeredCount} of {quiz.questions.length}
                </span>
              </div>
              <div className="quiz-progress-track" aria-hidden="true">
                <div
                  className="quiz-progress-fill"
                  style={{
                    width: `${quiz.questions.length ? Math.round((answeredCount / quiz.questions.length) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>

            {quiz.questions.map((q, idx) => (
              <div key={q.question_id} className="quiz-q-card">
                <div className="quiz-q-meta">
                  <span className="pill-subtle">Question {idx + 1}/{quiz.questions.length}</span>
                  <span className="pill-subtle">{q.question_type.replace('_', ' ')}</span>
                  <span className="pill-subtle">{q.difficulty}</span>
                </div>
                <p className="quiz-q-prompt">{q.prompt}</p>

                {q.options && q.options.length > 0 ? (
                  <div className="quiz-options">
                    {q.options.map((opt) => (
                      <label
                        key={opt}
                        className={`quiz-option-item ${answers[q.question_id] === opt ? 'selected' : ''}`}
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
                ) : (
                  <textarea
                    rows={2}
                    className="textarea-input"
                    placeholder="Write your concise answer..."
                    value={answers[q.question_id] || ''}
                    onChange={(e) =>
                      setAnswers((prev) => ({ ...prev, [q.question_id]: e.target.value }))
                    }
                  />
                )}
              </div>
            ))}

            <button type="submit" className="btn btn-primary" disabled={submitting || quiz.questions.length === 0}>
              {submitting ? 'Grading…' : 'Submit Quiz Answers'}
            </button>
          </form>
        )}

        {result && (
          <div className="quiz-results-card">
            <div className="quiz-score-banner">
              <div className="quiz-score-ring-wrap">
                <svg viewBox="0 0 88 88" className="quiz-score-svg" aria-hidden="true">
                  <circle cx="44" cy="44" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="8" />
                  <circle
                    cx="44"
                    cy="44"
                    r={ringRadius}
                    fill="none"
                    stroke="#F78D2D"
                    strokeWidth="8"
                    strokeDasharray={`${scoreStroke} ${ringCirc}`}
                    strokeLinecap="round"
                    transform="rotate(-90 44 44)"
                  />
                </svg>
                <div className="quiz-score-copy">
                  <h2>Quiz Result: {result.score_pct}%</h2>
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
                  setActiveCitation(null);
                }}
              >
                New Quiz
              </button>
            </div>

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
                <p className="muted-sm">{r.explanation} ({r.feedback})</p>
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
