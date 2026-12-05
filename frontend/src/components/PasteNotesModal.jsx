import React, { useState } from 'react';
import { X } from 'lucide-react';

export default function PasteNotesModal({ isOpen, isSubmitting, onClose, onSubmit }) {
  const [title, setTitle] = useState('Pasted Workshop Notes.txt');
  const [text, setText] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit({
      filename: title.trim() || 'Pasted Workshop Notes.txt',
      text,
    });
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="paste-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="paste-modal-title">Paste Workshop Notes</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close modal">
            <X size={18} />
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
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Workshop Handout.txt"
          />

          <label className="field-label" htmlFor="pasted-notes-body">
            Notes Text
          </label>
          <textarea
            id="pasted-notes-body"
            rows={8}
            className="textarea-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste your workshop handout or notes here..."
            required
          />

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={isSubmitting || !text.trim()}
            >
              {isSubmitting ? 'Indexing…' : 'Use These Notes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
