import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ChatPanel from '../components/ChatPanel';
import EvalLabView from '../components/EvalLabView';
import SourceCard from '../components/SourceCard';
import SourcePanel from '../components/SourcePanel';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Workshop AI v6.0 Phase 2: Dynamic Starters, 200-Passage Pagination & 54-Case Eval Lab', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('derives grounded starter questions without generic deliverables text on unrelated manuals', () => {
    const cnDoc = {
      doc_id: 'doc_cn_200',
      filename: 'CN Lab Manual.pdf',
      source_type: 'pdf',
      passages: [
        {
          passage_id: 'P1',
          doc_id: 'doc_cn_200',
          location_label: 'Page 1',
          section_title: 'Lab 2: IPv4 Subnetting and CIDR Mask Table',
          text: 'Configure /26 subnet mask 255.255.255.192 and verify OSPF Area 0.',
        },
        {
          passage_id: 'P2',
          doc_id: 'doc_cn_200',
          location_label: 'Page 2',
          section_title: 'Lab 3: VLAN Trunking',
          text: 'Set switchport mode trunk and native VLAN 99.',
        },
      ],
    };

    render(
      <ChatPanel
        activeDoc={cnDoc}
        documents={[cnDoc]}
        messages={[]}
        isUploading={false}
        isAsking={false}
        onAskQuestion={vi.fn()}
        onOpenPasteModal={vi.fn()}
        onUploadFile={vi.fn()}
        onSelectCitation={vi.fn()}
      />
    );

    expect(screen.getByText(/Summarize the key topics covered in CN Lab Manual\.pdf/i)).toBeInTheDocument();
    expect(screen.getByText(/Lab 2: IPv4 Subnetting/i)).toBeInTheDocument();
    expect(screen.queryByText(/What exercise deliverables are specified\?/i)).not.toBeInTheDocument();
  });

  it('windows 200+ passages to 25 DOM items, supports location filter, highlights search matches, and renders Show More', () => {
    const manyPassages = Array.from({ length: 200 }, (_, i) => ({
      passage_id: `P${i + 1}`,
      doc_id: 'doc_cn',
      location_label: `Page ${Math.floor(i / 4) + 1}`,
      section_title: i === 7 ? 'OSPF Area 0 Lab' : '',
      text: i === 7 ? 'Configure router ospf 10 on Area 0 interface eth0.' : `Lab exercise detail item number ${i + 1}.`,
    }));
    const activeDoc = {
      doc_id: 'doc_cn',
      filename: 'CN Lab Manual.pdf',
      passages: manyPassages,
    };

    const { container } = render(
      <SourcePanel
        activeDoc={activeDoc}
        selectedCitation={null}
        answerCitations={[]}
        onSelectCitation={vi.fn()}
      />
    );

    expect(screen.getByText(/Indexed Passages \(200\/200\)/i)).toBeInTheDocument();
    expect(container.querySelectorAll('.indexed-passage-item').length).toBe(25);
    expect(screen.getByTestId('show-more-passages')).toHaveTextContent('Show 25 more (175 left)');

    // Click show more -> increases visible count cleanly to 50
    fireEvent.click(screen.getByTestId('show-more-passages'));
    expect(container.querySelectorAll('.indexed-passage-item').length).toBe(50);

    // Filter by location Page 2 -> only Page 2 passages (P5..P8) appear
    fireEvent.change(screen.getByTestId('source-location-filter'), { target: { value: 'Page 2' } });
    expect(container.querySelectorAll('.indexed-passage-item').length).toBe(4);

    // Search highlights matched term with <mark class="ev-highlight">
    fireEvent.change(screen.getByLabelText('Filter indexed passages'), { target: { value: 'ospf' } });
    const marks = container.querySelectorAll('mark.ev-highlight');
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks[0].textContent.toLowerCase()).toBe('ospf');
  });

  it('distinguishes external reference metadata card vs verified local note citation in SourceCard', () => {
    render(
      <SourceCard
        citation={{
          citation_number: 1,
          filename: 'CrossRef DOI 10.1000/xyz',
          location_label: 'Abstract',
          passage_id: 'EXT-1',
          source_kind: 'external',
          supporting_text: 'External paper abstract on linear regression.',
        }}
      />
    );
    expect(screen.getByText('External Public Source')).toBeInTheDocument();
    expect(
      screen.getByText(/Retrieved external reference metadata \(unverified against uploaded workshop notes\)/i)
    ).toBeInTheDocument();
  });

  it('renders EvalLabView methodology note and suite selector cleanly', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url) => {
        if (url.includes('/api/eval/dataset')) {
          return jsonResponse({
            dataset_size: 54,
            cases: Array.from({ length: 54 }, (_, i) => ({
              id: `eval_${i + 1}`,
              category: i < 12 ? 'direct_factual' : 'code_snippet',
              question: `Question ${i + 1}?`,
              expect_answerable: true,
            })),
          });
        }
        return jsonResponse({});
      })
    );

    render(<EvalLabView theme="light" />);
    await waitFor(() => {
      expect(screen.getByText(/Benchmark Dataset \(54 Cases Across 2 Categories\)/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Methodology & Scope:/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Evaluation suite')).toHaveValue('full');
  });
});
