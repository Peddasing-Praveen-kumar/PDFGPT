import React, { Suspense, lazy, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { StudioLearningLogo, LiquidGlassSurface, LiquidWaveEdge } from './retro/LiquidGlass';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { RetroStripedSunset } from './retro/LayeredIllustration';
import { MotionIcon, MotionText, useMotionPreferences } from './motion/MotionEngine';

const IS_TEST_ENV =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));
import { loginDemoStudent, loginStudent, registerStudent } from '../api';

const LazyLoginLiquidScene3D = lazy(() =>
  import('./retro/StudioHeroScene3D').then((m) => ({ default: m.LoginLiquidScene3D })),
);

const LOGIN_MINI_ITEMS = [
  { label: 'PDF Handouts', tag: 'INDEX' },
  { label: 'Cited Q&A', tag: 'RAG' },
  { label: 'Quiz Lab', tag: '1–50' },
  { label: 'Flashcards', tag: 'SM-2' },
  { label: 'Mind Maps', tag: 'GRAPH' },
  { label: 'Voice Tutor', tag: 'AUDIO' },
];

/**
 * Interactive CSS 3D Retro Learning Sculpture on the Login showcase panel.
 */
function LoginRetroStage() {
  const { reducedMotion } = useMotionPreferences();
  const [tilt, setTilt] = useState({ x: -6, y: 12 });
  const dragRef = useRef(null);

  const onPointerMove = (e) => {
    if (reducedMotion) return;
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      setTilt({
        x: Math.max(-18, Math.min(18, dragRef.current.rx - dy * 0.16)),
        y: Math.max(-24, Math.min(24, dragRef.current.ry + dx * 0.2)),
      });
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ x: -6 - ny * 10, y: 12 + nx * 16 });
  };

  return (
    <div
      className="login-3d-stage retro-login-stage"
      data-spatial-fallback="true"
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY, rx: tilt.x, ry: tilt.y };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerLeave={() => {
        dragRef.current = null;
        setTilt({ x: -6, y: 12 });
      }}
    >
      <div className="retro-login-sunset-wrap" aria-hidden="true">
        <RetroStripedSunset size={210} />
      </div>

      <div
        className="retro-login-3d-cards"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
        aria-hidden="true"
      >
        <div className="retro-3d-card retro-card-back">
          <div className="retro-3d-card-kicker">MIND MAP</div>
          <div className="retro-3d-mini-nodes">
            <span className="n-hub" />
            <span className="n-sat s1" />
            <span className="n-sat s2" />
            <span className="n-sat s3" />
          </div>
        </div>

        <div className="retro-3d-card retro-card-mid">
          <div className="retro-3d-card-kicker">VISUAL STUDIO</div>
          <div className="retro-3d-bars">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="retro-3d-card retro-card-front">
          <div className="retro-3d-card-top">
            <span className="retro-3d-card-kicker">PDF</span>
            <span className="retro-3d-starburst">✶</span>
          </div>
          <div className="retro-3d-lines">
            <span />
            <span />
            <span className="short" />
          </div>
        </div>
      </div>

      <LiquidWaveEdge position="bottom" className="retro-login-wave" />
    </div>
  );
}

