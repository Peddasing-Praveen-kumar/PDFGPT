import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Minus, Plus, SlidersHorizontal, Square } from 'lucide-react';
import { HybridCard } from '../ui/PaperGlass';

const PREF_PREFIX = 'workshop_studio_prefs_v8_';

export function loadStudioPrefs(moduleKey, defaults) {
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(`${PREF_PREFIX}${moduleKey}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? { ...defaults, ...parsed } : defaults;
  } catch {
    return defaults;
  }
}

export function saveStudioPrefs(moduleKey, prefs) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PREF_PREFIX}${moduleKey}`, JSON.stringify(prefs));
  } catch {
    // Ignore restricted storage errors
  }
}

export function validateStrictQuantity(rawValue, min, max, unitLabel = 'items') {
  const rawStr = String(rawValue ?? '').trim();
  if (!rawStr) {
    return { valid: false, value: min, error: `Enter a whole number between ${min} and ${max} ${unitLabel}.` };
  }
  if (!/^-?\d+$/.test(rawStr)) {
    return { valid: false, value: min, error: `Whole numbers only (between ${min} and ${max}).` };
  }
  const num = Number.parseInt(rawStr, 10);
  if (Number.isNaN(num) || num < min || num > max) {
    return { valid: false, value: num, error: `Count must stay between ${min} and ${max} ${unitLabel}.` };
  }
  return { valid: true, value: num, error: null };
}

