import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import WorkshopLogo from './bento/WorkshopLogo';
import { computeFibonacciVectors } from './archive/hooks/useSphereLayout';
import { createEditorialSvgDataUrl } from './archive/educationalAssets';
import { MotionButton, MotionIcon, MotionText, useMotionPreferences } from './motion/MotionEngine';
import { loginDemoStudent, loginStudent, registerStudent } from '../api';

const LOGIN_MINI_ITEMS = [
  { label: 'PDF Handouts', tag: 'INDEX', motif: 'notebook' },
  { label: 'Cited Q&A', tag: 'RAG', motif: 'computer' },
  { label: 'Quiz Lab', tag: '1–50', motif: 'quiz' },
  { label: 'Flashcards', tag: 'SM-2', motif: 'flashcards' },
  { label: 'Mind Maps', tag: 'GRAPH', motif: 'mindmap' },
  { label: 'Voice Tutor', tag: 'AUDIO', motif: 'waveform' },
  { label: 'Recovery', tag: 'PLAN', motif: 'timeline' },
  { label: 'Analytics', tag: 'METRICS', motif: 'analytics' },
  { label: 'Concept Labs', tag: 'SIM', motif: 'sculpture' },
];

/**
 * Lightweight CSS 3D Fibonacci Mini-Archive on the Obsidian Login chamber.
 */
function LoginFibonacciStage() {
  const { reducedMotion } = useMotionPreferences();
  const [rot, setRot] = useState({ x: -8, y: 18 });
  const dragRef = useRef(null);

  const vectors = useMemo(() => computeFibonacciVectors(LOGIN_MINI_ITEMS.length), []);
  const cards = useMemo(
    () =>
      LOGIN_MINI_ITEMS.map((item, i) => ({
        ...item,
        v: vectors[i],
        src: createEditorialSvgDataUrl({
          title: item.label,
          tag: item.tag,
          motif: item.motif,
          index: i,
        }),
      })),
    [vectors]
  );

  const R = 104;

  const onPointerMove = (e) => {
    if (reducedMotion) return;
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      setRot({
        x: Math.max(-28, Math.min(28, dragRef.current.rx - dy * 0.2)),
        y: dragRef.current.ry + dx * 0.25,
      });
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setRot({ x: -8 - ny * 14, y: 18 + nx * 24 });
  };

  return (
    <div
      className="login-3d-stage login-fibonacci-stage"
      data-testid="login-fibonacci-stage"
      data-spatial-fallback="true"
      onPointerDown={(e) => {
        dragRef.current = { x: e.clientX, y: e.clientY, rx: rot.x, ry: rot.y };
      }}
      onPointerMove={onPointerMove}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerLeave={() => {
        dragRef.current = null;
      }}
    >
      <div
        className="login-fib-world"
        style={{
          transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
        }}
      >
        {cards.map((c) => (
          <div
            key={c.label}
            className="login-fib-card"
            style={{
              transform: `translate3d(${c.v.x * R}px, ${-c.v.y * R}px, ${c.v.z * R}px) rotateY(${c.v.lon}deg) rotateX(${c.v.lat}deg)`,
            }}
          >
            <img src={c.src} alt={c.label} draggable={false} />
          </div>
        ))}
        <div
          className="login-fib-core"
          style={{
            transform: `rotateY(${-rot.y}deg) rotateX(${-rot.x}deg) translateZ(${R * 0.45}px)`,
          }}
        >
          <span>Archive · </span>
          <span>PDF</span>
        </div>
      </div>

      {/* Preserved core feature indicators for visual clarity and regression parity */}
      <div className="login-quiet-caption mono-num" aria-label="Workspace highlights">
        <span>PDF</span>
        <span>·</span>
        <span>Q&amp;A</span>
        <span>·</span>
        <span>Review</span>
        <span>·</span>
        <span>Argon2id</span>
      </div>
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
    <div className="login-spatial-shell" data-testid="login-view">
      <div className="login-split-card depth-level-3">
        {/* Left Black Editorial Archive Panel */}
        <section className="login-visual-panel" aria-label="Workshop AI spatial workspace preview">
          <div className="login-brand-row login-stagger-item" style={{ '--login-step': 0 }}>
            <WorkshopLogo size={34} inverted sweep />
          </div>

          <div className="login-hero-copy login-ember-framed-copy login-stagger-item" style={{ '--login-step': 1 }}>
            <h1>
              <MotionText variant="mask" delayMs={380}>Your knowledge. Your universe.</MotionText>
            </h1>
            <p className="login-core-assurance">Your notes. Your scores. Only yours.</p>
          </div>

          <div className="login-three-wrap login-3d-entrance">
            <LoginFibonacciStage />
          </div>
        </section>

        {/* Right Editorial Authentication Panel */}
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

            <MotionButton
              type="submit"
              variant="ember-primary"
              size="lg"
              loading={submitting}
              disabled={submitting}
              aria-busy={submitting}
              className="login-submit-btn login-stagger-item"
              style={{ '--login-step': 4 }}
              mountSweepDelayMs={860}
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