export default function LoginView({
  authMeta = {},
  onAuthSuccess,
  onContinueLocal,
}) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const { allowHeroWebGL, reducedMotion } = useMotionPreferences();
  const useWebGLLogin = allowHeroWebGL && !reducedMotion && !IS_TEST_ENV;

  const authRequired = Boolean(authMeta?.auth_required);
  const demoEnabled = Boolean(authMeta?.demo_login_enabled);
  const demoAccounts = Array.isArray(authMeta?.demo_accounts) ? authMeta.demo_accounts : [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid student email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    if (mode === 'register' && password.length < 8) {
      setError('Password must be at least 8 characters including a letter and digit.');
      return;
    }

    setSubmitting(true);
    try {
      const payload =
        mode === 'register'
          ? await registerStudent({ email: cleanEmail, password, displayName: displayName.trim() })
          : await loginStudent({ email: cleanEmail, password });
      onAuthSuccess?.(payload);
    } catch (err) {
      setError(err?.message || 'Sign-in failed. Check your credentials and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoClick = async (demoEmail) => {
    setError(null);
    setSubmitting(true);
    try {
      const payload = await loginDemoStudent({ email: demoEmail });
      onAuthSuccess?.(payload);
    } catch (err) {
      setError(err?.message || 'Could not open demo workspace.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login-spatial-shell retro-login-shell" data-testid="login-view">
      <div className="login-split-card retro-login-split depth-level-3">
        {/* Left Atmospheric Optical Glass Showcase Pane */}
        <section className="login-visual-panel retro-login-visual" aria-label="Workshop AI spatial workspace preview">
          <div className="login-brand-row login-stagger-item" style={{ '--login-step': 0 }}>
            <StudioLearningLogo compact />
          </div>

          <div className="login-hero-copy login-ember-framed-copy login-stagger-item" style={{ '--login-step': 1 }}>
            <h1 className="retro-login-display">
              <MotionText variant="mask" delayMs={280}>
                LEARN BEYOND <span className="retro-accent-orange">THE NOTES.</span>
              </MotionText>
            </h1>
            <p className="login-core-assurance">Your notes. Your scores. Only yours.</p>
          </div>

          <div
            className="login-three-wrap login-3d-entrance"
            data-testid="login-fibonacci-stage"
          >
            {useWebGLLogin ? (
              <Suspense fallback={<LoginRetroStage />}>
                <LazyLoginLiquidScene3D
                  submitting={submitting}
                  fallback={<LoginRetroStage />}
                />
              </Suspense>
            ) : (
              <LoginRetroStage />
            )}
            <LiquidWaveEdge position="bottom" className="login-stage-bottom-wave" />
          </div>

          <div className="login-quiet-caption mono-num" aria-label="Workspace highlights">
            <span>PDF</span>
            <span>·</span>
            <span>Q&amp;A</span>
            <span>·</span>
            <span>Review</span>
            <span>·</span>
            <span>Argon2id</span>
            <span>·</span>
            <span>{LOGIN_MINI_ITEMS.length} Studios</span>
          </div>
        </section>

        {/* Right Liquid Glass Authentication Panel */}
        <LiquidGlassSurface
          as="section"
          variant="dialog"
          rippleOnClick
          className="login-auth-panel retro-login-form-pane"
          aria-label="Student authentication"
        >
          <div className="login-auth-header">
            <div className="login-mode-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'signin'}
                className={`login-mode-tab ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setMode('signin');
                  setError(null);
                }}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                className={`login-mode-tab ${mode === 'register' ? 'active' : ''}`}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
              >
                <UserPlus size={14} />
                <span>Create account</span>
              </button>
            </div>
            <h2>{mode === 'register' ? 'Create student account' : 'Welcome back'}</h2>
            <p>
              {mode === 'register'
                ? 'Creates an isolated private workspace with Argon2id session authentication.'
                : 'Verified Argon2id session authentication keeps every student workspace private.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            {mode === 'register' && (
              <label className="login-field-group login-stagger-item" style={{ '--login-step': 1.5 }} htmlFor="login-name">
                <span>Full name</span>
                <input
                  id="login-name"
                  type="text"
                  className="login-input"
                  autoComplete="name"
                  placeholder="e.g., Priya Nair"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={submitting}
                />
              </label>
            )}

            <label className="login-field-group login-stagger-item" style={{ '--login-step': 2 }} htmlFor="login-email">
              <span>Email</span>
              <input
                id="login-email"
                type="email"
                className="login-input"
                autoComplete="email"
                placeholder="you@student.edu"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </label>

            <div className="login-field-group login-stagger-item" style={{ '--login-step': 3 }}>
              <label htmlFor="login-password">Password</label>
              <div className="login-password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-input login-password-input"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="Your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="password-eye-btn"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                >
                  <MotionIcon iconKey={showPassword ? 'hide' : 'show'}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </MotionIcon>
                </button>
              </div>
            </div>

            {error && (
              <div
                key={error}
                className="login-error-banner motion-impact-shake"
                role="alert"
                aria-live="polite"
                data-testid="login-error"
              >
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            )}

            <LiquidWaveButton
              type="submit"
              disabled={submitting}
              loading={submitting}
              initialLabel={
                submitting
                  ? mode === 'register'
                    ? 'Creating private workspace…'
                    : 'Signing in…'
                  : mode === 'register'
                    ? 'Create account'
                    : 'Sign in'
              }
              hoverLabel={mode === 'register' ? 'Launch Studio' : 'Enter Studio'}
              loadingLabel={mode === 'register' ? 'Creating private workspace…' : 'Signing in…'}
              aria-label={
                submitting
                  ? mode === 'register'
                    ? 'Creating account'
                    : 'Signing in'
                  : mode === 'register'
                    ? 'Create account'
                    : 'Sign in'
              }
              icon={<Lock size={15} />}
              className="login-submit-btn login-stagger-item"
              data-testid="login-submit-btn"
            />
          </form>

          {demoEnabled && demoAccounts.length > 0 && (
            <div className="login-demo-callout" data-testid="demo-accounts-box">
              <div className="demo-callout-head">
                <ShieldCheck size={14} />
                <span>
                  Local demo quick-switch (disabled in production). Standard sign-in verifies real Argon2id passwords.
                </span>
              </div>
              <div className="demo-accounts-list">
                {demoAccounts.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    className="demo-student-btn"
                    onClick={() => handleDemoClick(acc.email)}
                    disabled={submitting}
                  >
                    <strong>{acc.display_name}</strong>
                    <span className="mono-num">{acc.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {!authRequired && onContinueLocal && (
            <div className="login-local-bypass">
              <button
                type="button"
                className="text-link-btn"
                onClick={onContinueLocal}
                disabled={submitting}
                data-testid="continue-local-workspace"
              >
                <span>Open local workspace without sign-in</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </LiquidGlassSurface>
      </div>
    </div>
  );
}
