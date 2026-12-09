import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from '../App';
import LoginView from '../components/LoginView';
import FlashcardsView from '../components/FlashcardsView';
import { MotionPreferencesProvider } from '../components/spatial/MotionPreferences';
import SpatialLab3DScene from '../components/spatial/SpatialLab3DScene';

function jsonRes(body, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

describe('Workshop AI 7.0: Spatial Intelligence, Real Login & 3D Interactions', () => {
  it('renders 3D LoginView scene, password show/hide toggle, error handling, and strict production lock', async () => {
    const fetchMock = vi.fn((url, options) => {
      if (url.endsWith('/api/auth/login')) {
        const parsed = JSON.parse(options.body);
        if (parsed.password === 'WrongPass99') {
          return jsonRes({ error_type: 'invalid_credentials', message: 'Invalid email or password.' }, 401);
        }
        return jsonRes({
          authenticated: true,
          user: {
            user_id: 'usr_1',
            email: parsed.email,
            display_name: 'Priya',
            default_workspace_id: 'ws_u_1',
          },
          csrf_token: 'csrf_tok_1',
        });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const onSuccess = vi.fn();

    render(
      <MotionPreferencesProvider>
        <LoginView
          authMeta={{ auth_required: true, demo_login_enabled: false, demo_accounts: [] }}
          onAuthSuccess={onSuccess}
        />
      </MotionPreferencesProvider>
    );

    expect(screen.getByText('Your notes, active recall, and progress in one focused workspace.')).toBeInTheDocument();
    expect(screen.getByText(/LEARN BEYOND/i)).toBeInTheDocument();

    // Clean Sign-In hides demo switcher, local bypass, decorative sticker, and crypto jargon
    expect(screen.queryByTestId('demo-accounts-box')).not.toBeInTheDocument();
    expect(screen.queryByTestId('continue-local-workspace')).not.toBeInTheDocument();
    expect(screen.queryByText('PAPER GLASS')).not.toBeInTheDocument();
    expect(screen.queryByText(/Argon2id/i)).not.toBeInTheDocument();

    // Show/hide password toggle works
    const pwInput = screen.getByLabelText('Password');
    expect(pwInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
    expect(pwInput).toHaveAttribute('type', 'text');

    // Server wrong-password rejection surfaces clearly
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'priya@uni.edu' } });
    fireEvent.change(pwInput, { target: { value: 'WrongPass99' } });
    fireEvent.click(screen.getByTestId('login-submit-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('login-error')).toHaveTextContent('Invalid email or password.');
    });
    expect(onSuccess).not.toHaveBeenCalled();

    // Valid password logs in cleanly
    fireEvent.change(pwInput, { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByTestId('login-submit-btn'));
    await waitFor(() => {
      expect(onSuccess).toHaveBeenCalledTimes(1);
    });
  });

  it('flips two-sided CSS 3D Flashcards safely across rapid clicks & Space key and falls back in Essential mode', async () => {
    window.localStorage.setItem('workshop_ai_graphics_mode', 'balanced');
    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/flashcards')) {
        return jsonRes([
          {
            card_id: 'fc_3d_1',
            topic: 'TCP',
            difficulty: 'medium',
            interval_days: 3,
            repetitions: 1,
            front: 'What three flags complete the TCP handshake?',
            back: 'SYN, SYN-ACK, and ACK.',
            citations: [],
          },
        ]);
      }
      return jsonRes({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MotionPreferencesProvider>
        <FlashcardsView activeDoc={{ doc_id: 'd1', filename: 'cn.pdf' }} documents={[]} modelId="openai/gpt-oss-20b" />
      </MotionPreferencesProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('What three flags complete the TCP handshake?')).toBeInTheDocument();
    });
    // Both 3D faces exist in DOM simultaneously with distinct backface containers
    expect(screen.getByText('SYN, SYN-ACK, and ACK.')).toBeInTheDocument();

    const btn = screen.getByRole('button', { name: /Flashcard question side/i });
    expect(btn).toHaveAttribute('aria-pressed', 'false');

    // Rapid double + triple flip stability check
    fireEvent.click(btn);
    expect(btn).toHaveClass('flipped');
    expect(btn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(btn);
    expect(btn).not.toHaveClass('flipped');
    fireEvent.keyDown(window, { key: ' ' });
    expect(btn).toHaveAttribute('aria-pressed', 'true');

    // Essential mode sets non-animated flat-flip fallback
    window.localStorage.setItem('workshop_ai_graphics_mode', 'essential');
    render(
      <MotionPreferencesProvider>
        <FlashcardsView activeDoc={{ doc_id: 'd1', filename: 'cn.pdf' }} documents={[]} modelId="openai/gpt-oss-20b" />
      </MotionPreferencesProvider>
    );
    await waitFor(() => {
      const btns = screen.getAllByRole('button', { name: /Flashcard question side/i });
      expect(btns[btns.length - 1]).toHaveClass('flat-flip');
    });
    window.localStorage.setItem('workshop_ai_graphics_mode', 'balanced');
  });

  it('activates static SVG fallback smoothly when WebGL is unavailable in Concept Lab 3D scene', () => {
    render(
      <MotionPreferencesProvider>
        <SpatialLab3DScene lab="subnet" subnetData={{ network: '192.168.10.0' }} />
      </MotionPreferencesProvider>
    );

    // jsdom lacks WebGL -> automatically shows accessible static SVG fallback cleanly
    expect(screen.getByTestId('spatial-lab-static-fallback')).toBeInTheDocument();
  });

  it('launches LoginView on auth-enabled backend, signs in to personalized Overview, toggles graphics quality, and signs out', async () => {
    let signedInUser = null;
    window.sessionStorage.removeItem('workshop_ai_local_guest');
    window.localStorage.removeItem('workshop_ai_workspace_id');

    const fetchMock = vi.fn((url) => {
      if (url.endsWith('/api/health')) {
        return jsonRes({
          status: 'ok',
          embedding_model: 'sentence-transformers/all-MiniLM-L6-v2',
          default_groq_model: 'openai/gpt-oss-20b',
          groq_key_configured: true,
          active_document: signedInUser ? { doc_id: 'doc_os', filename: 'OS_Notes.pdf', passage_count: 14, source_type: 'pdf', passages: [] } : null,
          document_count: signedInUser ? 1 : 0,
          features: {
            whisper_transcription: true,
            public_research: true,
            concept_labs: true,
            auth_available: true,
            auth_required: false,
            demo_login_enabled: true,
          },
        });
      }
      if (url.endsWith('/api/auth/me')) {
        return jsonRes({
          authenticated: Boolean(signedInUser),
          user: signedInUser,
          csrf_token: signedInUser ? 'csrf_demo_1' : null,
          auth_required: false,
          demo_login_enabled: true,
          demo_accounts: [{ email: 'aarav@student.edu', display_name: 'Aarav' }],
        });
      }
      if (url.endsWith('/api/auth/login') || url.endsWith('/api/auth/demo')) {
        signedInUser = {
          user_id: 'usr_demo_aarav',
          email: 'aarav@student.edu',
          display_name: 'Aarav',
          default_workspace_id: 'ws_demo_aarav',
        };
        return jsonRes({ authenticated: true, user: signedInUser, csrf_token: 'csrf_demo_1' });
      }
      if (url.endsWith('/api/auth/logout')) {
        signedInUser = null;
        return jsonRes({ authenticated: false, user: null });
      }
      if (url.endsWith('/api/documents?include_passages=false')) {
        return jsonRes(signedInUser ? [{ doc_id: 'doc_os', filename: 'OS_Notes.pdf', passage_count: 14, source_type: 'pdf', is_active: true }] : []);
      }
      if (url.endsWith('/api/analytics')) {
        return jsonRes({
          documents_count: 1,
          passages_count: 14,
          recovery_sessions_count: 0,
          recovery_completion_pct: 0,
          average_quiz_score_pct: 40,
          quiz_attempts_count: 2,
          flashcards_reviewed: 2,
          flashcards_total: 6,
          topic_performance: [{ topic: 'Deadlock', quiz_avg_pct: 40, attempts: 2 }],
          adaptive_actions: [{ title: 'Revise Deadlock', reason: '40% quiz accuracy recorded.', target_view: 'flashcards' }],
          recent_recovery: [],
        });
      }
      if (url.endsWith('/api/conversations') || url.endsWith('/api/models?refresh=false')) {
        return jsonRes([]);
      }
      return jsonRes({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    await waitFor(() => {
      expect(screen.getByTestId('login-view')).toBeInTheDocument();
    });

    fireEvent.change(document.getElementById('login-email'), { target: { value: 'aarav@student.edu' } });
    fireEvent.change(document.getElementById('login-password'), { target: { value: 'StudentPass123!' } });
    fireEvent.click(screen.getByTestId('login-submit-btn'));

    await waitFor(
      () => {
        expect(screen.getByText(/Aarav\./i)).toBeInTheDocument();
        expect(screen.getByText('Revise Deadlock')).toBeInTheDocument();
      },
      { timeout: 5000 }
    );

    // Settings view holds Spatial Graphics Quality Switcher toggling data-graphics on <html> while hiding 3D tier & model config
    fireEvent.click(screen.getByTestId('graphics-mode-trigger'));
    expect(await screen.findByTestId('settings-view')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('graphics-mode-immersive'));
    expect(document.documentElement.getAttribute('data-graphics')).toBe('immersive');
    expect(screen.queryByTestId('quality-tier-medium')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Active Groq Model ID/i)).not.toBeInTheDocument();

    // Sign out returns cleanly to LoginView
    fireEvent.click(screen.getByTestId('nav-signout-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('login-view')).toBeInTheDocument();
    });
  }, 15000);
});
