import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import { MotionModal } from './motion/MotionEngine';
import { PaperGlassButton } from './ui/PaperGlass';
import LiquidWaveButton from './retro/LiquidWaveButton';

export default function PasteNotesModal({
  isOpen,
  isSubmitting,
  error = null,
  onClearError,
  onClose,
  onSubmit,
}) {
  const [title, setTitle] = useState('Pasted Workshop Notes.txt');
  const [text, setText] = useState('');
  const dialogRef = useRef(null);
  const bodyInputRef = useRef(null);
  const openerFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const isSubmittingRef = useRef(isSubmitting);

  useEffect(() => {
    onCloseRef.current = onClose;
    isSubmittingRef.current = isSubmitting;
  }, [onClose, isSubmitting]);

  useEffect(() => {
    if (!isOpen) return undefined;
    openerFocusRef.current = document.activeElement;
    setText('');
    const timer = setTimeout(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
        bodyInputRef.current?.focus();
      }
    }, 20);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmittingRef.current) {
        onCloseRef.current?.();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
      if (openerFocusRef.current && typeof openerFocusRef.current.focus === 'function') {
        openerFocusRef.current.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim() || isSubmitting) return;
    onSubmit({
      filename: title.trim() || 'Pasted Workshop Notes.txt',
      text,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paste-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <MotionModal className="modal-card retro-glass retro-glass--dialog" ref={dialogRef}>
        <div className="modal-header">
          <h2 id="paste-modal-title">Paste Workshop Notes</h2>
          <button
            type="button"
            className="icon-pill-btn motion-btn"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close modal"
          >
            <X size={17} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-label" htmlFor="pasted-notes-title">
            Handout Label / Filename
          </label>
          <input
            id="pasted-notes-title"
            type="text"
            className="text-input"
            placeholder="Workshop Handout.txt"
            value={title}
            onChange={(e) => {
              onClearError?.();
              setTitle(e.target.value);
            }}
          />

          <label className="field-label" htmlFor="pasted-notes-body">
            Notes Text
          </label>
          <textarea
            ref={bodyInputRef}
            id="pasted-notes-body"
            rows={8}
            className="textarea-input"
            value={text}
            onChange={(e) => {
              onClearError?.();
              setText(e.target.value);
            }}
            placeholder="Paste your workshop handout or notes here..."
            required
          />

          {error && (
            <div className="login-error-banner" role="alert" data-testid="paste-notes-error">
              <AlertCircle size={15} />
              <span>{error}</span>
            </div>
          )}

          <div className="modal-actions">
            <PaperGlassButton type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </PaperGlassButton>
            <LiquidWaveButton
              type="submit"
              disabled={isSubmitting || !text.trim()}
              loading={isSubmitting}
              initialLabel="Use These Notes"
              hoverLabel="Save & Index"
              loadingLabel="Indexing…"
            />
          </div>
        </form>
      </MotionModal>
    </div>
  );
}
