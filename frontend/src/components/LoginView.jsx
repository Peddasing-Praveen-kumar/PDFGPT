import React, { Suspense, lazy, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import WorkshopLogo from './bento/WorkshopLogo';
import KnowledgeCube from './spatial/KnowledgeCube';
import { FloatingDocumentStack, FloatingScoreTile, FloatingVerifiedPill } from './spatial/FloatingDocument';
import { MotionButton, MotionIcon, MotionText, useMotionPreferences } from './motion/MotionEngine';
import { detectWebGLSupport } from './spatial/three/webglCapability';
import { loginDemoStudent, loginStudent, registerStudent } from '../api';

const ThreeLoginScene = lazy(() => import('./spatial/three/ThreeLoginScene'));

export default function LoginView({
  authMeta = {},
  onAuthSuccess,
  onContinueLocal,
}) {
  const [mode, setMode] = useState('signin'); // 'signin' | 'register'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const authRequired = Boolean(authMeta?.auth_required);
  const demoEnabled = Boolean(authMeta?.demo_login_enabled);
  const demoAccounts = Array.isArray(authMeta?.demo_accounts) ? authMeta.demo_accounts : [];
  const { allowHeroWebGL } = useMotionPreferences();
  const useThreeLogin = allowHeroWebGL && detectWebGLSupport();

  const loginSpatialFallback = (
    <div className="login-3d-stage">
      <FloatingScoreTile label="A+" caption="Quiz mastery" className="login-float-score" />
      <FloatingDocumentStack countLabel="PDF" className="login-float-docs" />
      <KnowledgeCube size={142} className="login-center-cube" interactive />
      <FloatingVerifiedPill label="Isolated & Cited" className="login-float-verified" />
    </div>
  );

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
    <div className="login-spatial-shell" data-testid="login-view">
      <div className="login-split-card depth-level-3">
        {/* Left Spatial Scene Panel */}
        <section className="login-visual-panel" aria-label="Workshop AI spatial workspace preview">
          <div className="login-brand-row login-stagger-item" style={{ '--login-step': 0 }}>
            <WorkshopLogo size={36} inverted sweep />
          </div>

          <div className="login-hero-copy login-ember-framed-copy login-stagger-item" style={{ '--login-step': 1 }}>
            <span className="login-universe-tag">Workshop AI · Ember 3D Edition</span>
            <h1>
              <MotionText variant="mask" delayMs={120}>Knowledge starts here.</MotionText>
            </h1>
            <p className="login-core-assurance">Your notes. Your scores. Only yours.</p>
            <p>Your notes. Your progress. Your learning space.</p>
          </div>

          {useThreeLogin ? (
            <div className="login-three-wrap">
              <Suspense fallback={loginSpatialFallback}>
                <ThreeLoginScene fallback={loginSpatialFallback} submitting={submitting} />
              </Suspense>
              <div className="login-spatial-pill-row" aria-label="Workspace highlights">
                <span className="login-micro-badge">PDF &amp; TXT</span>
                <span className="login-micro-badge">Cited Q&amp;A</span>
                <span className="login-micro-badge">SM-2 Review</span>
                <span className="login-micro-badge">Argon2id Private</span>
              </div>
            </div>
          ) : (
            loginSpatialFallback
          )}
        </section>

        {/* Right Calm White Authentication Panel */}
        <section className="login-auth-panel" aria-label="Student authentication">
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

            <h2>{mode === 'signin' ? 'Welcome back' : 'Create student workspace'}</h2>
            <p className="muted-sm">
              {mode === 'signin'
                ? 'Verified Argon2id session authentication keeps every student workspace private.'
                : 'New accounts receive an isolated private library with zero inherited handouts.'}
            </p>
          </div>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            {mode === 'register' && (
              <div className="login-field-group login-stagger-item" style={{ '--login-step': 1 }}>
                <label className="field-label" htmlFor="login-name">
                  Student name
                </label>
                <input
                  id="login-name"
                  type="text"
                  className="login-input"
                  placeholder="Aarav Sharma"
                  autoComplete="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={submitting}
                />
              </div>
            )}

            <div className="login-field-group login-stagger-item" style={{ '--login-step': 2 }}>
              <label className="field-label" htmlFor="login-email">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                className="login-input"
                placeholder="you@student.edu"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="login-field-group login-stagger-item" style={{ '--login-step': 3 }}>
              <label className="field-label" htmlFor="login-password">
                Password
              </label>
              <div className="login-password-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  className="login-input login-password-input"
                  placeholder={mode === 'register' ? 'At least 8 characters (letter + number)' : 'Your password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                  required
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

            <MotionButton
              type="submit"
              variant="graphite"
              size="lg"
              loading={submitting}
              disabled={submitting}
              aria-busy={submitting}
              className="login-submit-btn login-stagger-item"
              style={{ '--login-step': 4 }}
              icon={<Lock size={15} />}
              iconKey={submitting ? 'submitting' : mode === 'register' ? 'register' : 'signin'}
              trailingIcon={!submitting ? <ArrowRight size={15} /> : null}
              data-testid="login-submit-btn"
            >
              {submitting
                ? mode === 'register'
                  ? 'Creating private workspace…'
                  : 'Signing in…'
                : mode === 'register'
                  ? 'Create account'
                  : 'Sign in'}
            </MotionButton>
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
        </section>
      </div>
    </div>
  );
}
