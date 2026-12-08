import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DocumentsView from '../components/DocumentsView';
import LandingView from '../components/LandingView';
import OverviewDashboard from '../components/OverviewDashboard';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 3: Unslop Editorial Layout & Honest Telemetry Cards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('LandingView uses anti-hype headline and clean primary/secondary CTA focus', () => {
    render(
      <LandingView
        onStartLearning={vi.fn()}
        onOpenChat={vi.fn()}
        onTriggerUpload={vi.fn()}
        onOpenPasteModal={vi.fn()}
      />
    );
    expect(screen.getByText('Learn from the workshops you missed.')).toBeInTheDocument();
    expect(screen.queryByText(/Make knowledge your superpower/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Knowledge without limits/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start learning/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upload handout/i })).toBeInTheDocument();
  });

  it('OverviewDashboard replaces meaningless 100% single-PDF donut and greeting fluff with workspace readiness', async () => {
    const singleDoc = {
      doc_id: 'doc_cn1',
      filename: 'CN Lab Manual.pdf',
      source_type: 'pdf',
      page_count: 54,
      passage_count: 200,
      version: 1,
      uploaded_at: '2026-12-07T04:00:00Z',
      passages: [
        {
          passage_id: 'P1',
          location_label: 'Page 1',
          section_title: 'Lab 1: Cabling',
          text: 'Connect T568B patch cable.',
        },
      ],
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.endsWith('/api/analytics')) {
          return jsonResponse({
            documents_count: 1,
            recovery_sessions_count: 0,
            recovery_completion_pct: 0,
            average_quiz_score_pct: null,
            flashcards_reviewed: 0,
            flashcards_total: 0,
            recent_recovery: [],
          });
        }
        return jsonResponse({});
      })
    );

    render(
      <OverviewDashboard
        activeDoc={singleDoc}
        documents={[singleDoc]}
        onNavigate={vi.fn()}
        onTriggerUpload={vi.fn()}
      />
    );

    expect(screen.getByText('Workspace: CN Lab Manual.pdf')).toBeInTheDocument();
    expect(screen.queryByText(/Good morning, learner/i)).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByTestId('source-readiness-summary')).toBeInTheDocument();
    });
    expect(screen.getByText('Active Source Summary')).toBeInTheDocument();
    // Accessible 6-module studio shortcuts present directly on dashboard (removed modules excluded)
    expect(screen.getAllByRole('button', { name: /Quiz Lab/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole('button', { name: /Flashcards/i }).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('button', { name: /Mind Maps/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Recovery Roadmap/i })).toBeInTheDocument();
  });

  it('DocumentsView renders master-detail inspector and windows passage preview cleanly', () => {
    const doc = {
      doc_id: 'doc_cn2',
      filename: 'CN Lab Manual.pdf',
      source_type: 'pdf',
      page_count: 54,
      passage_count: 60,
      size_bytes: 51200,
      version: 1,
      content_hash: 'abcdef1234567890fedcba',
      uploaded_at: '2026-12-07T04:00:00Z',
      passages: Array.from({ length: 60 }, (_, i) => ({
        passage_id: `P${i + 1}`,
        location_label: `Page ${Math.floor(i / 2) + 1}`,
        text: `Networking lab step ${i + 1}`,
      })),
    };

    render(
      <DocumentsView
        documents={[doc]}
        activeDoc={doc}
        selectedDocIds={[doc.doc_id]}
        onToggleSelectedDoc={vi.fn()}
        onUploadFile={vi.fn()}
        onOpenPasteModal={vi.fn()}
        isUploading={false}
        onDocumentsChanged={vi.fn()}
        onOpenChat={vi.fn()}
        onNavigate={vi.fn()}
      />
    );

    expect(screen.getByText('Handout inspector')).toBeInTheDocument();
    expect(screen.getByText(/abcdef12345678/i)).toBeInTheDocument();
    expect(screen.getByText('Previewing 20/60 passages')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Load 20 more \(40 remaining\)/i }));
    expect(screen.getByText('Previewing 40/60 passages')).toBeInTheDocument();
  });
});
