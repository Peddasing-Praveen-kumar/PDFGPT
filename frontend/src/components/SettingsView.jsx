import React from 'react';
import { Cpu, Monitor, Moon, Sparkles, Sun, Zap } from 'lucide-react';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import { HybridCard, PaperGlassButton, PaperGlassInput } from './ui/PaperGlass';
import {
  GRAPHICS_MODES,
  OMEGA_QUALITY_TIERS,
  useMotionPreferences,
} from './motion/MotionEngine';

const MODE_DETAILS = {
  essential: {
    label: 'Essential',
    summary: 'Static high-clarity glass surfaces with zero background particle motion.',
  },
  balanced: {
    label: 'Balanced',
    summary: 'Crisp Framer spring interactions with smooth selective 3D scenes.',
  },
  immersive: {
    label: 'Cinematic MAX',
    summary: 'Full multi-layer spatial optical rendering, fluid transitions, and WebGL depth.',
  },
};

export default function SettingsView({
  theme = 'light',
  onToggleTheme,
  modelId = '',
  defaultModelId = '',
  availableModels = [],
  onModelChange,
}) {
  const {
    graphicsMode,
    setGraphicsMode,
    qualityTier,
    setQualityTier,
    measuredFps,
    reducedMotion,
    effectiveMode,
  } = useMotionPreferences();

  const [draftModel, setDraftModel] = React.useState(modelId);
  const [savedBanner, setSavedBanner] = React.useState('');

  React.useEffect(() => {
    setDraftModel(modelId);
  }, [modelId]);

  const handleSaveModel = (e) => {
    e.preventDefault();
    const cleaned = draftModel.trim() || defaultModelId;
    onModelChange?.(cleaned);
    setSavedBanner(`Model updated to ${cleaned}`);
    window.setTimeout(() => setSavedBanner(''), 2500);
  };

  return (
    <div className="view-scroll">
      <div className="page-container settings-page-container" data-testid="settings-view">
        <StudioEditorialBanner
          titlePrimary="Workspace"
          titleAccent="Settings"
          description="Configure interface theme, rendering fidelity, 3D GPU tier, and active Groq language model."
          illustration="default"
          compact
        />

        <div className="settings-cards-grid">
          {/* Theme Mode Card */}
          <HybridCard as="section" interactive={false} className="settings-panel-card">
            <div className="settings-card-head">
              <span className="haven-icon-circle tone-amber">
                {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
              </span>
              <div>
                <h2>Appearance Theme</h2>
                <p className="muted-sm">Switch cleanly between Paper Glass daylight and Night Study contrast.</p>
              </div>
            </div>

            <div className="settings-option-row">
              <button
                type="button"
                className={`choice-tile-btn ${theme === 'light' ? 'selected' : ''}`}
                aria-pressed={theme === 'light'}
                onClick={() => theme !== 'light' && onToggleTheme?.()}
                data-testid="settings-theme-light"
              >
                <strong>Paper Glass Light</strong>
                <small>Warm dot-grid paper</small>
              </button>
              <button
                type="button"
                className={`choice-tile-btn ${theme === 'dark' ? 'selected' : ''}`}
                aria-pressed={theme === 'dark'}
                onClick={() => theme !== 'dark' && onToggleTheme?.()}
                data-testid="settings-theme-dark"
              >
                <strong>Night Study Dark</strong>
                <small>Deep slate low-glare</small>
              </button>
            </div>
          </HybridCard>

          {/* Spatial Graphics Quality */}
          <HybridCard as="section" interactive={false} className="settings-panel-card">
            <div className="settings-card-head">
              <span className="haven-icon-circle tone-peach">
                <Sparkles size={16} />
              </span>
              <div>
                <h2>Spatial Graphics Quality</h2>
                <p className="muted-sm">
                  Effective mode: <strong style={{ textTransform: 'capitalize' }}>{effectiveMode}</strong>
                </p>
              </div>
            </div>

            {reducedMotion && (
              <div className="settings-notice-bar" role="status">
                OS reduced-motion preference is active; continuous animations stay paused automatically.
              </div>
            )}

            <div className="settings-stack-list" role="radiogroup" aria-label="Graphics quality mode">
              {GRAPHICS_MODES.map((m) => {
                const meta = MODE_DETAILS[m] || { label: m, summary: '' };
                const active = graphicsMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={`settings-radio-row ${active ? 'active' : ''}`}
                    onClick={() => setGraphicsMode(m)}
                    data-testid={`graphics-mode-${m}`}
                  >
                    <div>
                      <strong>{meta.label}</strong>
                      <small>{meta.summary}</small>
                    </div>
                    <span className="pill-subtle">{active ? 'Active' : 'Select'}</span>
                  </button>
                );
              })}
            </div>
          </HybridCard>

          {/* 3D Quality Tier */}
          <HybridCard as="section" interactive={false} className="settings-panel-card">
            <div className="settings-card-head">
              <span className="haven-icon-circle tone-stone">
                <Monitor size={16} />
              </span>
              <div>
                <h2>3D Rendering Tier</h2>
                <p className="muted-sm">Measured frame cadence: <strong className="mono-num">{measuredFps} FPS</strong></p>
              </div>
            </div>

            <div className="quality-tiers-grid" role="group" aria-label="3D rendering quality tier">
              {OMEGA_QUALITY_TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  className={`choice-tile-btn ${qualityTier === tier ? 'selected' : ''}`}
                  aria-pressed={qualityTier === tier}
                  onClick={() => setQualityTier(tier)}
                  data-testid={`quality-tier-${tier}`}
                >
                  <strong>{tier.toUpperCase()}</strong>
                  <small>{tier === 'auto' ? 'Adaptive' : 'Fixed tier'}</small>
                </button>
              ))}
            </div>
          </HybridCard>

          {/* Groq Model Configurator */}
          <HybridCard as="section" interactive={false} className="settings-panel-card">
            <div className="settings-card-head">
              <span className="haven-icon-circle tone-amber">
                <Cpu size={16} />
              </span>
              <div>
                <h2>AI Language Model</h2>
                <p className="muted-sm">Default backend model: <code>{defaultModelId}</code></p>
              </div>
            </div>

            <form className="settings-model-form" onSubmit={handleSaveModel}>
              <label htmlFor="settings-model-id-input" className="field-label">
                Active Groq Model ID
              </label>
              <PaperGlassInput
                id="settings-model-id-input"
                type="text"
                list="settings-groq-model-suggestions"
                value={draftModel}
                onChange={(e) => setDraftModel(e.target.value)}
                placeholder={defaultModelId}
              />
              <datalist id="settings-groq-model-suggestions">
                <option value={defaultModelId} />
                {availableModels.map((m) => {
                  const modelVal = typeof m === 'string' ? m : m?.id;
                  const modelLabel = typeof m === 'string' ? m : m?.label || m?.id;
                  if (!modelVal || modelVal === defaultModelId) return null;
                  return (
                    <option key={modelVal} value={modelVal}>
                      {modelLabel}
                    </option>
                  );
                })}
              </datalist>

              <div className="mini-action-row" style={{ marginTop: 12 }}>
                <PaperGlassButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDraftModel(defaultModelId);
                    onModelChange?.(defaultModelId);
                    setSavedBanner(`Reset to default (${defaultModelId})`);
                    window.setTimeout(() => setSavedBanner(''), 2500);
                  }}
                >
                  Use Default
                </PaperGlassButton>
                <PaperGlassButton type="submit" variant="primary" size="sm" icon={<Zap size={14} />}>
                  Apply Model
                </PaperGlassButton>
              </div>
              {savedBanner && (
                <p className="muted-sm" role="status" style={{ marginTop: 8 }}>
                  {savedBanner}
                </p>
              )}
            </form>
          </HybridCard>
        </div>
      </div>
    </div>
  );
}
