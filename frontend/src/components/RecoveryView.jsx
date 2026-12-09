import React, { useEffect, useState } from 'react';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  GraduationCap,
  Loader2,
  Square,
} from 'lucide-react';
import {
  createRecoveryPlan,
  fetchRecoverySessions,
  updateRecoveryProgress,
} from '../api';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';
import LayeredIllustration from './retro/LayeredIllustration';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { AnimatedLine, MotionNumber, MotionText, ParticleBurst } from './motion/MotionEngine';
import GenerationConfig, { loadStudioPrefs, saveStudioPrefs, validateStrictQuantity } from './studio/GenerationConfig';
import ProgressRing from './spatial/ProgressRing';

const DURATION_OPTIONS = [
  { minutes: 5, label: '5 min', sub: 'Quick recap' },
  { minutes: 15, label: '15 min', sub: 'Crash course' },
  { minutes: 30, label: '30 min', sub: 'Guided recovery' },
  { minutes: 60, label: '60 min', sub: 'Deep session' },
  { minutes: 90, label: '90 min', sub: 'Extended lab' },
  { minutes: 120, label: '120 min', sub: 'Full mastery' },
];

export default function RecoveryView({ activeDoc, documents, modelId }) {
  const saved = React.useMemo(
    () =>
      loadStudioPrefs('recovery', {
        durationMinutes: 15,
        knowledgeLevel: 'beginner',
        language: 'en',
        depth: 'balanced',
        practiceCount: 3,
        difficulty: 'intermediate',
      }),
    []
  );
  const [topic, setTopic] = useState('Lab 2 Data Cleaning & Submission');
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [knowledgeLevel, setKnowledgeLevel] = useState(saved.knowledgeLevel);
  const [durationMinutes, setDurationMinutes] = useState(saved.durationMinutes);
  const [durationDraft, setDurationDraft] = useState(String(saved.durationMinutes));
  const [language, setLanguage] = useState(saved.language);
  const [depth, setDepth] = useState(saved.depth);
  const [practiceCount, setPracticeCount] = useState(saved.practiceCount);
  const [difficulty, setDifficulty] = useState(saved.difficulty);
  const [objective, setObjective] = useState(
    'Catch up on missed workshop concepts and complete all required deliverables.'
  );
  const [examDate, setExamDate] = useState(() => {
    try {
      return window.localStorage.getItem('workshop_omega_exam_date') || '';
    } catch {
      return '';
    }
  });
  const [dailyHoursGoal, setDailyHoursGoal] = useState(1.5);
  const [sessions, setSessions] = useState([]);

  const examCountdown = React.useMemo(() => {
    if (!examDate) return null;
    const target = new Date(`${examDate}T23:59:59`);
    if (Number.isNaN(target.getTime())) return null;
    const diffDays = Math.max(0, Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
    const totalStudyHours = Number((diffDays * dailyHoursGoal).toFixed(1));
    const sessionsPerWeek = Math.min(7, Math.max(1, diffDays));
    return { diffDays, totalStudyHours, sessionsPerWeek };
  }, [dailyHoursGoal, examDate]);
  const [activeSession, setActiveSession] = useState(null);
  const [activeCitation, setActiveCitation] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [updatingStepId, setUpdatingStepId] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    saveStudioPrefs('recovery', {
      durationMinutes,
      knowledgeLevel,
      language,
      depth,
      practiceCount,
      difficulty,
    });
  }, [durationMinutes, knowledgeLevel, language, depth, practiceCount, difficulty]);

  useEffect(() => {
    let active = true;
    fetchRecoverySessions()
      .then((list) => {
        if (!active) return;
        setSessions(list);
        if (list.length > 0) {
          setActiveSession((prev) => prev || list[0]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const valid = new Set(documents.map((d) => d.doc_id));
    setSelectedDocIds((prev) => (prev.some((id) => !valid.has(id)) ? prev.filter((id) => valid.has(id)) : prev));
  }, [documents]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!activeDoc && documents.length === 0) return;
    if (!topic.trim()) {
      setError('Enter a workshop topic to build your recovery roadmap.');
      return;
    }
    const minsCheck = validateStrictQuantity(durationDraft, 5, 180, 'minutes');
    if (!minsCheck.valid) {
      setError(minsCheck.error);
      return;
    }
    const targetMinutes = minsCheck.value;
    setDurationMinutes(targetMinutes);
    setIsGenerating(true);
    setError(null);
    try {
      const docIds =
        selectedDocIds.length > 0
          ? selectedDocIds
          : activeDoc
            ? [activeDoc.doc_id]
            : [documents[0].doc_id];

      const isBaseline =
        [5, 15, 30, 60].includes(targetMinutes) &&
        depth === 'balanced' &&
        Number(practiceCount) === 3 &&
        difficulty === 'intermediate';

      const plan = await createRecoveryPlan(
        isBaseline
          ? {
              topic,
              doc_ids: docIds,
              knowledge_level: knowledgeLevel,
              duration_minutes: targetMinutes,
              language,
              objective,
              model: modelId || undefined,
            }
          : {
              topic,
              doc_ids: docIds,
              knowledge_level: knowledgeLevel,
              duration_minutes: targetMinutes,
              depth,
              practice_count: Number(practiceCount),
              difficulty,
              language,
              objective,
              model: modelId || undefined,
            }
      );
      setActiveSession(plan);
      setSessions((prev) => [plan, ...prev]);
      setActiveCitation(null);
    } catch (err) {
      setError(err.message || 'Could not generate recovery plan.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleStep = async (stepId) => {
    if (!activeSession || updatingStepId) return;
    setUpdatingStepId(stepId);
    const current = activeSession.completed_steps || [];
    const next = current.includes(stepId)
      ? current.filter((id) => id !== stepId)
      : [...current, stepId];
    try {
      const updated = await updateRecoveryProgress(activeSession.session_id, next);
      setActiveSession(updated);
      setSessions((prev) => prev.map((s) => (s.session_id === updated.session_id ? updated : s)));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingStepId(null);
    }
  };

  const toggleDoc = (docId) => {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const doneCount = activeSession?.completed_steps?.length || 0;
  const totalCount = activeSession?.steps?.length || 0;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
  const completedIds = activeSession?.completed_steps || [];
  const nextPendingStepId =
    (activeSession?.steps || []).find((s) => !completedIds.includes(s.step_id))?.step_id || null;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Missed Workshop"
          titleAccent="Recovery"
          description="Turn missed session notes into a milestone roadmap scaled to your study schedule."
          illustration="recovery"
          compact={Boolean(activeSession)}
        />

        <form className="studio-form-card" onSubmit={handleGenerate} noValidate>
          <div className="form-grid-2">
            <div>
              <label className="field-label" htmlFor="rec-topic">Missed Workshop Topic</label>
              <input
                id="rec-topic"
                type="text"
                className="text-input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="field-label" htmlFor="rec-objective">Learning Objective</label>
              <input
                id="rec-objective"
                type="text"
                className="text-input"
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
              />
            </div>
          </div>

          <div className="bento-config-row">
            <div className="config-group">
              <span className="field-label">Available Time</span>
              <div className="duration-cards-grid">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.minutes}
                    type="button"
                    className={`choice-tile-btn ${Number(durationMinutes) === opt.minutes ? 'selected' : ''}`}
                    aria-pressed={Number(durationMinutes) === opt.minutes}
                    onClick={() => {
                      setDurationMinutes(opt.minutes);
                      setDurationDraft(String(opt.minutes));
                    }}
                  >
                    <strong>{opt.label}</strong>
                    <small>{opt.sub}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="config-group-narrow">
              <div>
                <label className="field-label" htmlFor="rec-level">Prior Knowledge Level</label>
                <select
                  id="rec-level"
                  className="text-input"
                  value={knowledgeLevel}
                  onChange={(e) => setKnowledgeLevel(e.target.value)}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
              <div>
                <label className="field-label" htmlFor="rec-lang">Language</label>
                <select
                  id="rec-lang"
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
          </div>

          <GenerationConfig
            quantity={{
              id: 'rec-custom-mins',
              label: 'Custom Session Minutes',
              value: durationMinutes,
              draftValue: durationDraft,
              min: 5,
              max: 180,
              batchSize: 60,
              presets: [5, 15, 30, 60, 90, 120],
              unitLabel: 'min',
              onChange: (v) => {
                setDurationMinutes(v);
                setDurationDraft(String(v));
              },
              onDraftChange: (raw) => {
                setDurationDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 180) {
                  setDurationMinutes(parsed);
                }
              },
            }}
            selectFields={[
              {
                id: 'rec-depth',
                label: 'Roadmap Depth',
                value: depth,
                onChange: setDepth,
                options: [
                  { value: 'quick_review', label: 'Quick Review' },
                  { value: 'balanced', label: 'Balanced Practice' },
                  { value: 'deep_mastery', label: 'Deep Mastery' },
                ],
              },
              {
                id: 'rec-practice-cnt',
                label: 'Practice Exercises',
                value: practiceCount,
                valueAsNumber: true,
                onChange: setPracticeCount,
                options: [
                  { value: 1, label: '1 Exercise' },
                  { value: 3, label: '3 Exercises' },
                  { value: 6, label: '6 Exercises' },
                  { value: 10, label: '10 Exercises' },
                ],
              },
              {
                id: 'rec-difficulty',
                label: 'Challenge Level',
                value: difficulty,
                onChange: setDifficulty,
                options: [
                  { value: 'easy', label: 'Easy' },
                  { value: 'intermediate', label: 'Balanced' },
                  { value: 'hard', label: 'Challenging' },
                  { value: 'mixed', label: 'Progressive Mixed' },
                ],
              },
            ]}
          />

          {documents.length > 0 && (
            <div className="doc-selector-row">
              <span className="field-label">Source Handouts:</span>
              {documents.map((d) => (
                <button
                  key={d.doc_id}
                  type="button"
                  className={`doc-scope-pill ${
                    (selectedDocIds.length ? selectedDocIds.includes(d.doc_id) : activeDoc?.doc_id === d.doc_id)
                      ? 'selected'
                      : ''
                  }`}
                  onClick={() => toggleDoc(d.doc_id)}
                >
                  {d.filename}
                </button>
              ))}
            </div>
          )}

          {error && <div className="inline-alert-error">{error}</div>}

          <div className="omega-exam-planner-row" data-testid="recovery-exam-planner">
            <div className="form-grid-2">
              <div>
                <label className="field-label" htmlFor="rec-exam-date">
                  <CalendarDays size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                  Target Exam / Deadline Date
                </label>
                <input
                  id="rec-exam-date"
                  type="date"
                  className="text-input"
                  value={examDate}
                  onChange={(e) => {
                    setExamDate(e.target.value);
                    try {
                      window.localStorage.setItem('workshop_omega_exam_date', e.target.value);
                    } catch {
                      // Ignore storage failures
                    }
                  }}
                />
              </div>
              <div>
                <label className="field-label" htmlFor="rec-daily-hours">Daily Study Target (hours)</label>
                <select
                  id="rec-daily-hours"
                  className="text-input"
                  value={dailyHoursGoal}
                  onChange={(e) => setDailyHoursGoal(Number(e.target.value))}
                >
                  <option value={0.5}>0.5 hr / day (Light)</option>
                  <option value={1}>1.0 hr / day (Steady)</option>
                  <option value={1.5}>1.5 hrs / day (Balanced)</option>
                  <option value={2}>2.0 hrs / day (Exam Sprint)</option>
                  <option value={3}>3.0 hrs / day (Intensive)</option>
                </select>
              </div>
            </div>
            {examCountdown && (
              <div className="exam-countdown-banner">
                <strong>
                  {examCountdown.diffDays === 0 ? 'Exam Day Today!' : `${examCountdown.diffDays} days remaining`}
                </strong>
                <span>
                  Suggested pace: {Math.round(dailyHoursGoal * 60)} min/day ({examCountdown.totalStudyHours} total planned study hours before deadline).
                </span>
              </div>
            )}
          </div>

          <div className="form-footer-row">
            <LiquidWaveButton
              type="submit"
              disabled={isGenerating || (!activeDoc && documents.length === 0)}
              loading={isGenerating}
              initialLabel="Generate Recovery Plan"
              hoverLabel="Start Recovery"
              loadingLabel="Building Grounded Plan…"
              icon={<GraduationCap size={15} />}
            />
            {!activeDoc && documents.length === 0 && (
              <span className="muted-sm">Upload a handout first to generate a recovery plan.</span>
            )}
          </div>
        </form>

        <div className="recovery-layout">
          {sessions.length > 0 && (
            <aside className="sessions-rail">
              <h2>Saved Roadmaps</h2>
              {sessions.map((s) => {
                const sDone = s.completed_steps?.length || 0;
                const sTotal = s.steps?.length || 0;
                return (
                  <button
                    key={s.session_id}
                    type="button"
                    className={`session-item ${activeSession?.session_id === s.session_id ? 'active' : ''}`}
                    onClick={() => {
                      setActiveSession(s);
                      setActiveCitation(null);
                    }}
                  >
                    <strong>{s.topic}</strong>
                    <span>
                      <Clock size={12} /> {s.duration_minutes}m · {sDone}/{sTotal} done
                    </span>
                  </button>
                );
              })}
            </aside>
          )}

          <div className="recovery-main">
            {activeSession ? (
              <div className="recovery-plan-card">
                <div className="recovery-plan-header">
                  <div>
                    <span className="pill-subtle">
                      {activeSession.duration_minutes} min · {activeSession.knowledge_level} ·{' '}
                      {(activeSession.filenames || []).join(', ')}
                    </span>
                    <h2>{activeSession.topic}</h2>
                    <p className="muted-sm">{activeSession.objective}</p>
                  </div>
                  <ProgressRing
                    percentage={pct}
                    size={76}
                    strokeWidth={8}
                    strokeColor="#FF7918"
                    label="Recovery progress"
                    sublabel={`${doneCount}/${totalCount} steps`}
                  />
                </div>

                <div className="continue-bar-track">
                  <div className="continue-bar-fill" style={{ width: `${pct}%` }} />
                </div>

                {totalCount > 0 && pct === 100 && (
                  <div className="recovery-complete-banner motion-card-pop" role="status" style={{ position: 'relative' }}>
                    <ParticleBurst
                      active
                      triggerKey={`rec-complete-${activeSession.session_id}-${doneCount}`}
                    />
                    <LayeredIllustration variant="recovery" compact />
                    <div>
                      <strong>
                        <Award size={15} /> All {totalCount} milestones completed
                      </strong>
                      <p>You finished every step in your {activeSession.topic} recovery plan. Test recall next in Quiz Lab or Flashcards.</p>
                    </div>
                  </div>
                )}

                <div className="rec-summary-grid">
                  {activeSession.prerequisites?.length > 0 && (
                    <div className="rec-info-box">
                      <h3>Prerequisites</h3>
                      <ul>
                        {activeSession.prerequisites.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  {activeSession.essential_topics?.length > 0 && (
                    <div className="rec-info-box">
                      <h3>Essential Topics</h3>
                      <ul>
                        {activeSession.essential_topics.map((t, i) => <li key={i}>{t}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="roadmap-timeline">
                  <AnimatedLine
                    d="M 12 4 L 12 96"
                    viewBox="0 0 24 100"
                    stroke="var(--brand-orange, #F97316)"
                    strokeWidth={2}
                    durationMs={560}
                    className="roadmap-spine-svg"
                  />
                  {activeSession.steps.map((step, idx) => {
                    const isDone = completedIds.includes(step.step_id);
                    const isCurrent = !isDone && step.step_id === nextPendingStepId;
                    const stepStatus = isDone ? 'completed' : isCurrent ? 'current' : 'upcoming';
                    return (
                      <div
                        key={step.step_id}
                        style={{ '--motion-stagger-i': Math.min(idx, 6) }}
                        className={`rec-step-card motion-card-pop step-${stepStatus} ${isDone ? 'done' : ''}`}
                      >
                        <div className="rec-step-head">
                          <span className={`roadmap-node-num state-${stepStatus}`}>
                            {isDone ? <CheckCircle2 size={15} /> : idx + 1}
                          </span>
                          <button
                            type="button"
                            className="step-check-btn"
                            onClick={() => handleToggleStep(step.step_id)}
                            disabled={updatingStepId === step.step_id}
                            aria-label={`Mark ${step.title} complete`}
                          >
                            {isDone ? <CheckSquare size={18} /> : <Square size={18} />}
                          </button>
                          <div className="rec-step-title-col">
                            <div className="rec-step-badges">
                              <span className="pill-subtle">{step.category}</span>
                              {step.estimated_minutes && (
                                <span className="pill-subtle">{step.estimated_minutes} min</span>
                              )}
                              <span className="step-state-label">
                                {isDone ? 'Completed' : isCurrent ? 'Current step' : 'Upcoming'}
                              </span>
                            </div>
                            <h3>
                              <MotionText variant="mask" delayMs={Math.min(idx, 5) * 45}>
                                {step.title}
                              </MotionText>
                            </h3>
                          </div>
                        </div>

                        <div className="rec-step-prose" lang={language}>
                          <MarkdownRenderer text={step.explanation} />
                        </div>

                        {step.practical_example && (
                          <div className="rec-subblock">
                            <strong>Practical Example:</strong>
                            <MarkdownRenderer text={step.practical_example} />
                          </div>
                        )}
                        {step.exercise && (
                          <div className="rec-subblock">
                            <strong>Guided Exercise:</strong>
                            <MarkdownRenderer text={step.exercise} />
                          </div>
                        )}
                        {step.checkpoint_question && (
                          <div className="rec-subblock">
                            <strong>Checkpoint:</strong>
                            <MarkdownRenderer text={step.checkpoint_question} />
                          </div>
                        )}

                        {step.citations && step.citations.length > 0 && (
                          <div className="citation-chips-row">
                            <span className="sources-label">Sources:</span>
                            {step.citations.map((cit, cIdx) => (
                              <button
                                key={`${step.step_id}-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                                type="button"
                                className={`citation-chip ${
                                  activeCitation?.passage_id === cit.passage_id &&
                                  (activeCitation?.doc_id || '') === (cit.doc_id || '')
                                    ? 'selected'
                                    : ''
                                }`}
                                onClick={() => setActiveCitation(cit)}
                              >
                                [{cit.citation_number}] {cit.filename} · {cit.location_label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {activeCitation && (
                  <div className="rec-source-drawer">
                    <SourceCard citation={activeCitation} onClose={() => setActiveCitation(null)} />
                  </div>
                )}

                <div className="rec-footer-grid">
                  {activeSession.final_assessment_prompt && (
                    <div className="rec-info-box">
                      <h3>Final Assessment</h3>
                      <p>{activeSession.final_assessment_prompt}</p>
                    </div>
                  )}
                  {activeSession.revision_topics?.length > 0 && (
                    <div className="rec-info-box">
                      <h3>Recommended Revision Topics</h3>
                      <ul>
                        {activeSession.revision_topics.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-bento-card">
                <div className="docs-drop-art">
                  <LayeredIllustration variant="recovery" compact />
                </div>
                <h2>No recovery roadmap active</h2>
                <p>Configure your missed topic above to build a structured catch-up plan verified against your notes.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
