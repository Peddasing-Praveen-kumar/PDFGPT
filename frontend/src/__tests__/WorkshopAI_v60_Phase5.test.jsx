import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import AnalyticsView from '../components/AnalyticsView';
import ConceptLabView from '../components/ConceptLabView';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 5: Command Palette, Deterministic Concept Labs & Adaptive Analytics', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('opens Command Palette via Ctrl+K, filters commands, navigates views, and closes on Escape', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/health')) {
          return jsonResponse({
            status: 'ok',
            embedding_model: 'all-MiniLM-L6-v2',
            default_groq_model: 'openai/gpt-oss-20b',
            groq_key_configured: true,
            features: { concept_labs: true, whisper_transcription: true, public_research: true },
          });
        }
        if (url.includes('/api/documents')) return jsonResponse([]);
        if (url.includes('/api/conversations')) return jsonResponse([]);
        if (url.includes('/api/models')) return jsonResponse({ checked_live: false, candidates: [] });
        return jsonResponse({});
      })
    );

    render(<App />);
    await waitFor(() => {
      expect(screen.getByTestId('command-palette-trigger')).toBeInTheDocument();
    });

    // Open via Ctrl+K shortcut
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByTestId('command-palette')).toBeInTheDocument();

    const searchInput = screen.getByTestId('command-palette-input');
    fireEvent.change(searchInput, { target: { value: 'Concept Labs' } });
    expect(screen.queryByRole('button', { name: /Interactive Concept Labs/i })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'Quiz Lab' } });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Smart Quiz Lab/i })).toBeInTheDocument();
    });

    // Open again via trigger button & close with Escape
    fireEvent.click(screen.getByTestId('command-palette-trigger'));
    expect(screen.getByTestId('command-palette')).toBeInTheDocument();
    fireEvent.keyDown(screen.getByTestId('command-palette-input'), { key: 'Escape' });
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();
  });

  it('runs deterministic CIDR subnetting, Regression dropna toggle, and BFS/DFS stepper inside ConceptLabView', () => {
    render(<ConceptLabView activeDoc={null} documents={[]} />);

    // Default /26 CS 305 lab values
    expect(screen.getByTestId('concept-lab-subnet')).toHaveTextContent('192.168.10.0/26');
    expect(screen.getByTestId('concept-lab-subnet')).toHaveTextContent('255.255.255.192');
    expect(screen.getByTestId('concept-lab-subnet')).toHaveTextContent('62 usable / 64 total');

    // Switch to Regression & dropna lab
    fireEvent.click(screen.getByRole('button', { name: /Linear Regression & dropna/i }));
    expect(screen.getByTestId('concept-lab-regression')).toHaveTextContent('9 retained · 2 dropped');
    fireEvent.click(screen.getByTestId('dropna-toggle'));
    expect(screen.getByTestId('concept-lab-regression')).toHaveTextContent('11 retained · 0 dropped');

    // Switch to BFS / DFS Stepper
    fireEvent.click(screen.getByRole('button', { name: /BFS \/ DFS Stepper/i }));
    fireEvent.click(screen.getByTestId('graph-next-step'));
    expect(screen.getByTestId('concept-lab-graph')).toHaveTextContent('Visit A');
  });

  it('displays transparent rule-explained adaptive actions in AnalyticsView', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/analytics')) {
          return jsonResponse({
            documents_count: 1,
            passages_count: 12,
            conversations_count: 1,
            recovery_sessions_count: 1,
            recovery_completion_pct: 50,
            quiz_attempts_count: 1,
            average_quiz_score_pct: 40,
            flashcards_total: 4,
            flashcards_reviewed: 1,
            topic_performance: [{ topic: 'OSPF', quiz_avg_pct: 40, attempts: 1 }],
            weak_topics: ['OSPF'],
            recommendations: ['Review OSPF'],
            adaptive_actions: [
              {
                rule_id: 'quiz_below_70_threshold',
                priority: 'high',
                action: 'Reinforce OSPF in AI Tutor & Flashcards',
                reason: 'Triggered because recorded quiz accuracy for OSPF is below the 70% threshold.',
                target_view: 'studio',
              },
            ],
          });
        }
        return jsonResponse({});
      })
    );

    const onNavigate = vi.fn();
    render(<AnalyticsView theme="light" onNavigate={onNavigate} />);

    await waitFor(() => {
      expect(screen.getByTestId('adaptive-actions-list')).toBeInTheDocument();
    });
    expect(screen.getByText(/below the 70% threshold/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open studio/i }));
    expect(onNavigate).toHaveBeenCalledWith('studio');
  });
});
