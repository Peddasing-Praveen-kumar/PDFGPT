import React, { useEffect, useState } from 'react';
import {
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
import SourceCard from './SourceCard';

export default function RecoveryView({ activeDoc, documents }) {
  const [topic, setTopic] = useState('Lab 2 Data Cleaning & Submission');
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [knowledgeLevel, setKnowledgeLevel] = useState('beginner');
  const [durationMinutes, setDurationMinutes] = useState(15);
  const [language, setLanguage] = useState('en');
  const [objective, setObjective] = useState(
    'Catch up on missed workshop concepts and complete all required deliverables.'
  );
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [activeCitation, setActiveCitation] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [updatingStepId, setUpdatingStepId] = useState(null);
  const [error, setError] = useState(null);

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

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!activeDoc && documents.length === 0) return;
    setIsGenerating(true);
    setError(null);
    try {
      const docIds =
        selectedDocIds.length > 0
          ? selectedDocIds
          : activeDoc
            ? [activeDoc.doc_id]
            : [documents[0].doc_id];

      const plan = await createRecoveryPlan({
        topic,
        doc_ids: docIds,
        knowledge_level: knowledgeLevel,
        duration_minutes: Number(durationMinutes),
        language,
        objective,
      });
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

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-head">
          <div>
            <h2>Missed Workshop Recovery</h2>
            <p className="muted-sm">
              Generate a structured, document-grounded catch-up plan tailored to your missed topic and schedule.
            </p>
          </div>
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-grid-3">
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
              <label className="field-label" htmlFor="rec-duration">Available Time</label>
              <select
                id="rec-duration"
                className="text-input"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
              >
                <option value={5}>5-minute quick recap</option>
                <option value={15}>15-minute crash course</option>
                <option value={30}>30-minute guided recovery</option>
                <option value={60}>60-minute detailed session</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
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

          <div className="form-footer-row">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isGenerating || (!activeDoc && documents.length === 0)}
            >
              {isGenerating ? <Loader2 size={15} className="spin" /> : <GraduationCap size={15} />}
              <span>{isGenerating ? 'Building Grounded Plan…' : 'Generate Recovery Plan'}</span>
            </button>
            {!activeDoc && documents.length === 0 && (
              <span className="muted-sm">Upload a handout first to generate a recovery plan.</span>
            )}
          </div>
        </form>

        <div className="recovery-layout">
          {sessions.length > 0 && (
            <aside className="sessions-rail">
              <h4>Saved Recovery Sessions</h4>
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
                    <h3>{activeSession.topic}</h3>
                    <p className="muted-sm">{activeSession.objective}</p>
                  </div>
                  <div className="progress-circle-label">
                    <strong>{pct}%</strong>
                    <span>{doneCount}/{totalCount} steps</span>
                  </div>
                </div>

                <div className="continue-bar-track">
                  <div className="continue-bar-fill" style={{ width: `${pct}%` }} />
                </div>

                <div className="rec-summary-grid">
                  {activeSession.prerequisites?.length > 0 && (
                    <div className="rec-info-box">
                      <h4>Prerequisites</h4>
                      <ul>
                        {activeSession.prerequisites.map((p, i) => <li key={i}>{p}</li>)}
                      </ul>
                    </div>
                  )}
                  {activeSession.essential_topics?.length > 0 && (
                    <div className="rec-info-box">
                      <h4>Essential Topics</h4>
                      <ul>
                        {activeSession.essential_topics.map((t, i) => <li key={i}>{t}</li>)}
                      </ul>
                    </div>
                  )}
                </div>

                <div className="rec-steps-list">
                  {activeSession.steps.map((step) => {
                    const isDone = (activeSession.completed_steps || []).includes(step.step_id);
                    return (
                      <div key={step.step_id} className={`rec-step-card ${isDone ? 'done' : ''}`}>
                        <div className="rec-step-head">
                          <button
                            type="button"
                            className="step-check-btn"
                            onClick={() => handleToggleStep(step.step_id)}
                            disabled={updatingStepId === step.step_id}
                            aria-label={`Mark ${step.title} complete`}
                          >
                            {isDone ? <CheckSquare size={18} /> : <Square size={18} />}
                          </button>
                          <div>
                            <span className="pill-subtle">{step.category}</span>
                            <h4>{step.title}</h4>
                          </div>
                        </div>

                        <p>{step.explanation}</p>
                        {step.practical_example && (
                          <div className="rec-subblock">
                            <strong>Practical Example:</strong> {step.practical_example}
                          </div>
                        )}
                        {step.exercise && (
                          <div className="rec-subblock">
                            <strong>Guided Exercise:</strong> {step.exercise}
                          </div>
                        )}
                        {step.checkpoint_question && (
                          <div className="rec-subblock">
                            <strong>Checkpoint:</strong> {step.checkpoint_question}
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
                      <h4>Final Assessment</h4>
                      <p>{activeSession.final_assessment_prompt}</p>
                    </div>
                  )}
                  {activeSession.revision_topics?.length > 0 && (
                    <div className="rec-info-box">
                      <h4>Recommended Revision Topics</h4>
                      <ul>
                        {activeSession.revision_topics.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="empty-card">
                <p>Configure a missed topic above to build your verified workshop recovery plan.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
