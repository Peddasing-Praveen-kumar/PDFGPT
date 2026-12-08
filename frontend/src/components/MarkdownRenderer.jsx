import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';

function renderInlineSegments({
  text,
  citations = [],
  messageId,
  messageDocId,
  selectedCitation,
  onSelectCitation,
  keyPrefix,
}) {
  const byNum = new Map((citations || []).map((c) => [String(c.citation_number), c]));
  // Tokenize citations [1], safe links [label](https://...), bold **...**, italic *...*, inline code `...`, and inline math $...$
  const pattern = /(\[\d+\]|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\$[^$\n]+\$)/g;
  const parts = String(text || '').split(pattern);

  return parts.map((part, idx) => {
    if (!part) return null;

    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      return (
        <a
          key={`${keyPrefix}-link-${idx}`}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="markdown-link"
        >
          {linkMatch[1]}
        </a>
      );
    }

    const citMatch = part.match(/^\[(\d+)\]$/);
    if (citMatch && byNum.has(citMatch[1])) {
      const citation = byNum.get(citMatch[1]);
      const isSelected =
        selectedCitation?.messageId === messageId &&
        selectedCitation?.citation?.passage_id === citation.passage_id &&
        (selectedCitation?.citation?.doc_id || '') === (citation.doc_id || '') &&
        selectedCitation?.citation?.citation_number === citation.citation_number;
      return (
        <button
          key={`${keyPrefix}-cit-${idx}`}
          type="button"
          className={`inline-citation-btn ${isSelected ? 'selected' : ''}`}
          onClick={() => onSelectCitation?.(messageId, citation, messageDocId)}
          title={`View ${citation.filename} (${citation.location_label})`}
        >
          [{citation.citation_number}]
        </button>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={`${keyPrefix}-code-${idx}`} className="inline-code">
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={`${keyPrefix}-bold-${idx}`}>{part.slice(2, -2)}</strong>;
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length >= 3 && !part.startsWith('**')) {
      return <em key={`${keyPrefix}-em-${idx}`}>{part.slice(1, -1)}</em>;
    }

    if (part.startsWith('$') && part.endsWith('$') && part.length >= 3) {
      return (
        <span key={`${keyPrefix}-math-${idx}`} className="inline-math">
          {part.slice(1, -1)}
        </span>
      );
    }

    return <React.Fragment key={`${keyPrefix}-txt-${idx}`}>{part}</React.Fragment>;
  });
}

