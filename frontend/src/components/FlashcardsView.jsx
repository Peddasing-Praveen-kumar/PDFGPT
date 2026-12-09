import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Filter, Layers, Lightbulb, Loader2, RotateCw, Shuffle, Volume2, VolumeX } from 'lucide-react';
import {
  cancelGenerationJob,
  fetchFlashcards,
  generateFlashcards,
  reviewFlashcard,
  runProgressiveGenerationJob,
} from '../api';
import SourceCard from './SourceCard';
import { FlashcardDeckIllustration } from './bento/Illustrations';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { MotionIcon, useMotionPreferences } from './motion/MotionEngine';
import { useSpeechSynthesis } from '../utils/speechController';
import GenerationConfig, {
  loadStudioPrefs,
  saveStudioPrefs,
  validateStrictQuantity,
} from './studio/GenerationConfig';

export default function FlashcardsView({ activeDoc, documents, modelId }) {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const isFlatFlip = effectiveMode === 'essential' || reducedMotion;
  const saved = useMemo(
    () =>
      loadStudioPrefs('flashcards', {
        count: 6,
        cardStyle: 'concept',
        difficulty: 'mixed',
        language: 'en',
        includeHints: false,
        includeExamples: false,
        includeExplanations: true,
        includeCitations: true,
        appendToDeck: true,
      }),
    []
  );

  const [topic, setTopic] = useState('Key Workshop Concepts');
  const [count, setCount] = useState(saved.count);
  const [countDraft, setCountDraft] = useState(String(saved.count));
  const [cardStyle, setCardStyle] = useState(saved.cardStyle);
  const [difficulty, setDifficulty] = useState(saved.difficulty);
  const [language, setLanguage] = useState(saved.language);
  const [includeHints, setIncludeHints] = useState(saved.includeHints);
  const [includeExamples, setIncludeExamples] = useState(saved.includeExamples);
  const [includeExplanations, setIncludeExplanations] = useState(saved.includeExplanations);
  const [includeCitations, setIncludeCitations] = useState(saved.includeCitations);
  const [appendToDeck, setAppendToDeck] = useState(saved.appendToDeck);
  const [focusSectionsRaw, setFocusSectionsRaw] = useState('');

  const [cards, setCards] = useState([]);
  const [deckFilter, setDeckFilter] = useState('all'); // 'all' | 'due'
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [error, setError] = useState(null);
  const [partialWarning, setPartialWarning] = useState(null);
  const [jobProgress, setJobProgress] = useState(null);
  const touchStartXRef = useRef(null);
  const fcTts = useSpeechSynthesis({ language });
  const activeJobIdRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    saveStudioPrefs('flashcards', {
      count,
      cardStyle,
      difficulty,
      language,
      includeHints,
      includeExamples,
      includeExplanations,
      includeCitations,
      appendToDeck,
    });
  }, [
    count,
    cardStyle,
    difficulty,
    language,
    includeHints,
    includeExamples,
    includeExplanations,
    includeCitations,
    appendToDeck,
  ]);

  useEffect(() => {
    let active = true;
    fetchFlashcards()
      .then((list) => {
        if (active) setCards(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const visibleCards = useMemo(() => {
    if (deckFilter === 'due') {
      const now = Date.now();
      const due = cards.filter(
        (c) => !c.last_reviewed_at || (c.next_review_at && new Date(c.next_review_at).getTime() <= now) || c.interval_days <= 1
      );
      return due.length > 0 ? due : cards;
    }
    return cards;
  }, [cards, deckFilter]);

  useEffect(() => {
    if (visibleCards.length === 0) return undefined;
    const handleKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setFlipped(false);
        setShowHint(false);
        setActiveCitation(null);
        setIdx((prev) => (prev + 1) % visibleCards.length);
      } else if (e.key === 'ArrowLeft') {
        setFlipped(false);
        setShowHint(false);
        setActiveCitation(null);
        setIdx((prev) => (prev - 1 + visibleCards.length) % visibleCards.length);
      } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [visibleCards.length]);

  const handleCountChange = (val) => {
    setCount(val);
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
    const check = validateStrictQuantity(countDraft, 1, 100, 'cards');
    if (!check.valid) {
      setError(check.error);
      return;
    }
    const targetCount = check.value;
    setLoading(true);
    setError(null);
    setPartialWarning(null);
    setJobProgress(null);
    activeJobIdRef.current = null;

    const focusSections = focusSectionsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);

    try {
      if (targetCount > 12) {
        setJobProgress({
          active: true,
          generatedCount: 0,
          requestedCount: targetCount,
          batchesCompleted: 0,
          batchesTotal: Math.ceil(targetCount / 10),
          warningMessage: null,
        });
        const jobResult = await runProgressiveGenerationJob({
          target: 'flashcards',
          flashcards: {
            doc_ids: docIds,
            topic,
            count: targetCount,
            card_style: cardStyle,
            difficulty,
            language,
            include_hints: includeHints,
            include_examples: includeExamples,
            include_explanations: includeExplanations,
            include_citations: includeCitations,
            append_to_deck: appendToDeck,
            focus_sections: focusSections,
            model: modelId || undefined,
          },
          onJobCreated: (j) => {
            if (!mountedRef.current) return;
            activeJobIdRef.current = j.job_id;
          },
          onProgress: (j) => {
            if (!mountedRef.current) return;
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
        if (!mountedRef.current) return;
        const created = Array.isArray(jobResult?.items) ? jobResult.items : [];
        if (jobResult?.warning_message) {
          setPartialWarning(jobResult.warning_message);
        }
        if (created.length > 0) {
          setCards((prev) => [...created, ...prev]);
          setIdx(0);
          setFlipped(false);
          setShowHint(false);
        } else if (!jobResult?.warning_message) {
          setPartialWarning('All flashcards in this topic have already been generated. Try a broader topic or new notes.');
        }
      } else {
        const isDefaultSimple =
          cardStyle === 'concept' &&
          difficulty === 'mixed' &&
          language === 'en' &&
          !includeHints &&
          !includeExamples &&
          includeExplanations &&
          includeCitations &&
          appendToDeck &&
          focusSections.length === 0;
        const payload = isDefaultSimple
          ? {
              doc_ids: docIds,
              topic,
              count: targetCount,
              model: modelId || undefined,
            }
          : {
              doc_ids: docIds,
              topic,
              count: targetCount,
              card_style: cardStyle,
              difficulty,
              language,
              include_hints: includeHints,
              include_examples: includeExamples,
              include_explanations: includeExplanations,
              include_citations: includeCitations,
              append_to_deck: appendToDeck,
              focus_sections: focusSections,
              model: modelId || undefined,
            };
        const created = await generateFlashcards(payload, (meta) => {
          if (mountedRef.current && meta?.warning) setPartialWarning(meta.warning);
        });
        if (!mountedRef.current) return;
        if (Array.isArray(created) && created.length > 0) {
          setCards((prev) => [...created, ...prev]);
          setIdx(0);
          setFlipped(false);
          setShowHint(false);
        } else {
          setPartialWarning((prev) => prev || 'No additional unique flashcards were found in your current notes for this topic.');
        }
      }
    } catch (err) {
      if (mountedRef.current) setError(err.message || 'Could not generate flashcards.');
    } finally {
      activeJobIdRef.current = null;
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleRate = async (rating) => {
    const card = visibleCards[safeIdx];
    if (!card || isReviewing) return;
    setIsReviewing(true);
    try {
      const updated = await reviewFlashcard(card.card_id, rating);
      if (!mountedRef.current) return;
      setCards((prev) => prev.map((c) => (c.card_id === updated.card_id ? updated : c)));
      setFlipped(false);
      setShowHint(false);
      setIdx(visibleCards.length > 0 ? (safeIdx + 1 < visibleCards.length ? safeIdx + 1 : 0) : 0);
    } catch (err) {
      if (mountedRef.current) setError(err.message);
    } finally {
      if (mountedRef.current) setIsReviewing(false);
    }
  };

  const handleShuffleDeck = () => {
    if (cards.length <= 1) return;
    setCards((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setIdx(0);
    setFlipped(false);
    setShowHint(false);
  };

  const safeIdx = visibleCards.length > 0 ? Math.min(idx, visibleCards.length - 1) : 0;
  const current = visibleCards[safeIdx] || null;

  useEffect(() => {
    setIdx((prev) => (visibleCards.length === 0 ? 0 : Math.min(prev, visibleCards.length - 1)));
  }, [visibleCards.length]);

  return (
    <div className="view-scroll">
      <div className="page-container">
        <StudioEditorialBanner
          titlePrimary="Flashcards &"
          titleAccent="Spaced Repetition"
          description="Generate 1 to 100 recall cards from your notes and schedule SM-2 review intervals."
          illustration="flashcards"
          compact={Boolean(current)}
        />

        <form className="studio-form-card" onSubmit={handleGenerate} noValidate>
          <div>
            <label className="field-label" htmlFor="fc-topic">Topic</label>
            <input
              id="fc-topic"
              type="text"
              className="text-input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <GenerationConfig
            quantity={{
              id: 'fc-count',
              label: 'Card Count',
              value: count,
              draftValue: countDraft,
              min: 1,
              max: 100,
              batchSize: 10,
              presets: [5, 10, 20, 30, 50, 100],
              unitLabel: 'cards',
              onChange: handleCountChange,
              onDraftChange: (raw) => {
                setCountDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 100) {
                  setCount(parsed);
                }
              },
            }}
            selectFields={[
              {
                id: 'fc-style',
                label: 'Card Style',
                value: cardStyle,
                onChange: setCardStyle,
                options: [
                  { value: 'concept', label: 'Core Concepts' },
                  { value: 'definitions', label: 'Definitions & Terms' },
                  { value: 'qa', label: 'Q&A Prompts' },
                  { value: 'code', label: 'Code & Commands' },
                  { value: 'formula', label: 'Formulas & Rules' },
                  { value: 'application', label: 'Practical Application' },
                  { value: 'exam', label: 'Exam Focus' },
                  { value: 'mixed', label: 'Mixed Deck' },
                ],
              },
              {
                id: 'fc-diff',
                label: 'Difficulty',
                value: difficulty,
                onChange: setDifficulty,
                options: [
                  { value: 'mixed', label: 'Mixed' },
                  { value: 'easy', label: 'Easy' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'hard', label: 'Hard' },
                ],
              },
              {
                id: 'fc-lang',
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
            toggles={[
              { id: 'fc-hints', label: 'Include hints', checked: includeHints, onChange: setIncludeHints },
              { id: 'fc-examples', label: 'Include examples', checked: includeExamples, onChange: setIncludeExamples },
              { id: 'fc-expl', label: 'Include explanations', checked: includeExplanations, onChange: setIncludeExplanations },
              { id: 'fc-cites', label: 'Attach note citations', checked: includeCitations, onChange: setIncludeCitations },
              { id: 'fc-append', label: 'Keep existing SM-2 history (append & dedup)', checked: appendToDeck, onChange: setAppendToDeck },
            ]}
            focusSectionsValue={focusSectionsRaw}
            onChangeFocusSections={setFocusSectionsRaw}
            progress={jobProgress ? { ...jobProgress, onCancel: handleCancelJob } : null}
          />

          {error && <div className="inline-alert-error">{error}</div>}
          {partialWarning && <div className="gen-partial-notice" role="status">{partialWarning}</div>}

          <LiquidWaveButton
            type="submit"
            disabled={loading || (!activeDoc && documents.length === 0)}
            loading={loading}
            initialLabel={cards.length > 0 ? 'Generate New Flashcards' : 'Generate Flashcards'}
            hoverLabel="New Cards"
            loadingLabel="Generating Fresh Flashcards…"
            icon={<Layers size={15} />}
          />
        </form>

        {loading && (
          <div className="fc-shimmer-stack" aria-hidden="true" data-testid="flashcard-generating-stack">
            <div className="fc-shimmer-card s1" />
            <div className="fc-shimmer-card s2" />
            <div className="fc-shimmer-card s3">
              <div className="fc-shimmer-line w-40" />
              <div className="fc-shimmer-line w-85" />
              <div className="fc-shimmer-line w-65" />
            </div>
          </div>
        )}

        {current ? (
          <div className="flashcard-stage">
            <div className="flashcard-meta-bar">
              <div className="flashcard-meta-left">
                <span>Card {safeIdx + 1} of {visibleCards.length}</span>
                <span className="pill-subtle">{current.topic} · {current.difficulty}</span>
                <span className="pill-subtle">
                  Interval: {current.interval_days}d · Reps: {current.repetitions}
                </span>
              </div>

              <div className="flashcard-deck-tools">
                <button
                  type="button"
                  className={`chip-toggle ${deckFilter === 'due' ? 'active' : ''}`}
                  onClick={() => {
                    setDeckFilter((f) => (f === 'due' ? 'all' : 'due'));
                    setIdx(0);
                    setFlipped(false);
                  }}
                >
                  <Filter size={12} />
                  <span>{deckFilter === 'due' ? 'Due / Hard Only' : 'All Cards'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={handleShuffleDeck}
                  disabled={cards.length <= 1}
                >
                  <Shuffle size={13} />
                  <span>Shuffle</span>
                </button>
              </div>
            </div>

            <div
              key={current.card_id}
              className={`flashcard-3d-stage ${isFlatFlip ? 'flat' : ''} ${
                safeIdx % 2 === 0 ? 'fc-swap-a' : 'fc-swap-b'
              }`}
              data-testid="flashcard-3d-stage"
              onTouchStart={(e) => {
                touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                const startX = touchStartXRef.current;
                const endX = e.changedTouches?.[0]?.clientX ?? null;
                touchStartXRef.current = null;
                if (startX === null || endX === null || visibleCards.length <= 1) return;
                const dx = endX - startX;
                if (Math.abs(dx) >= 48) {
                  setFlipped(false);
                  setShowHint(false);
                  setIdx((prev) =>
                    dx < 0 ? (prev + 1) % visibleCards.length : (prev - 1 + visibleCards.length) % visibleCards.length
                  );
                }
              }}
            >
              {visibleCards.length > 2 && <div className="fc-stack-layer fc-stack-2" aria-hidden="true" />}
              {visibleCards.length > 1 && <div className="fc-stack-layer fc-stack-1" aria-hidden="true" />}
              <button
                type="button"
                className={`flashcard-surface flashcard-3d-button ${flipped ? 'flipped' : ''} ${isFlatFlip ? 'flat-flip' : ''}`}
                onClick={() => setFlipped((f) => !f)}
                aria-pressed={flipped}
                aria-label={flipped ? 'Flashcard answer side. Activate to flip to question.' : 'Flashcard question side. Activate to flip to answer.'}
              >
                <span className="flashcard-3d-inner">
                  <span className="flashcard-face flashcard-face-front" aria-hidden={flipped}>
                    <span className="flashcard-side-label">QUESTION (Click or press Space to flip)</span>
                    <span className="flashcard-content">{current.front}</span>
                    {current.hint && showHint && (
                      <span className="flashcard-extra-box">{current.hint}</span>
                    )}
                    <span className="flashcard-hint">
                      <RotateCw size={14} />
                      <span>Reveal answer</span>
                    </span>
                  </span>
                  <span className="flashcard-face flashcard-face-back" aria-hidden={!flipped}>
                    <span className="flashcard-side-label">ANSWER</span>
                    <span className="flashcard-content">{current.back}</span>
                    {(current.example || current.explanation) && (
                      <span className="flashcard-extra-box">
                        {current.example && <div><strong>Example:</strong> {current.example}</div>}
                        {current.explanation && <div><strong>Why:</strong> {current.explanation}</div>}
                      </span>
                    )}
                    <span className="flashcard-hint">
                      <RotateCw size={14} />
                      <span>Show question</span>
                    </span>
                  </span>
                </span>
              </button>
            </div>

            <div className="flashcard-hint-bar">
              {current.hint && !flipped && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setShowHint((h) => !h)}
                >
                  <Lightbulb size={13} />
                  <span>{showHint ? 'Hide Hint' : 'Show Hint'}</span>
                </button>
              )}
              {fcTts.supported && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    if (fcTts.isSpeaking) {
                      fcTts.stop();
                    } else {
                      const sideText = flipped
                        ? `${current.back}${current.explanation ? `. ${current.explanation}` : ''}`
                        : current.front;
                      fcTts.speakMessage(`fc-${current.card_id}`, sideText);
                    }
                  }}
                  data-testid="flashcard-voice-btn"
                >
                  {fcTts.isSpeaking ? (
                    <MotionIcon iconKey="speaking">
                      <VolumeX size={13} />
                    </MotionIcon>
                  ) : (
                    <MotionIcon iconKey="idle">
                      <Volume2 size={13} />
                    </MotionIcon>
                  )}
                  <span>{fcTts.isSpeaking ? 'Stop Readout' : flipped ? 'Read Answer' : 'Read Question'}</span>
                </button>
              )}
            </div>

            {current.citations?.length > 0 && (
              <div className="citation-chips-row">
                <span className="sources-label">Source:</span>
                {current.citations.map((cit, cIdx) => (
                  <button
                    key={`${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                    type="button"
                    className="citation-chip"
                    onClick={() => setActiveCitation(cit)}
                  >
                    [{cit.citation_number}] {cit.filename} · {cit.location_label}
                  </button>
                ))}
              </div>
            )}

            <div className="srs-buttons">
              <button
                type="button"
                className="btn btn-ghost btn-sm motion-btn"
                disabled={visibleCards.length <= 1 || isReviewing}
                onClick={() => {
                  setFlipped(false);
                  setShowHint(false);
                  setActiveCitation(null);
                  setIdx((safeIdx - 1 + visibleCards.length) % visibleCards.length);
                }}
              >
                Prev
              </button>
              <button type="button" className="btn btn-secondary motion-btn" disabled={isReviewing} onClick={() => handleRate('again')}>
                Again (1d)
              </button>
              <button type="button" className="btn btn-secondary motion-btn" disabled={isReviewing} onClick={() => handleRate('hard')}>
                Hard
              </button>
              <button type="button" className="btn btn-primary motion-btn" disabled={isReviewing} onClick={() => handleRate('good')}>
                Good
              </button>
              <button type="button" className="btn btn-primary motion-btn" disabled={isReviewing} onClick={() => handleRate('easy')}>
                Easy
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm motion-btn"
                disabled={visibleCards.length <= 1 || isReviewing}
                onClick={() => {
                  setFlipped(false);
                  setShowHint(false);
                  setActiveCitation(null);
                  setIdx((safeIdx + 1) % visibleCards.length);
                }}
              >
                Next
              </button>
            </div>

            {activeCitation && (
              <div className="rec-source-drawer">
                <SourceCard citation={activeCitation} onClose={() => setActiveCitation(null)} />
              </div>
            )}
          </div>
        ) : (
          <div className="empty-bento-card">
            <FlashcardDeckIllustration className="empty-art-lg" />
            <h2>Your deck is empty</h2>
            <p>Upload a handout and generate your first SM-2 flashcard deck above.</p>
          </div>
        )}
      </div>
    </div>
  );
}
