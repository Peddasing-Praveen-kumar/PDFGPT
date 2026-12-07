import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ResearchView from '../components/ResearchView';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 6: Public Research Explorer & Note-First Glossary', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays strict external source separation notice, renders deduplicated DOI records, and checks workshop notes first in glossary', async () => {
    const fetchMock = vi.fn(async (url) => {
      if (url.includes('/api/research/search')) {
        return jsonResponse({
          query: 'linear regression',
          providers_checked: ['crossref', 'openalex'],
          total_results: 1,
          cache_hit: false,
          results: [
            {
              source_kind: 'external',
              provider: 'crossref',
              canonical_id: '10.1000/reg-1',
              doi: '10.1000/reg-1',
              title: 'Linear Regression Diagnostics Study',
              authors: ['Ada Lovelace'],
              year: 2024,
              venue: 'Journal of ML',
              url: 'https://doi.org/10.1000/reg-1',
              summary: 'Residual checks and NaN preprocessing.',
              unverified_external: true,
            },
          ],
        });
      }
      if (url.includes('/api/glossary/define')) {
        return jsonResponse({
          term: 'dropna',
          grounded_in_notes: true,
          note_citations: [
            {
              passage_id: 'P3',
              doc_id: 'd_w8',
              filename: 'WEEk-8(Linear-D4).pdf',
              location_label: 'Page 2',
              excerpt: "df = df.dropna(subset=['horsepower']) removes missing rows.",
            },
          ],
          dictionary_entries: [],
          dictionary_source: 'not_queried',
        });
      }
      return jsonResponse({});
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<ResearchView activeDoc={{ doc_id: 'd_w8', filename: 'WEEk-8(Linear-D4).pdf' }} />);

    expect(screen.getByTestId('external-boundary-notice')).toHaveTextContent(
      /external supplementary references/i
    );

    fireEvent.click(screen.getByRole('button', { name: /^Search$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('research-results-list')).toBeInTheDocument();
    });
    expect(screen.getByText('Linear Regression Diagnostics Study')).toBeInTheDocument();
    expect(screen.getByText(/DOI: 10\.1000\/reg-1/)).toBeInTheDocument();

    const termInput = screen.getByTestId('glossary-term-input');
    fireEvent.change(termInput, { target: { value: 'dropna' } });
    fireEvent.click(screen.getByRole('button', { name: /^Define$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('glossary-results')).toBeInTheDocument();
    });
    expect(screen.getByText('Found in Uploaded Notes')).toBeInTheDocument();
    expect(screen.getByText(/dropna\(subset=\['horsepower'\]\)/)).toBeInTheDocument();
  });
});
