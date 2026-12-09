import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, UserPlus } from 'lucide-react';
import { StudioLearningLogo } from './retro/LiquidGlass';
import { HybridCard, PaperGlassLogin } from './ui/PaperGlass';
import LiquidWaveButton from './retro/LiquidWaveButton';
import { LayeredIllustration } from './retro/LayeredIllustration';
import { MotionIcon, MotionText, useMotionPreferences } from './motion/MotionEngine';

const IS_TEST_ENV =
  (typeof import.meta !== 'undefined' && import.meta.env?.MODE === 'test') ||
  (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || ''));
import {
  completePasswordReset,
  loginStudent,
  registerStudent,
  requestPasswordReset,
  validatePasswordResetToken,
} from '../api';

const LazyLoginLiquidScene3D = lazy(() =>
  import('./retro/StudioHeroScene3D').then((m) => ({ default: m.LoginLiquidScene3D })),
);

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
      <div className="mx-auto w-full max-w-[140px]" aria-hidden="true">
        <LayeredIllustration variant="flashcards" compact />
      </div>

      <div
        className="retro-login-3d-cards"
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
        aria-hidden="true"
      >
        <div className="retro-3d-card retro-card-back bg-[#60A5FA] border-[3px] border-black shadow-[4px_4px_0px_#000]">
          <div className="retro-3d-card-kicker text-black font-bold">VISUAL LESSON</div>
          <div className="retro-3d-mini-nodes">
            <span className="n-hub" />
            <span className="n-sat s1" />
            <span className="n-sat s2" />
            <span className="n-sat s3" />
          </div>
        </div>

        <div className="retro-3d-card retro-card-mid bg-[#FACC15] border-[3px] border-black shadow-[4px_4px_0px_#000]">
          <div className="retro-3d-card-kicker text-black font-bold">QUIZ LAB</div>
          <div className="retro-3d-bars">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="retro-3d-card retro-card-front bg-white border-[3px] border-black shadow-[4px_4px_0px_#000]">
          <div className="retro-3d-card-top">
            <span className="retro-3d-card-kicker text-black font-bold">PDF</span>
            <span className="retro-3d-starburst text-[#F472B6]">✶</span>
          </div>
          <div className="retro-3d-lines">
            <span />
            <span />
            <span className="short" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginView({
  onAuthSuccess,
  initialResetToken = '',
  onClearResetToken,
  authMeta = {},
}) {
  void authMeta;
  const [mode, setMode] = useState(initialResetToken ? 'reset' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [infoMessage, setInfoMessage] = useState('');
  const [resetTokenStatus, setResetTokenStatus] = useState(
    initialResetToken ? 'checking' : 'idle'
  );
  const { allowHeroWebGL, reducedMotion } = useMotionPreferences();
  const useWebGLLogin = allowHeroWebGL && !reducedMotion && !IS_TEST_ENV;

  useEffect(() => {
    const tok = (initialResetToken || '').trim();
    if (!tok) return undefined;
    let active = true;
    setMode('reset');
    setError(null);
    setInfoMessage('');
    setResetTokenStatus('checking');
    validatePasswordResetToken(tok)
      .then(() => {
        if (active) setResetTokenStatus('valid');
      })
      .catch((err) => {
        if (active) {
          setResetTokenStatus('invalid');
          setError(err?.message || 'This password reset link is invalid or has expired.');
        }
      });
    return () => {
      active = false;
    };
  }, [initialResetToken]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMessage('');
    if (nextMode !== 'reset' && initialResetToken) {
      onClearResetToken?.();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setInfoMessage('');

    if (mode === 'forgot') {
      const cleanEmail = email.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setError('Enter the email address associated with your account.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await requestPasswordReset({ email: cleanEmail });
        setInfoMessage(
          res?.message ||
            'If an account matches that email, password reset instructions have been sent.'
        );
      } catch (err) {
        setError(err?.message || 'Could not process your password reset request right now.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'reset') {
      if (!password) {
        setError('Enter a new password.');
        return;
      }
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
        setError('Password must be at least 8 characters including a letter and digit.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await completePasswordReset({
          token: initialResetToken,
          newPassword: password,
        });
        setPassword('');
        setConfirmPassword('');
        setResetTokenStatus('completed');
        setInfoMessage(
          res?.message || 'Your password has been reset. Sign in with your new password.'
        );
        onClearResetToken?.();
      } catch (err) {
        setError(err?.message || 'This password reset link is invalid or has expired.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter a valid student email address.');
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }
    if (mode === 'register' && (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password))) {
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

  return (
    <PaperGlassLogin className="min-h-screen w-full flex items-center justify-center p-4 bg-dots relative overflow-hidden">
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div className="pg-blob pg-blob--blue pg-blob-pulse" />
        <div className="pg-blob pg-blob--pink pg-blob-pulse-delayed" />
      </div>
      <div className="login-spatial-shell retro-login-shell relative z-10" data-testid="login-view">
        <div className="login-split-card retro-login-split depth-level-3">
          {/* Left Paper Glass Showcase Pane */}
          <section className="login-visual-panel retro-login-visual bg-[#EFF6FF]/70 dark:bg-slate-900/75" aria-label="PDFGPT workspace preview">
            <div className="login-brand-row login-stagger-item" style={{ '--login-step': 0 }}>
              <StudioLearningLogo compact />
            </div>

            <div className="login-hero-copy login-ember-framed-copy login-stagger-item" style={{ '--login-step': 1 }}>
              <h1 className="retro-login-display">
                <MotionText variant="mask" delayMs={180}>
                  LEARN BEYOND <span className="retro-accent-orange">THE NOTES.</span>
                </MotionText>
              </h1>
              <p className="login-core-assurance">
                Your notes, active recall, and progress in one focused workspace.
              </p>
            </div>

            <div
              className="login-three-wrap login-3d-entrance rounded-3xl border-[3px] border-black bg-white/75 p-2 shadow-[4px_4px_0px_#000]"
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
            </div>
          </section>

          {/* Right Paper Glass Authentication Panel */}
          <HybridCard
            as="section"
            interactive={false}
            delay={0.08}
            className="login-auth-panel retro-login-form-pane bg-white/85 dark:bg-slate-900/90"
            aria-label="Student authentication"
          >
          <div className="login-auth-header">
            {(mode === 'signin' || mode === 'register') && (
              <div className="login-mode-tabs" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  className={`login-mode-tab ${mode === 'signin' ? 'active' : ''}`}
                  onClick={() => switchMode('signin')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  className={`login-mode-tab ${mode === 'register' ? 'active' : ''}`}
                  onClick={() => switchMode('register')}
                >
                  <UserPlus size={14} />
                  <span>Create account</span>
                </button>
              </div>
            )}
            <h2>
              {mode === 'register'
                ? 'Create account'
                : mode === 'forgot'
                  ? 'Reset your password'
                  : mode === 'reset'
                    ? 'Set a new password'
                    : 'Welcome back'}
            </h2>
            <p>
              {mode === 'register'
                ? 'Set up your personal workspace for handouts, quizzes, and study notes.'
                : mode === 'forgot'
                  ? 'Enter your email address and we will send a single-use reset link if an account exists.'
                  : mode === 'reset'
                    ? 'Choose a strong new password with at least 8 characters, including a letter and digit.'
                    : 'Sign in with your account email and password to continue.'}
            </p>
          </div>

          {mode === 'reset' && resetTokenStatus === 'checking' ? (
            <div className="login-reset-status" role="status" data-testid="reset-validating">
              Validating your reset link…
            </div>
          ) : mode === 'reset' && resetTokenStatus === 'invalid' ? (
            <div className="login-form" data-testid="reset-invalid-panel">
              {error && (
                <div className="login-error-banner" role="alert" data-testid="reset-invalid-banner">
                  <AlertCircle size={15} />
                  <span>{error}</span>
                </div>
              )}
              <div className="login-recovery-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => switchMode('forgot')}
                >
                  Request a new reset link
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => switchMode('signin')}
                >
                  <ArrowLeft size={14} />
                  <span>Back to sign in</span>
                </button>
              </div>
            </div>
          ) : mode === 'reset' && resetTokenStatus === 'completed' ? (
            <div className="login-form" data-testid="reset-completed-panel">
              {infoMessage && (
                <div className="login-success-banner" role="status" data-testid="reset-success-banner">
                  <CheckCircle2 size={15} />
                  <span>{infoMessage}</span>
                </div>
              )}
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="reset-done-signin-btn"
                onClick={() => switchMode('signin')}
              >
                Sign in with new password
              </button>
            </div>
          ) : (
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

              {(mode === 'signin' || mode === 'register' || mode === 'forgot') && (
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
              )}

              {(mode === 'signin' || mode === 'register' || mode === 'reset') && (
                <div className="login-field-group login-stagger-item" style={{ '--login-step': 3 }}>
                  <div className="login-label-row">
                    <label htmlFor="login-password">
                      {mode === 'reset' ? 'New password' : 'Password'}
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        className="login-forgot-link"
                        data-testid="forgot-password-link"
                        onClick={() => switchMode('forgot')}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="login-password-wrap">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      className="login-input login-password-input"
                      autoComplete={mode === 'register' || mode === 'reset' ? 'new-password' : 'current-password'}
                      placeholder={mode === 'reset' ? 'New strong password' : 'Your password'}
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
              )}

              {mode === 'reset' && (
                <label className="login-field-group login-stagger-item" style={{ '--login-step': 3.5 }} htmlFor="reset-confirm-password">
                  <span>Confirm new password</span>
                  <input
                    id="reset-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    className="login-input"
                    autoComplete="new-password"
                    placeholder="Re-enter your new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={submitting}
                  />
                </label>
              )}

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
                  {mode === 'signin' && (
                    <button
                      type="button"
                      className="login-forgot-link"
                      onClick={() => switchMode('forgot')}
                      style={{ marginLeft: 'auto' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
              )}

              {infoMessage && (
                <div
                  className="login-success-banner"
                  role="status"
                  aria-live="polite"
                  data-testid="forgot-success-banner"
                >
                  <CheckCircle2 size={15} />
                  <span>{infoMessage}</span>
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
                      : mode === 'forgot'
                        ? 'Sending reset link…'
                        : mode === 'reset'
                          ? 'Updating password…'
                          : 'Signing in…'
                    : mode === 'register'
                      ? 'Create account'
                      : mode === 'forgot'
                        ? 'Send reset link'
                        : mode === 'reset'
                          ? 'Reset password'
                          : 'Sign in'
                }
                hoverLabel={
                  mode === 'register'
                    ? 'Launch Studio'
                    : mode === 'forgot'
                      ? 'Send Email'
                      : mode === 'reset'
                        ? 'Save Password'
                        : 'Enter Studio'
                }
                loadingLabel={
                  mode === 'register'
                    ? 'Creating private workspace…'
                    : mode === 'forgot'
                      ? 'Sending reset link…'
                      : mode === 'reset'
                        ? 'Updating password…'
                        : 'Signing in…'
                }
                aria-label={
                  mode === 'register'
                    ? 'Create account'
                    : mode === 'forgot'
                      ? 'Send reset link'
                      : mode === 'reset'
                        ? 'Reset password'
                        : 'Sign in'
                }
                icon={mode === 'forgot' ? <Mail size={15} /> : mode === 'reset' ? <KeyRound size={15} /> : <Lock size={15} />}
                className="login-submit-btn login-stagger-item"
                data-testid={
                  mode === 'forgot'
                    ? 'forgot-submit-btn'
                    : mode === 'reset'
                      ? 'reset-submit-btn'
                      : 'login-submit-btn'
                }
              />

              {mode === 'forgot' && (
                <button
                  type="button"
                  className="login-back-link"
                  data-testid="back-to-signin-link"
                  onClick={() => switchMode('signin')}
                >
                  <ArrowLeft size={14} />
                  <span>Back to sign in</span>
                </button>
              )}
            </form>
          )}
          </HybridCard>
        </div>
      </div>
    </PaperGlassLogin>
  );
}
