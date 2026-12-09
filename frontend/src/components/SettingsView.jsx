import React from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import StudioEditorialBanner from './retro/StudioEditorialBanner';
import { HybridCard } from './ui/PaperGlass';
import {
  GRAPHICS_MODES,
  useMotionPreferences,
} from './motion/MotionEngine';

const MODE_DETAILS = {
  essential: {
    label: 'Essential',
    summary: 'Static high-clarity glass surfaces with zero background particle motion.',
  },
  balanced: {
    label: 'Balanced',
    summary: 'Crisp Framer spring interactions with smooth selective visual scenes.',
  },
  immersive: {
    label: 'Cinematic MAX',
    summary: 'Full multi-layer spatial optical styling and fluid page transitions.',
  },
};

export default function SettingsView({
  theme = 'light',
  onToggleTheme,
}) {
  const {
    graphicsMode,
    setGraphicsMode,
    reducedMotion,
    effectiveMode,
  } = useMotionPreferences();

  return (
    <div className="view-scroll">
      <div className="page-container settings-page-container" data-testid="settings-view">
        <StudioEditorialBanner
          titlePrimary="Workspace"
          titleAccent="Settings"
          description="Configure interface theme and visual motion comfort."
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

          {/* Motion & Visual Comfort */}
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
        </div>
      </div>
    </div>
  );
}
