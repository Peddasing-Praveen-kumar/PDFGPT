import React, { useEffect, useState } from 'react';
import { Layers, Loader2, RotateCw } from 'lucide-react';
import { fetchFlashcards, generateFlashcards, reviewFlashcard } from '../api';
import SourceCard from './SourceCard';
import { FlashcardDeckIllustration } from './bento/Illustrations';
import { useMotionPreferences } from './spatial/MotionPreferences';

export default function FlashcardsView({ activeDoc, documents, modelId }) {
  const { effectiveMode, reducedMotion } = useMotionPreferences();
  const isFlatFlip = effectiveMode === 'essential' || reducedMotion;
  const [topic, setTopic] = useState('Key Workshop Concepts');
  const [count, setCount] = useState(6);
  const [cards, setCards] = useState([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isReviewing, setIsReviewing] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    fetchFlashcards()
      .then((list) => {
        if (active) setCards(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (cards.length === 0) return undefined;
    const handleKey = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        setFlipped(false);
        setActiveCitation(null);
        setIdx((prev) => (prev + 1) % cards.length);
      } else if (e.key === 'ArrowLeft') {
        setFlipped(false);
        setActiveCitation(null);
        setIdx((prev) => (prev - 1 + cards.length) % cards.length);
      } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        setFlipped((f) => !f);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [cards.length]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);
      const created = await generateFlashcards({
        doc_ids: docIds,
        topic,
        count: Number(count),
        model: modelId || undefined,
      });
      setCards((prev) => [...created, ...prev]);
      setIdx(0);
      setFlipped(false);
    } catch (err) {
      setError(err.message || 'Could not generate flashcards.');
    } finally {
      setLoading(false);
    }
  };

  const handleRate = async (rating) => {
    const card = cards[idx];
    if (!card || isReviewing) return;
    setIsReviewing(true);
    try {
      const updated = await reviewFlashcard(card.card_id, rating);
      setCards((prev) => prev.map((c) => (c.card_id === updated.card_id ? updated : c)));
      setFlipped(false);
      setIdx((prev) => (prev + 1 < cards.length ? prev + 1 : 0));
    } catch (err) {
      setError(err.message);
    } finally {
      setIsReviewing(false);
    }
  };

  const current = cards[idx] || null;

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header accent-banner-pink">
          <div>
            <span className="page-kicker">Spaced Active Recall (SM-2)</span>
            <h1>Flashcards &amp; Spaced Repetition</h1>
            <p className="muted-sm">
              Study grounded concepts with transparent SM-2 scheduling intervals and arrow-key navigation.
            </p>
          </div>
          <FlashcardDeckIllustration className="page-banner-art" />
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-grid-2">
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
            <div>
              <label className="field-label" htmlFor="fc-count">Card Count</label>
              <select
                id="fc-count"
                className="text-input"
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              >
                <option value={4}>4 Cards</option>
                <option value={6}>6 Cards</option>
                <option value={10}>10 Cards</option>
              </select>
            </div>
          </div>

          {error && <div className="inline-alert-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || (!activeDoc && documents.length === 0)}
          >
            {loading ? <Loader2 size={15} className="spin" /> : <Layers size={15} />}
            <span>{loading ? 'Generating Flashcards…' : 'Generate Flashcards'}</span>
          </button>
        </form>

        {current ? (
          <div className="flashcard-stage">
            <div className="flashcard-meta-bar">
              <span>Card {idx + 1} of {cards.length}</span>
              <span className="pill-subtle">{current.topic} · {current.difficulty}</span>
              <span className="pill-subtle">
                Interval: {current.interval_days}d · Reps: {current.repetitions}
              </span>
            </div>

            <div className="flashcard-3d-stage" data-testid="flashcard-3d-stage">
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
                    <span className="flashcard-hint">
                      <RotateCw size={14} />
                      <span>Reveal answer</span>
                    </span>
                  </span>
                  <span className="flashcard-face flashcard-face-back" aria-hidden={!flipped}>
                    <span className="flashcard-side-label">ANSWER</span>
                    <span className="flashcard-content">{current.back}</span>
                    <span className="flashcard-hint">
                      <RotateCw size={14} />
                      <span>Show question</span>
                    </span>
                  </span>
                </span>
              </button>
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
                className="btn btn-ghost btn-sm"
                disabled={cards.length <= 1 || isReviewing}
                onClick={() => {
                  setFlipped(false);
                  setActiveCitation(null);
                  setIdx((prev) => (prev - 1 + cards.length) % cards.length);
                }}
              >
                Prev
              </button>
              <button type="button" className="btn btn-secondary" disabled={isReviewing} onClick={() => handleRate('again')}>
                Again (1d)
              </button>
              <button type="button" className="btn btn-secondary" disabled={isReviewing} onClick={() => handleRate('hard')}>
                Hard
              </button>
              <button type="button" className="btn btn-primary" disabled={isReviewing} onClick={() => handleRate('good')}>
                Good
              </button>
              <button type="button" className="btn btn-primary" disabled={isReviewing} onClick={() => handleRate('easy')}>
                Easy
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={cards.length <= 1 || isReviewing}
                onClick={() => {
                  setFlipped(false);
                  setActiveCitation(null);
                  setIdx((prev) => (prev + 1) % cards.length);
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