export default function GenerationConfig({
  quantity = null,
  modeTabs = null,
  selectFields = [],
  multiChoice = null,
  toggles = [],
  focusSectionsValue = '',
  onChangeFocusSections = null,
  progress = null,
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const qtyValid = quantity ? validateStrictQuantity(quantity.draftValue ?? quantity.value, quantity.min, quantity.max, quantity.unitLabel || 'items') : null;
  const estBatches = quantity && qtyValid?.valid
    ? Math.max(1, Math.ceil(qtyValid.value / (quantity.batchSize || 10)))
    : 1;
  const estSecs = estBatches <= 1 ? '~3–6s' : `~${estBatches * 4}–${estBatches * 7}s`;

  return (
    <HybridCard as="div" interactive={false} delay={0.05} className="generation-studio-panel retro-glass retro-glass--config" data-testid="generation-studio-panel">
      {/* Mode / Exam Switcher */}
      {modeTabs && (
        <div className="gen-mode-row" role="group" aria-label={modeTabs.label}>
          <span className="field-label">{modeTabs.label}:</span>
          <div className="gen-mode-pills">
            {modeTabs.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip-toggle ${modeTabs.value === opt.id ? 'active' : ''}`}
                aria-pressed={modeTabs.value === opt.id}
                onClick={() => modeTabs.onChange(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {modeTabs.note && <span className="gen-mode-note">{modeTabs.note}</span>}
        </div>
      )}

      {/* Quantity Presets + Exact Keyboard Input + Slider */}
      {quantity && (
        <div className="gen-quantity-box">
          <div className="gen-quantity-head">
            <label className="field-label" htmlFor={quantity.id}>
              {quantity.label}
            </label>
            <span className="gen-estimate-pill mono-num" title="Chunked safely into verified batches with duplicate suppression">
              {estBatches === 1 ? '1 batch' : `${estBatches} batches`} · {estSecs}
            </span>
          </div>

          <div className="gen-presets-and-input">
            <div className="gen-presets-row" role="group" aria-label={`${quantity.label} presets`}>
              {(quantity.presets || []).map((preset) => {
                const active = Number(quantity.value) === preset && !qtyValid?.error;
                return (
                  <button
                    key={preset}
                    type="button"
                    className={`chip-toggle gen-preset-chip ${active ? 'active' : ''}`}
                    aria-pressed={active}
                    onClick={() => quantity.onChange(preset)}
                    data-testid={`preset-${quantity.id}-${preset}`}
                  >
                    {preset}{quantity.presetSuffix || ''}
                  </button>
                );
              })}
            </div>

            <div className="gen-exact-input-wrap">
              <button
                type="button"
                className="gen-step-btn motion-btn"
                aria-label={`Decrease ${quantity.label}`}
                disabled={Number(quantity.value) <= quantity.min}
                onClick={() => quantity.onChange(Math.max(quantity.min, (Number(quantity.value) || quantity.min) - 1))}
              >
                <Minus size={13} />
              </button>
              <input
                id={quantity.id}
                key={quantity.value}
                type="number"
                inputMode="numeric"
                min={quantity.min}
                max={quantity.max}
                step={1}
                className={`text-input gen-exact-num gen-num-bump ${qtyValid?.error ? 'input-invalid' : ''}`}
                value={quantity.draftValue !== undefined ? quantity.draftValue : quantity.value}
                onChange={(e) => quantity.onDraftChange ? quantity.onDraftChange(e.target.value) : quantity.onChange(Number(e.target.value))}
                aria-invalid={Boolean(qtyValid?.error)}
              />
              <button
                type="button"
                className="gen-step-btn motion-btn"
                aria-label={`Increase ${quantity.label}`}
                disabled={Number(quantity.value) >= quantity.max}
                onClick={() => quantity.onChange(Math.min(quantity.max, (Number(quantity.value) || quantity.min) + 1))}
              >
                <Plus size={13} />
              </button>
              <span className="gen-unit-tag">{quantity.unitLabel || 'items'}</span>
            </div>
          </div>

          <input
            type="range"
            min={quantity.min}
            max={quantity.max}
            step={1}
            value={qtyValid?.valid ? qtyValid.value : Math.min(quantity.max, Math.max(quantity.min, Number(quantity.value) || quantity.min))}
            onChange={(e) => quantity.onChange(Number(e.target.value))}
            aria-label={`${quantity.label} slider`}
            className="gen-range-slider"
          />

          {qtyValid?.error && (
            <div className="gen-validation-error" role="alert" data-testid="gen-quantity-error">
              {qtyValid.error}
            </div>
          )}
        </div>
      )}

      {/* Primary Style / Difficulty / Format Selectors */}
      {selectFields.length > 0 && (
        <div className="gen-select-grid">
          {selectFields.map((field) => (
            <div key={field.id}>
              <label className="field-label" htmlFor={field.id}>
                {field.label}
              </label>
              <select
                id={field.id}
                className="text-input"
                value={field.value}
                onChange={(e) => field.onChange(field.valueAsNumber ? Number(e.target.value) : e.target.value)}
              >
                {field.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}

      {/* Multi-Choice Format Pills */}
      {multiChoice && (
        <div className="doc-selector-row">
          <span className="field-label">{multiChoice.label}:</span>
          {multiChoice.options.map((opt) => {
            const selected = multiChoice.selected.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                className={`doc-scope-pill ${selected ? 'selected' : ''}`}
                aria-pressed={selected}
                onClick={() => multiChoice.onToggle(opt.id)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Collapsible Advanced Options (Hints / Examples / Focus Sections) */}
      {(toggles.length > 0 || onChangeFocusSections) && (
        <div className="gen-advanced-wrap">
          <button
            type="button"
            className="text-link-btn gen-advanced-toggle"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((o) => !o)}
          >
            <SlidersHorizontal size={13} />
            <span>Custom options &amp; source focus</span>
            {advancedOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </button>

          {advancedOpen && (
            <div className="gen-advanced-drawer">
              {toggles.length > 0 && (
                <div className="gen-toggles-grid">
                  {toggles.map((tg) => (
                    <label key={tg.id} className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={Boolean(tg.checked)}
                        onChange={(e) => tg.onChange(e.target.checked)}
                      />
                      <span>{tg.label}</span>
                    </label>
                  ))}
                </div>
              )}

              {onChangeFocusSections && (
                <div className="gen-focus-sections">
                  <label className="field-label" htmlFor="gen-focus-sec-input">
                    Focus Topics or Handout Sections (optional, comma-separated)
                  </label>
                  <input
                    id="gen-focus-sec-input"
                    type="text"
                    className="text-input input-compact"
                    value={focusSectionsValue}
                    onChange={(e) => onChangeFocusSections(e.target.value)}
                    placeholder="e.g., Lab 2, OSPF, Linear Regression"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live Chunked Progress & Safe Cancellation */}
      {progress && (progress.active || progress.warningMessage) && (
        <div className="gen-progress-card" role="status" aria-live="polite" data-testid="gen-progress-card">
          {progress.active && (
            <div className="gen-progress-row">
              <div className="gen-progress-copy">
                <strong className="mono-num">
                  Generated {progress.generatedCount || 0} of {progress.requestedCount}…
                </strong>
                <small className="muted-sm">
                  Batch {Math.max(1, progress.batchesCompleted || 0)} of {Math.max(1, progress.batchesTotal || 1)} · Verified &amp; deduplicated
                </small>
                <div className="continue-bar-track">
                  <div
                    className="continue-bar-fill"
                    style={{
                      width: `${progress.requestedCount ? Math.min(100, Math.round(((progress.generatedCount || 0) / progress.requestedCount) * 100)) : 10}%`,
                    }}
                  />
                </div>
              </div>
              {progress.onCancel && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={progress.onCancel}
                  data-testid="cancel-generation-btn"
                >
                  <Square size={12} />
                  <span>Cancel</span>
                </button>
              )}
            </div>
          )}
          {progress.warningMessage && (
            <div className="gen-partial-notice" data-testid="gen-partial-notice">
              {progress.warningMessage}
            </div>
          )}
        </div>
      )}
    </HybridCard>
  );
}
