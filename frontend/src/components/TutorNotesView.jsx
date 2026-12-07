import React, { useEffect, useRef, useState } from 'react';
import {
  BookMarked,
  Download,
  Eraser,
  GraduationCap,
  Loader2,
  Pause,
  PenTool,
  Play,
  Printer,
  Radio,
  RotateCcw,
  Square,
  Trophy,
  Volume2,
} from 'lucide-react';
import {
  askTutor,
  generatePodcastScript,
  generateStudyNotes,
  runExamCoach,
} from '../api';
import MarkdownRenderer from './MarkdownRenderer';
import SourceCard from './SourceCard';
import { OpenNotebookIllustration } from './bento/Illustrations';
import GenerationConfig from './studio/GenerationConfig';
import { useSpeechSynthesis } from '../utils/speechController';

export default function TutorNotesView({ activeDoc, documents, defaultTab = 'tutor', modelId }) {
  const [subTab, setSubTab] = useState(defaultTab || 'tutor');

  useEffect(() => {
    if (defaultTab) {
      setSubTab(defaultTab);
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

  // Podcast Audio Briefing state (honest single-voice SpeechSynthesis engine)
  const [podcastTopic, setPodcastTopic] = useState('Complete Workshop Audio Briefing');
  const [podcastStyle, setPodcastStyle] = useState('summary_narrated');
  const [podcastDuration, setPodcastDuration] = useState(3);
  const [podcastData, setPodcastData] = useState(null);
  const [podcastLoading, setPodcastLoading] = useState(false);
  const podcastTts = useSpeechSynthesis({ language: tutorLang });

  // Interactive Whiteboard Canvas state
  const canvasRef = useRef(null);
  const isDrawingRef = useRef(false);
  const [penColor, setPenColor] = useState('#1d274b');
  const [penSize, setPenSize] = useState(3);
  const [wbTool, setWbTool] = useState('pen');
  const [wbPrompt, setWbPrompt] = useState('');
  const [wbSolution, setWbSolution] = useState(null);
  const [wbSolving, setWbSolving] = useState(false);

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

  const handleGeneratePodcast = async (e) => {
    e.preventDefault();
    if (!podcastTopic.trim()) return;
    podcastTts.stop();
    setPodcastLoading(true);
    setError(null);
    try {
      const res = await generatePodcastScript({
        topic: podcastTopic.trim(),
        doc_ids: docIds,
        style: podcastStyle,
        duration_minutes: podcastDuration,
        language: tutorLang,
        model: modelId || undefined,
      });
      setPodcastData(res);
    } catch (err) {
      setError(err.message || 'Could not generate audio briefing.');
    } finally {
      setPodcastLoading(false);
    }
  };

  const handleWhiteboardPointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    isDrawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(x, y);
  };

  const handleWhiteboardPointerMove = (e) => {
    if (!isDrawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * canvas.width) / rect.width;
    const y = ((e.clientY - rect.top) * canvas.height) / rect.height;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (wbTool === 'eraser') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = penSize * 5;
    } else if (wbTool === 'highlighter') {
      ctx.strokeStyle = 'rgba(248, 214, 78, 0.45)';
      ctx.lineWidth = penSize * 4;
    } else {
      ctx.strokeStyle = penColor;
      ctx.lineWidth = penSize;
    }
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handleWhiteboardPointerUp = () => {
    isDrawingRef.current = false;
  };

  const handleClearWhiteboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleExportWhiteboardPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof canvas.toDataURL !== 'function') return;
    const link = document.createElement('a');
    link.download = `workshop-whiteboard-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleSolveWhiteboardPrompt = async (e) => {
    e.preventDefault();
    if (!wbPrompt.trim()) return;
    setWbSolving(true);
    setError(null);
    try {
      const res = await askTutor({
        question: wbPrompt.trim(),
        mode: 'step_by_step',
        language: tutorLang,
        doc_ids: docIds,
        model: modelId || undefined,
      });
      setWbSolution(res);
    } catch (err) {
      setError(err.message || 'Could not solve whiteboard question.');
    } finally {
      setWbSolving(false);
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
        <div
          className={`page-bento-header ${
            subTab === 'tutor'
              ? 'accent-banner-mint'
              : subTab === 'exam'
                ? 'accent-banner-lavender'
                : subTab === 'podcast'
                  ? 'accent-banner-indigo'
                  : 'accent-banner-yellow'
          }`}
        >
          <div>
            <span className="page-kicker">
              {subTab === 'tutor'
                ? 'Guided Personal Tutor'
                : subTab === 'exam'
                  ? 'Interactive Exam Coach & Viva'
                  : subTab === 'podcast'
                    ? 'Single-Voice Audio Briefing'
                    : subTab === 'whiteboard'
                      ? 'Interactive Study Whiteboard'
                      : 'Editorial Study Sheets'}
            </span>
            <h1>
              {subTab === 'exam'
                ? 'Exam Coach & Viva Evaluator'
                : subTab === 'podcast'
                  ? 'Audio Study Briefing'
                  : subTab === 'whiteboard'
                    ? 'Interactive Study Whiteboard'
                    : 'AI Tutor & Smart Study Notes'}
            </h1>
            <p className="muted-sm">
              Adaptive step-by-step tutoring with clearly labeled supplementary notes, plus exportable editorial summaries.
            </p>
            <div className="preview-toggle header-tab-toggle">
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
              <button
                type="button"
                className={`chip-toggle ${subTab === 'podcast' ? 'active' : ''}`}
                onClick={() => setSubTab('podcast')}
                data-testid="tab-podcast-briefing"
              >
                <Radio size={13} /> Audio Briefing
              </button>
              <button
                type="button"
                className={`chip-toggle ${subTab === 'whiteboard' ? 'active' : ''}`}
                onClick={() => setSubTab('whiteboard')}
                data-testid="tab-whiteboard"
              >
                <PenTool size={13} /> Whiteboard
              </button>
            </div>
          </div>
          <OpenNotebookIllustration className="page-banner-art" />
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
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={tutorLoading || !tutorQuestion.trim() || (!activeDoc && documents.length === 0)}
                >
                  {tutorLoading ? <Loader2 size={15} className="spin" /> : <GraduationCap size={15} />}
                  <span>Teach Me</span>
                </button>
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
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={notesLoading || (!activeDoc && documents.length === 0)}
                >
                  {notesLoading ? <Loader2 size={15} className="spin" /> : <BookMarked size={15} />}
                  <span>{notesLoading ? 'Synthesizing Notes…' : 'Generate Smart Study Notes'}</span>
                </button>
                {studyNotes && (
                  <>
                    <button type="button" className="btn btn-secondary" onClick={handleExportTxt}>
                      <Download size={14} />
                      <span>Export .txt</span>
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
                      <Printer size={14} />
                      <span>Print / PDF</span>
                    </button>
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
                <button type="submit" className="btn btn-primary" disabled={examLoading || (!activeDoc && documents.length === 0)}>
                  {examLoading ? <Loader2 size={15} className="spin" /> : <Trophy size={15} />}
                  <span>{examLoading ? 'Preparing Exam Coach…' : 'Run Exam Coach'}</span>
                </button>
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

        {subTab === 'podcast' && (
          <div className="studio-panel" data-testid="podcast-briefing-panel">
            <form className="studio-form-card" onSubmit={handleGeneratePodcast}>
              <div className="form-grid-2">
                <div>
                  <label className="field-label" htmlFor="pod-topic">Audio Briefing Topic</label>
                  <input
                    id="pod-topic"
                    type="text"
                    className="text-input"
                    value={podcastTopic}
                    onChange={(e) => setPodcastTopic(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="field-label" htmlFor="pod-style">Narration Style</label>
                  <select
                    id="pod-style"
                    className="text-input"
                    value={podcastStyle}
                    onChange={(e) => setPodcastStyle(e.target.value)}
                  >
                    <option value="summary_narrated">Guided Chapter Briefing</option>
                    <option value="exam_cram">Rapid Exam Revision Script</option>
                    <option value="story_walkthrough">Conceptual Walkthrough</option>
                  </select>
                </div>
              </div>

              <div className="form-footer-row" style={{ marginTop: 12 }}>
                <button type="submit" className="btn btn-primary" disabled={podcastLoading || (!activeDoc && documents.length === 0)}>
                  {podcastLoading ? <Loader2 size={15} className="spin" /> : <Radio size={15} />}
                  <span>{podcastLoading ? 'Writing Grounded Script…' : 'Generate Audio Briefing'}</span>
                </button>
                <span className="muted-sm">Narrated using single browser speech voice (transparent single-voice TTS).</span>
              </div>
            </form>

            {podcastData && (
              <div className="podcast-player-card">
                <div className="podcast-head">
                  <div>
                    <h3>{podcastData.title}</h3>
                    <span className="pill-subtle">Narrated using single browser speech voice</span>
                  </div>
                  <div className="podcast-controls-row">
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (podcastTts.isSpeaking) {
                          podcastTts.pause();
                        } else if (podcastTts.isPaused) {
                          podcastTts.resume();
                        } else {
                          podcastTts.speakMessage(`pod-${podcastData.podcast_id}`, podcastData.full_transcript);
                        }
                      }}
                    >
                      {podcastTts.isSpeaking ? <Pause size={14} /> : <Play size={14} />}
                      <span>{podcastTts.isSpeaking ? 'Pause Audio' : podcastTts.isPaused ? 'Resume' : 'Listen All Chapters'}</span>
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => podcastTts.stop()}>
                      <Square size={14} /> Stop
                    </button>
                  </div>
                </div>

                <div className="podcast-chapters-list">
                  {podcastData.chapters.map((ch, idx) => (
                    <div key={ch.chapter_id || idx} className="podcast-chapter-row">
                      <div className="chapter-row-top">
                        <strong>{ch.title}</strong>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => podcastTts.speakMessage(`pod-ch-${idx}`, ch.narration)}
                        >
                          <Volume2 size={13} /> Play Chapter
                        </button>
                      </div>
                      <p>{ch.narration}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {subTab === 'whiteboard' && (
          <div className="studio-panel" data-testid="whiteboard-panel">
            <div className="whiteboard-toolbar">
              <div className="wb-tools-group">
                <button
                  type="button"
                  className={`chip-toggle ${wbTool === 'pen' ? 'active' : ''}`}
                  onClick={() => setWbTool('pen')}
                >
                  <PenTool size={13} /> Pen
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${wbTool === 'highlighter' ? 'active' : ''}`}
                  onClick={() => setWbTool('highlighter')}
                >
                  Highlighter
                </button>
                <button
                  type="button"
                  className={`chip-toggle ${wbTool === 'eraser' ? 'active' : ''}`}
                  onClick={() => setWbTool('eraser')}
                >
                  <Eraser size={13} /> Eraser
                </button>
                {['#1d274b', '#5b6df6', '#e04f44', '#16a34a'].map((clr) => (
                  <button
                    key={clr}
                    type="button"
                    aria-label={`Ink color ${clr}`}
                    className={`wb-swatch ${penColor === clr ? 'active' : ''}`}
                    style={{ backgroundColor: clr }}
                    onClick={() => {
                      setPenColor(clr);
                      setWbTool('pen');
                    }}
                  />
                ))}
                <select
                  aria-label="Brush thickness"
                  className="compact-select"
                  value={penSize}
                  onChange={(e) => setPenSize(Number(e.target.value))}
                >
                  <option value={2}>Thin (2px)</option>
                  <option value={4}>Medium (4px)</option>
                  <option value={7}>Bold (7px)</option>
                </select>
              </div>
              <div className="wb-tools-group">
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleClearWhiteboard}>
                  <RotateCcw size={13} /> Clear Canvas
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportWhiteboardPng}>
                  <Download size={13} /> Save PNG
                </button>
              </div>
            </div>

            <div className="whiteboard-canvas-wrap">
              <canvas
                ref={canvasRef}
                width={960}
                height={380}
                className="omega-whiteboard-canvas"
                onPointerDown={handleWhiteboardPointerDown}
                onPointerMove={handleWhiteboardPointerMove}
                onPointerUp={handleWhiteboardPointerUp}
                onPointerLeave={handleWhiteboardPointerUp}
              />
            </div>

            <form className="studio-form-card" onSubmit={handleSolveWhiteboardPrompt}>
              <div className="form-inline-row">
                <input
                  type="text"
                  className="text-input"
                  value={wbPrompt}
                  onChange={(e) => setWbPrompt(e.target.value)}
                  placeholder="Write an equation, algorithm problem, or question to solve alongside your sketch..."
                />
                <button type="submit" className="btn btn-primary" disabled={wbSolving || !wbPrompt.trim() || (!activeDoc && documents.length === 0)}>
                  {wbSolving ? <Loader2 size={15} className="spin" /> : <GraduationCap size={15} />}
                  <span>Step-by-Step Guide</span>
                </button>
              </div>
              {wbSolution && (
                <div className="assistant-text" style={{ marginTop: 12 }}>
                  <MarkdownRenderer text={wbSolution.explanation} />
                </div>
              )}
            </form>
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