function CodeBlock({ lang, code }) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleCopy = () => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard
        .writeText(code)
        .then(() => {
          setCopied(true);
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = setTimeout(() => setCopied(false), 1400);
        })
        .catch(() => {});
    }
  };

  return (
    <div className="md-code-block">
      <div className="md-code-head">
        <span>{lang || 'code'}</span>
        <button
          type="button"
          className="icon-btn md-copy-btn"
          onClick={handleCopy}
          title="Copy code"
          aria-label={copied ? 'Copied code' : 'Copy code'}
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * XSS-safe Markdown renderer (never uses dangerouslySetInnerHTML).
 * Supports headings, paragraphs, code fences, tables, bullet/numbered lists, math blocks, and clickable citations.
 */
export default function MarkdownRenderer({
  text,
  citations = [],
  messageId,
  messageDocId,
  selectedCitation,
  onSelectCitation,
}) {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  // Split fenced code blocks safely, including trailing unclosed fences during streaming drafts.
  const codeFenceParts = normalized.split(/(```[\w-]*\n[\s\S]*?(?:```|$))/g);

  return (
    <div className="md-body">
      {codeFenceParts.map((segment, segIdx) => {
        if (!segment) return null;
        const fenceMatch = segment.match(/^```([\w-]*)\n([\s\S]*?)(?:```)?$/);
        if (fenceMatch && segment.startsWith('```')) {
          return <CodeBlock key={`fence-${segIdx}`} lang={fenceMatch[1]} code={fenceMatch[2]} />;
        }

        const lines = segment.split('\n');
        const elements = [];
        let listBuffer = [];
        let listType = null;
        let tableBuffer = [];
        let quoteBuffer = [];
        let mathLines = null;

        const flushQuote = (keySuffix) => {
          if (quoteBuffer.length === 0) return;
          elements.push(
            <blockquote key={`bq-${segIdx}-${keySuffix}`} className="md-blockquote">
              {renderInlineSegments({
                text: quoteBuffer.join(' '),
                citations,
                messageId,
                messageDocId,
                selectedCitation,
                onSelectCitation,
                keyPrefix: `bq-${segIdx}-${keySuffix}`,
              })}
            </blockquote>
          );
          quoteBuffer = [];
        };

        const flushList = (keySuffix) => {
          if (listBuffer.length === 0) return;
          const Tag = listType === 'ol' ? 'ol' : 'ul';
          const olStart =
            listType === 'ol' && typeof listBuffer[0] === 'object' && listBuffer[0].num
              ? listBuffer[0].num
              : undefined;
          elements.push(
            <Tag key={`list-${segIdx}-${keySuffix}`} className="md-list" start={olStart}>
              {listBuffer.map((item, idx) => {
                const itemText = typeof item === 'string' ? item : item.text;
                const itemVal = typeof item === 'object' && item.num ? item.num : undefined;
                return (
                  <li key={`li-${idx}`} value={itemVal}>
                    {renderInlineSegments({
                      text: itemText,
                      citations,
                      messageId,
                      messageDocId,
                      selectedCitation,
                      onSelectCitation,
                      keyPrefix: `li-${segIdx}-${keySuffix}-${idx}`,
                    })}
                  </li>
                );
              })}
            </Tag>
          );
          listBuffer = [];
          listType = null;
        };

        const flushTable = (keySuffix) => {
          if (tableBuffer.length < 2) {
            tableBuffer.forEach((rowLine, rIdx) => {
              elements.push(
                <p key={`tbl-fallback-${segIdx}-${keySuffix}-${rIdx}`} className="md-p">
                  {renderInlineSegments({
                    text: rowLine,
                    citations,
                    messageId,
                    messageDocId,
                    selectedCitation,
                    onSelectCitation,
                    keyPrefix: `tf-${segIdx}-${keySuffix}-${rIdx}`,
                  })}
                </p>
              );
            });
            tableBuffer = [];
            return;
          }

          const parseRow = (ln) =>
            ln
              .replace(/^\|/, '')
              .replace(/\|$/, '')
              .split('|')
              .map((cell) => cell.trim());

          const headers = parseRow(tableBuffer[0]);
          const bodyRows = tableBuffer
            .slice(1)
            .filter((ln) => !/^\|?[\s:-]+\|[\s|:-]*$/.test(ln))
            .map(parseRow);

          elements.push(
            <div key={`tbl-${segIdx}-${keySuffix}`} className="md-table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={i}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bodyRows.map((cells, rIdx) => (
                    <tr key={rIdx}>
                      {cells.map((c, cIdx) => (
                        <td key={cIdx}>
                          {renderInlineSegments({
                            text: c,
                            citations,
                            messageId,
                            messageDocId,
                            selectedCitation,
                            onSelectCitation,
                            keyPrefix: `td-${segIdx}-${keySuffix}-${rIdx}-${cIdx}`,
                          })}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          tableBuffer = [];
        };

        lines.forEach((line, lnIdx) => {
          const trimmed = line.trim();
          if (mathLines !== null) {
            if (trimmed === '$$') {
              elements.push(
                <div key={`mathblk-${segIdx}-${lnIdx}`} className="md-math-block">
                  {mathLines.join('\n')}
                </div>
              );
              mathLines = null;
            } else {
              mathLines.push(line);
            }
            return;
          }
          if (trimmed === '$$') {
            flushList(lnIdx);
            flushTable(lnIdx);
            flushQuote(lnIdx);
            mathLines = [];
            return;
          }

          if (!trimmed) {
            flushList(lnIdx);
            flushTable(lnIdx);
            flushQuote(lnIdx);
            return;
          }

          const bqMatch = trimmed.match(/^>\s?(.*)$/);
          if (bqMatch) {
            flushList(lnIdx);
            flushTable(lnIdx);
            quoteBuffer.push(bqMatch[1]);
            return;
          }
          flushQuote(lnIdx);

          if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
            flushList(lnIdx);
            tableBuffer.push(trimmed);
            return;
          }
          flushTable(lnIdx);

          const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
          if (ulMatch) {
            if (listType && listType !== 'ul') flushList(lnIdx);
            listType = 'ul';
            listBuffer.push(ulMatch[1]);
            return;
          }

          const olMatch = trimmed.match(/^(\d+)\.\s+(.+)$/);
          if (olMatch) {
            if (listType && listType !== 'ol') flushList(lnIdx);
            listType = 'ol';
            listBuffer.push({ num: Number(olMatch[1]), text: olMatch[2] });
            return;
          }
          flushList(lnIdx);

          const hMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
          if (hMatch) {
            const level = hMatch[1].length;
            const HeadingTag = level === 1 ? 'h3' : level === 2 ? 'h4' : 'h5';
            elements.push(
              <HeadingTag key={`h-${segIdx}-${lnIdx}`} className="md-heading">
                {renderInlineSegments({
                  text: hMatch[2],
                  citations,
                  messageId,
                  messageDocId,
                  selectedCitation,
                  onSelectCitation,
                  keyPrefix: `h-${segIdx}-${lnIdx}`,
                })}
              </HeadingTag>
            );
            return;
          }

          if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
            elements.push(
              <div key={`math-${segIdx}-${lnIdx}`} className="md-math-block">
                {trimmed.slice(2, -2).trim()}
              </div>
            );
            return;
          }

          elements.push(
            <p key={`p-${segIdx}-${lnIdx}`} className="md-p">
              {renderInlineSegments({
                text: line,
                citations,
                messageId,
                messageDocId,
                selectedCitation,
                onSelectCitation,
                keyPrefix: `p-${segIdx}-${lnIdx}`,
              })}
            </p>
          );
        });

        if (mathLines !== null && mathLines.length > 0) {
          elements.push(
            <div key={`mathblk-${segIdx}-end`} className="md-math-block">
              {mathLines.join('\n')}
            </div>
          );
        }
        flushQuote('end');
        flushList('end');
        flushTable('end');
        return <React.Fragment key={`seg-${segIdx}`}>{elements}</React.Fragment>;
      })}
    </div>
  );
}
