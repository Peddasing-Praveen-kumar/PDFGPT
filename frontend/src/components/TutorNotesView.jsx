import React, { useEffect, useState } from 'react';
import {
  BookMarked,
  Download,
  GraduationCap,
  Loader2,
  Printer,
  Trophy,
} from 'lucide-react';
import {
  askTutor,
  generateStudyNotes,
  runExamCoach,
} from '../api';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { GlassButton } from './retro/LiquidGlass';
import GenerationConfig from './studio/GenerationConfig';

const ALLOWED_TUTOR_TABS = new Set(['tutor', 'notes', 'exam']);

export default function TutorNotesView({ activeDoc, documents, defaultTab = 'tutor', modelId }) {
  const safeInitialTab = ALLOWED_TUTOR_TABS.has(defaultTab) ? defaultTab : 'tutor';
  const [subTab, setSubTab] = useState(safeInitialTab);

  useEffect(() => {
    if (defaultTab) {
      setSubTab(ALLOWED_TUTOR_TABS.has(defaultTab) ? defaultTab : 'tutor');
    }
  }, [defaultTab]);

  // AI Tutor state
  const [tutorQuestion, setTutorQuestion] = useState('');
  const [tutorMode, setTutorMode] = useState('beginner');
  const [tutorLang, setTutorLang] = useState('en');
  const [tutorExamples, setTutorExamples] = useState(1);
  const [tutorPractice, setTutorPractice] = useState(0);
  const [tutorTurns, setTutorTurns] = useState([]);
  const [tutorLoading, setTutorLoading] = useState(false);

  // Study Notes state
  const [notesTopic, setNotesTopic] = useState('Complete Workshop Revision Guide');
  const [notesLang, setNotesLang] = useState('en');
  const [notesDetail, setNotesDetail] = useState('standard');
  const [notesFormat, setNotesFormat] = useState('structured');
  const [includeExamples, setIncludeExamples] = useState(true);
  const [includeGlossary, setIncludeGlossary] = useState(true);
  const [notesFocusRaw, setNotesFocusRaw] = useState('');
  const [studyNotes, setStudyNotes] = useState(null);
  const [notesLoading, setNotesLoading] = useState(false);

  const [activeCitation, setActiveCitation] = useState(null);
  const [error, setError] = useState(null);

  // Exam Coach state
  const [examTopic, setExamTopic] = useState('Core Workshop Concepts & Viva');
  const [examMode, setExamMode] = useState('five_mark');
  const [examQuestionPrompt, setExamQuestionPrompt] = useState('');
  const [examStudentAnswer, setExamStudentAnswer] = useState('');
  const [examResult, setExamResult] = useState(null);
  const [examLoading, setExamLoading] = useState(false);

  const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);

  const handleRunExamCoach = async (e) => {
    e.preventDefault();
    if (!examTopic.trim()) return;
    setExamLoading(true);
    setError(null);
    try {
      const res = await runExamCoach({
        topic: examTopic.trim(),
        doc_ids: docIds,
        coach_mode: examMode,
        question_prompt: examQuestionPrompt,
        student_answer: examStudentAnswer,
        language: tutorLang,
        model: modelId || undefined,
      });
      setExamResult(res);
    } catch (err) {
      setError(err.message || 'Could not generate exam coach response.');
    } finally {
      setExamLoading(false);
    }
  };

  const handleAskTutor = async (e) => {
    e.preventDefault();
    if (!tutorQuestion.trim()) return;
    const q = tutorQuestion.trim();
    setTutorQuestion('');
    setTutorLoading(true);
    setError(null);
    const history = tutorTurns.map((t) => ({ role: t.role, content: t.content }));
    setTutorTurns((prev) => [...prev, { role: 'user', content: q }]);

    try {
      const isBaselineTutor =
        ['beginner', 'intermediate', 'advanced', 'socratic', 'code'].includes(tutorMode) &&
        Number(tutorExamples) === 1 &&
        Number(tutorPractice) === 0;
      const res = await askTutor(
        isBaselineTutor
          ? {
              question: q,
              mode: tutorMode,
              language: tutorLang,
              doc_ids: docIds,
              history,
              model: modelId || undefined,
            }
          : {
              question: q,
              mode: tutorMode,
              language: tutorLang,
              example_count: Number(tutorExamples),
              practice_count: Number(tutorPractice),
              doc_ids: docIds,
              history,
              model: modelId || undefined,
            }
      );
      setTutorTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          citations: res.citations || [],
          supplementaryNote: res.supplementary_note,
          mode: res.mode,
        },
      ]);
    } catch (err) {
      setError(err.message || 'AI Tutor request failed.');
    } finally {
      setTutorLoading(false);
    }
  };

  const handleGenerateNotes = async (e) => {
    e.preventDefault();
    setNotesLoading(true);
    setError(null);
    try {
      const focusSections = notesFocusRaw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const isBaselineNotes =
        notesDetail === 'standard' &&
        notesFormat === 'structured' &&
        includeExamples &&
        includeGlossary &&
        focusSections.length === 0;
      const res = await generateStudyNotes(
        isBaselineNotes
          ? {
              topic: notesTopic,
              doc_ids: docIds,
              language: notesLang,
              model: modelId || undefined,
            }
          : {
              topic: notesTopic,
              doc_ids: docIds,
              language: notesLang,
              detail_level: notesDetail,
              format_style: notesFormat,
              include_examples: includeExamples,
              include_glossary: includeGlossary,
              focus_sections: focusSections,
              model: modelId || undefined,
            }
      );
      setStudyNotes(res);
    } catch (err) {
      setError(err.message || 'Could not generate study notes.');
    } finally {
      setNotesLoading(false);
    }
  };

  const handleExportTxt = () => {
    if (!studyNotes) return;
    const lines = [
      `# ${studyNotes.topic}`,
      `Sources: ${(studyNotes.filenames || []).join(', ')}`,
      '',
      '## One-Page Summary',
      studyNotes.one_page_summary,
      '',
      '## Topic Explanations',
      ...studyNotes.topic_explanations.map((t) => `- ${t.heading}: ${t.summary}`),
      '',
      '## Definitions',
      ...studyNotes.definitions.map((d) => `- ${d.term}: ${d.definition}`),
      '',
      '## FAQs',
      ...studyNotes.faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${studyNotes.topic.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary={subTab === 'exam' ? 'Exam Coach &' : 'AI Tutor &'}
          titleAccent={subTab === 'exam' ? 'Viva Evaluator' : 'Smart Study Notes'}
          description="Step-by-step tutoring, rubric evaluation, and printable revision sheets."
          illustration={subTab === 'notes' ? 'notes' : 'tutor'}
          compact={Boolean(tutorTurns.length || studyNotes || examResult)}
        />
        <div className="preview-toggle header-tab-toggle retro-subtab-bar">
          <button
            type="button"
            className={`chip-toggle ${subTab === 'tutor' ? 'active' : ''}`}
            onClick={() => setSubTab('tutor')}
          >
            AI Tutor
          </button>
          <button
            type="button"
            className={`chip-toggle ${subTab === 'notes' ? 'active' : ''}`}
            onClick={() => setSubTab('notes')}
          >
            Smart Study Notes
          </button>
          <button
            type="button"
            className={`chip-toggle ${subTab === 'exam' ? 'active' : ''}`}
            onClick={() => setSubTab('exam')}
            data-testid="tab-exam-coach"
          >
            <Trophy size={13} /> Exam Coach
          </button>
        </div>

        {error && <div className="inline-alert-error">{error}</div>}

        {subTab === 'tutor' ? (
          <div className="studio-panel">
            <div className="studio-form-card">
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="tutor-mode">Teaching Style</label>
                  <select
                    id="tutor-mode"
                    className="text-input"
                    value={tutorMode}
                    onChange={(e) => setTutorMode(e.target.value)}
                  >
                    <option value="beginner">Beginner (Step-by-step)</option>
                    <option value="simple">Simple Plain-Language</option>
                    <option value="step_by_step">Structured Step-by-Step</option>
                    <option value="analogy">Analogy-Guided</option>
                    <option value="intermediate">Intermediate (Workflow)</option>
                    <option value="advanced">Advanced Technical</option>
                    <option value="technical">Deep Technical Breakdown</option>
                    <option value="socratic">Socratic Tutoring</option>
                    <option value="exam">Exam Prep &amp; Common Traps</option>
                    <option value="code">Code &amp; Commands</option>
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="tutor-lang">Language</label>
                  <select
                    id="tutor-lang"
                    className="text-input"
                    value={tutorLang}
                    onChange={(e) => setTutorLang(e.target.value)}
                  >
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-2" style={{ marginTop: 10 }}>
                <div>
                  <label className="field-label" htmlFor="tutor-examples">Examples</label>
                  <select
                    id="tutor-examples"
                    className="text-input"
                    value={tutorExamples}
                    onChange={(e) => setTutorExamples(Number(e.target.value))}
                  >
                    <option value={0}>None (Direct explanation)</option>
                    <option value={1}>1 Grounded example</option>
                    <option value={2}>2 Examples</option>
                    <option value={3}>3 Examples</option>
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor="tutor-practice">Follow-up Checks</label>
                  <select
                    id="tutor-practice"
                    className="text-input"
                    value={tutorPractice}
                    onChange={(e) => setTutorPractice(Number(e.target.value))}
                  >
                    <option value={0}>Explanation only</option>
                    <option value={1}>1 Practice question</option>
                    <option value={3}>3 Practice checks</option>
                    <option value={5}>5 Mini-drill questions</option>
                  </select>
                </div>
              </div>

              <form onSubmit={handleAskTutor} className="form-inline-row">
                <input
                  type="text"
                  className="text-input"
                  value={tutorQuestion}
                  onChange={(e) => setTutorQuestion(e.target.value)}
                  placeholder="Ask your AI Tutor to explain a concept, command, or lab..."
                  disabled={tutorLoading || (!activeDoc && documents.length === 0)}
                />
                <LiquidWaveButton
                  type="submit"
                  disabled={tutorLoading || !tutorQuestion.trim() || (!activeDoc && documents.length === 0)}
                  loading={tutorLoading}
                  initialLabel="Teach Me"
                  hoverLabel="Explore Topic"
                  loadingLabel="Thinking…"
                  icon={<GraduationCap size={15} />}
                />
              </form>
            </div>

            <div className="tutor-feed">
              {tutorTurns.map((t, i) => (
                <div key={i} className={`msg-bubble ${t.role === 'user' ? 'msg-user' : 'msg-assistant'}`}>
                  {t.role === 'user' ? (
                    t.content
                  ) : (
                    <>
                      <div className="msg-meta-top">
                        <span className="assistant-badge">AI Tutor · {t.mode} mode</span>
                      </div>
                      <div className="assistant-text" lang={tutorLang}>
                        <MarkdownRenderer text={t.content} />
                      </div>
                      {t.supplementaryNote && (
                        <div className="supplementary-box">
                          <strong>Supplementary Analogy / Example (Not directly in source notes):</strong>
                          <div className="assistant-text">
                            <MarkdownRenderer text={t.supplementaryNote} />
                          </div>
                        </div>
                      )}
                      {t.citations?.length > 0 && (
                        <div className="citation-chips-row">
                          {t.citations.map((cit, cIdx) => (
                            <button
                              key={`tutor-${i}-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                              type="button"
                              className="citation-chip"
                              onClick={() => setActiveCitation(cit)}
                            >
                              [{cit.citation_number}] {cit.filename} · {cit.location_label}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : subTab === 'notes' ? (
          <div className="studio-panel">
            <form className="studio-form-card" onSubmit={handleGenerateNotes}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="sn-topic">Study Guide Title</label>
                  <input
                    id="sn-topic"
                    type="text"
                    className="text-input"
                    value={notesTopic}
                    onChange={(e) => setNotesTopic(e.target.value)}
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="sn-lang">Language</label>
                  <select
                    id="sn-lang"
                    className="text-input"
                    value={notesLang}
                    onChange={(e) => setNotesLang(e.target.value)}
                  >
                    <option value="en">English</option>
                    <option value="te">Telugu</option>
                    <option value="hi">Hindi</option>
                  </select>
                </div>
              </div>

              <GenerationConfig
                selectFields={[
                  {
                    id: 'sn-detail',
                    label: 'Depth & Length',
                    value: notesDetail,
                    onChange: setNotesDetail,
                    options: [
                      { value: 'quick_sheet', label: 'Quick 1-Page Sheet' },
                      { value: 'standard', label: 'Standard Study Guide' },
                      { value: 'comprehensive', label: 'Comprehensive Synthesis' },
                    ],
                  },
                  {
                    id: 'sn-format',
                    label: 'Note Structure',
                    value: notesFormat,
                    onChange: setNotesFormat,
                    options: [
                      { value: 'structured', label: 'Structured Topic Guide' },
                      { value: 'cornell', label: 'Cornell Q&A Notes' },
                      { value: 'exam_cram', label: 'Exam Cram Checklist' },
                      { value: 'cheatsheet', label: 'Formula & Command Sheet' },
                    ],
                  },
                ]}
                toggles={[
                  { id: 'sn-ex', label: 'Include worked examples', checked: includeExamples, onChange: setIncludeExamples },
                  { id: 'sn-gl', label: 'Include definitions glossary', checked: includeGlossary, onChange: setIncludeGlossary },
                ]}
                focusSectionsValue={notesFocusRaw}
                onChangeFocusSections={setNotesFocusRaw}
              />

              <div className="form-footer-row">
                <LiquidWaveButton
                  type="submit"
                  disabled={notesLoading || (!activeDoc && documents.length === 0)}
                  loading={notesLoading}
                  initialLabel="Generate Smart Study Notes"
                  hoverLabel="Create Notes"
                  loadingLabel="Synthesizing Notes…"
                  icon={<BookMarked size={15} />}
                />
                {studyNotes && (
                  <>
                    <GlassButton size="sm" icon={<Download size={14} />} onClick={handleExportTxt}>
                      Export .txt
                    </GlassButton>
                    <GlassButton size="sm" icon={<Printer size={14} />} onClick={() => window.print()}>
                      Print / PDF
                    </GlassButton>
                  </>
                )}
              </div>
            </form>

            {studyNotes && (
              <article className="study-notes-sheet editorial-reading-sheet" lang={notesLang}>
                <header className="editorial-sheet-head">
                  <span className="notes-highlight-pill">Study Sheet</span>
                  <h2>{studyNotes.topic}</h2>
                  <p className="muted-sm">Sources: {(studyNotes.filenames || []).join(', ')}</p>
                </header>

                <div className="notes-block">
                  <h3>One-Page Summary</h3>
                  <MarkdownRenderer text={studyNotes.one_page_summary} />
                </div>

                {studyNotes.topic_explanations?.length > 0 && (
                  <div className="notes-block">
                    <h3>Topic Explanations</h3>
                    {studyNotes.topic_explanations.map((te, i) => (
                      <div key={i} className="notes-item">
                        <strong>{te.heading}:</strong>{' '}
                        <MarkdownRenderer text={te.summary} />
                      </div>
                    ))}
                  </div>
                )}

                {studyNotes.definitions?.length > 0 && (
                  <div className="notes-block">
                    <h3>Important Definitions</h3>
                    {studyNotes.definitions.map((d, i) => (
                      <div key={i} className="notes-item">
                        <strong>{d.term}:</strong>{' '}
                        <MarkdownRenderer text={d.definition} />
                      </div>
                    ))}
                  </div>
                )}

                {studyNotes.formulas?.length > 0 && (
                  <div className="notes-block">
                    <h3>Key Formulas</h3>
                    <ul>
                      {studyNotes.formulas.map((f, i) => <li key={i}>{f}</li>)}
                    </ul>
                  </div>
                )}

                {studyNotes.faqs?.length > 0 && (
                  <div className="notes-block">
                    <h3>Frequently Asked Questions</h3>
                    {studyNotes.faqs.map((faq, i) => (
                      <div key={i} className="notes-item">
                        <strong>Q: {faq.question}</strong>
                        <p>A: {faq.answer}</p>
                      </div>
                    ))}
                  </div>
                )}

                {studyNotes.citations?.length > 0 && (
                  <div className="citation-chips-row">
                    {studyNotes.citations.map((cit, cIdx) => (
                      <button
                        key={`sn-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                        type="button"
                        className="citation-chip"
                        onClick={() => setActiveCitation(cit)}
                      >
                        [{cit.citation_number}] {cit.filename} · {cit.location_label}
                      </button>
                    ))}
                  </div>
                )}
              </article>
            )}
          </div>
        ) : null}

        {subTab === 'exam' && (
          <div className="studio-panel" data-testid="exam-coach-panel">
            <form className="studio-form-card" onSubmit={handleRunExamCoach}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="exam-topic">Examination Topic</label>
                  <input
                    id="exam-topic"
                    type="text"
                    className="text-input"
                    value={examTopic}
                    onChange={(e) => setExamTopic(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="exam-mode">Coaching Format</label>
                  <select
                    id="exam-mode"
                    className="text-input"
                    value={examMode}
                    onChange={(e) => setExamMode(e.target.value)}
                  >
                    <option value="important_questions">Important Predicted Questions</option>
                    <option value="five_mark">5-Mark Model Answers</option>
                    <option value="ten_mark">10-Mark Long-Form Answers</option>
                    <option value="viva">Viva Oral Q&amp;A Drill</option>
                    <option value="evaluate_answer">Evaluate My Written Answer</option>
                  </select>
                </div>
              </div>

              {examMode === 'evaluate_answer' && (
                <div className="exam-eval-inputs">
                  <div>
                    <label className="field-label" htmlFor="exam-q-prompt">Question Prompt</label>
                    <input
                      id="exam-q-prompt"
                      type="text"
                      className="text-input"
                      placeholder="Paste the exam question you are answering..."
                      value={examQuestionPrompt}
                      onChange={(e) => setExamQuestionPrompt(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="field-label" htmlFor="exam-student-ans">Your Written Answer</label>
                    <textarea
                      id="exam-student-ans"
                      rows={4}
                      className="text-input"
                      placeholder="Write your answer to receive rubric-grounded feedback..."
                      value={examStudentAnswer}
                      onChange={(e) => setExamStudentAnswer(e.target.value)}
                      required
                    />
                  </div>
                </div>
              )}

              <div className="form-footer-row" style={{ marginTop: 12 }}>
                <LiquidWaveButton
                  type="submit"
                  disabled={examLoading || (!activeDoc && documents.length === 0)}
                  loading={examLoading}
                  initialLabel="Run Exam Coach"
                  hoverLabel="Evaluate Answer"
                  loadingLabel="Preparing Exam Coach…"
                  icon={<Trophy size={15} />}
                />
              </div>
            </form>

            {examResult && (
              <div className="exam-coach-results">
                {examResult.evaluation ? (
                  <div className="exam-eval-card">
                    <div className="exam-eval-head">
                      <h3>Score: {examResult.evaluation.score_out_of_10}/10</h3>
                      <span className="evidence-pill">{examResult.evaluation.evaluation_badge}</span>
                    </div>
                    <p>{examResult.evaluation.verdict}</p>
                    {examResult.evaluation.strengths?.length > 0 && (
                      <div>
                        <strong>Strengths:</strong>
                        <ul>{examResult.evaluation.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
                      </div>
                    )}
                    {examResult.evaluation.missing_points?.length > 0 && (
                      <div>
                        <strong>Missing Key Points:</strong>
                        <ul>{examResult.evaluation.missing_points.map((m, i) => <li key={i}>{m}</li>)}</ul>
                      </div>
                    )}
                    {examResult.evaluation.improved_outline && (
                      <div className="notes-block">
                        <strong>Model Outline:</strong>
                        <MarkdownRenderer text={examResult.evaluation.improved_outline} />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="exam-items-grid">
                    {(examResult.items || []).map((item, idx) => (
                      <article key={idx} className="exam-qa-card">
                        <div className="exam-qa-head">
                          <strong>Q{idx + 1}. {item.question}</strong>
                          <span className="mini-badge">{item.marks}</span>
                        </div>
                        <div className="assistant-text">
                          <MarkdownRenderer text={item.model_answer} />
                        </div>
                        {item.key_terms?.length > 0 && (
                          <div className="key-terms-row">
                            {item.key_terms.map((kt, ki) => (
                              <span key={ki} className="pill-subtle">{kt}</span>
                            ))}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}

                {examResult.citations?.length > 0 && (
                  <div className="citation-chips-row">
                    {examResult.citations.map((cit, cIdx) => (
                      <button
                        key={`ex-${cIdx}`}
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
            )}
          </div>
        )}

        {activeCitation && (
          <div className="rec-source-drawer">
            <SourceCard citation={activeCitation} onClose={() => setActiveCitation(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
