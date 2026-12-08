import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import LoginView from '../components/LoginView';
import { MotionPreferencesProvider } from '../components/spatial/MotionPreferences';

function jsonRes(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('PDFGPT Forgot & Reset Password + 6-Module Route Redirects', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('navigates from Sign In to Forgot Password, validates input, and displays non-enumerating acknowledgment', async () => {
    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/auth/forgot-password')) {
        const body = JSON.parse(options.body);
        expect(body.email).toBe('student@uni.edu');
        return jsonRes({
          accepted: true,
          message: 'If an account matches that email, password reset instructions have been sent.',
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionPreferencesProvider>
        <LoginView authMeta={{ auth_required: true }} onAuthSuccess={vi.fn()} />
      </MotionPreferencesProvider>
    );

    fireEvent.click(screen.getByTestId('forgot-password-link'));
    expect(screen.getByRole('heading', { name: 'Reset your password' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid' } });
    fireEvent.click(screen.getByTestId('forgot-submit-btn'));
    expect(screen.getByTestId('login-error')).toHaveTextContent(/valid|email/i);

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'student@uni.edu' } });
    fireEvent.click(screen.getByTestId('forgot-submit-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('forgot-success-banner')).toHaveTextContent(
        'If an account matches that email, password reset instructions have been sent.'
      );
    });

    fireEvent.click(screen.getByTestId('back-to-signin-link'));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('validates reset token, enforces password strength/match, and completes reset flow', async () => {
    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/auth/reset-password/validate')) {
        const body = JSON.parse(options.body);
        if (body.token === 'expired_token_value_123456') {
          return jsonRes(
            {
              error_type: 'invalid_or_expired_reset_token',
              message: 'This password reset link is invalid or has expired.',
            },
            400
          );
        }
        return jsonRes({ valid: true, expires_at: '2026-12-08T18:00:00+00:00' });
      }
      if (url.endsWith('/api/auth/reset-password')) {
        return jsonRes({
          reset: true,
          message: 'Your password has been reset. Please sign in with your new password.',
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const onClearResetToken = vi.fn();
    const { rerender } = render(
      <MotionPreferencesProvider>
        <LoginView
          authMeta={{ auth_required: true }}
          initialResetToken="expired_token_value_123456"
          onClearResetToken={onClearResetToken}
        />
      </MotionPreferencesProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('reset-invalid-banner')).toHaveTextContent(/invalid or has expired/i);
    });

    rerender(
      <MotionPreferencesProvider>
        <LoginView
          authMeta={{ auth_required: true }}
          initialResetToken="valid_token_value_1234567890"
          onClearResetToken={onClearResetToken}
        />
      </MotionPreferencesProvider>
    );

    await waitFor(() => {
      expect(screen.getByLabelText('New password')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'StrongNew99' } });
    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'Mismatch11' } });
    fireEvent.click(screen.getByTestId('reset-submit-btn'));
    expect(screen.getByTestId('login-error')).toHaveTextContent('Passwords do not match.');

    fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'StrongNew99' } });
    fireEvent.click(screen.getByTestId('reset-submit-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('reset-success-banner')).toBeInTheDocument();
    });
    expect(onClearResetToken).toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('reset-done-signin-btn'));
    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
  });

  it('redirects obsolete routes (mindmap/voice_tutor/concept_lab) safely to 6-module Learning Studio', async () => {
    window.history.replaceState({}, '', '/?view=mindmap');
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonRes({
            status: 'ok',
            embedding_model: 'all-MiniLM-L6-v2',
            default_groq_model: 'openai/gpt-oss-20b',
            groq_key_configured: true,
            features: { auth_available: false, public_research: true, concept_labs: true },
          });
        }
        return jsonRes([]);
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('learning-studio-hub')).toBeInTheDocument();
    });
    expect(screen.getByTestId('retired-module-notice')).toBeInTheDocument();
    const hubCards = document.querySelectorAll('.retro-studio-hub-card');
    expect(hubCards).toHaveLength(6);
    expect(screen.queryByRole('heading', { name: /Mind Maps/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Live Voice Tutor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Concept Labs/i })).not.toBeInTheDocument();
  });
});
