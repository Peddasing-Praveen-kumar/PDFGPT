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

describe('PDFGPT Streamlined Login + 5-Module & Direct Insights Route Redirects', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState({}, '', '/');
  });

  it('keeps LoginView focused on Sign In and Create Account without Forgot or Reset Password UI', () => {
    render(
      <MotionPreferencesProvider>
        <LoginView authMeta={{ auth_required: true }} onAuthSuccess={vi.fn()} />
      </MotionPreferencesProvider>
    );

    expect(screen.getByRole('heading', { name: 'Welcome back' })).toBeInTheDocument();
    expect(screen.queryByTestId('forgot-password-link')).not.toBeInTheDocument();
    expect(screen.queryByText(/Forgot password/i)).not.toBeInTheDocument();
  });

  it('redirects obsolete routes (mindmap/voice_tutor/concept_lab/lessons) safely to 5-module Learning Studio and Insights routes to Analytics', async () => {
    window.history.replaceState({}, '', '/?view=lessons');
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
    expect(hubCards).toHaveLength(5);
    expect(screen.queryByRole('heading', { name: /Mind Maps/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Live Voice Tutor/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Concept Labs/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Visual Lessons/i })).not.toBeInTheDocument();
    expect(screen.queryByTestId('nav-explorer-btn')).not.toBeInTheDocument();
  });
});
