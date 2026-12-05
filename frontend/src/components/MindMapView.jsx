import React, { useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { GitBranch, Loader2 } from 'lucide-react';
import { generateMindMap } from '../api';
import SourceCard from './SourceCard';
import { ConnectedNetworkIllustration } from './bento/Illustrations';

const LIGHT_BRANCH_PALETTE = ['#E8DDFB', '#97B5FA', '#E995F5', '#EFBE50', '#C7EBD7'];

function buildLayout(rawNodes = [], rawEdges = [], isDark = false) {
  if (!rawNodes.length) return { nodes: [], edges: [] };

  const adj = new Map(rawNodes.map((n) => [n.id, []]));
  rawEdges.forEach((e) => {
    if (adj.has(e.source) && adj.has(e.target)) {
      adj.get(e.source).push(e.target);
    }
  });

  const root = rawNodes.find((n) => n.category === 'root') || rawNodes[0];
  const depthMap = new Map([[root.id, 0]]);
  const queue = [root.id];
  while (queue.length > 0) {
    const cur = queue.shift();
    const d = depthMap.get(cur) || 0;
    for (const nxt of adj.get(cur) || []) {
      if (!depthMap.has(nxt)) {
        depthMap.set(nxt, d + 1);
        queue.push(nxt);
      }
    }
  }
  rawNodes.forEach((n) => {
    if (!depthMap.has(n.id)) depthMap.set(n.id, 1);
  });

  const rows = new Map();
  rawNodes.forEach((n) => {
    const d = depthMap.get(n.id) || 0;
    if (!rows.has(d)) rows.set(d, []);
    rows.get(d).push(n);
  });

  const xSpacing = 275;
  const ySpacing = 175;
  const nodes = [];
  for (const [depth, rowNodes] of rows.entries()) {
    const rowWidth = (rowNodes.length - 1) * xSpacing;
    rowNodes.forEach((n, idx) => {
      const isRoot = n.id === root.id;
      const accentBg = LIGHT_BRANCH_PALETTE[idx % LIGHT_BRANCH_PALETTE.length];
      const x = Math.round(420 - rowWidth / 2 + idx * xSpacing);
      const y = depth * ySpacing + 28;
      nodes.push({
        id: n.id,
        position: { x, y },
        data: {
          label: n.label,
          raw: n,
        },
        style: {
          borderRadius: '18px',
          padding: '12px 16px',
          border: isRoot
            ? isDark
              ? '2px solid #97B5FA'
              : '2px solid #080808'
            : isDark
              ? `1.5px solid ${accentBg}`
              : '1.5px solid #080808',
          background: isRoot
            ? '#080808'
            : isDark
              ? '#181F2E'
              : accentBg,
          color: isRoot
            ? '#FFFFFF'
            : isDark
              ? '#F9FAFB'
              : '#111111',
          fontWeight: isRoot ? 700 : 600,
          fontSize: '13.5px',
          fontFamily: "'Plus Jakarta Sans', sans-serif",
          width: 204,
          textAlign: 'center',
          boxShadow: isDark
            ? '0 6px 14px rgba(0, 0, 0, 0.38)'
            : '0 4px 12px rgba(17, 24, 39, 0.06)',
        },
      });
    });
  }

  const edges = rawEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    type: 'smoothstep',
    animated: false,
    style: { stroke: isDark ? '#97B5FA' : '#080808', strokeWidth: 1.8 },
    labelStyle: { fontSize: 11.5, fontWeight: 600, fill: isDark ? '#F3F4F6' : '#111111' },
    labelBgStyle: {
      fill: isDark ? '#111622' : '#FFFFFF',
      fillOpacity: 0.95,
    },
    labelBgPadding: [6, 3],
    labelBgBorderRadius: 8,
  }));

  return { nodes, edges };
}

export default function MindMapView({ activeDoc, documents, theme = 'light', modelId }) {
  const [topic, setTopic] = useState('Workshop Concept Architecture');
  const [mapData, setMapData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';

  const flow = useMemo(
    () => buildLayout(mapData?.nodes || [], mapData?.edges || [], isDark),
    [mapData, isDark]
  );

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    setActiveCitation(null);
    try {
      const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);
      const data = await generateMindMap({ topic, doc_ids: docIds, model: modelId || undefined });
      setMapData(data);
      if (data.nodes?.length > 0) setSelectedNode(data.nodes[0]);
    } catch (err) {
      setError(err.message || 'Could not generate mind map.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header accent-banner-lavender">
          <div>
            <span className="page-kicker">Visual Knowledge Graph</span>
            <h1>Interactive Concept Mind Map</h1>
            <p className="muted-sm">
              Explore concept links grounded directly in your handouts. Select any node to inspect verified source quotations.
            </p>
          </div>
          <ConnectedNetworkIllustration className="page-banner-art" />
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-inline-row">
            <input
              type="text"
              className="text-input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Central workshop topic..."
              aria-label="Central workshop topic"
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || (!activeDoc && documents.length === 0)}
            >
              {loading ? <Loader2 size={15} className="spin" /> : <GitBranch size={15} />}
              <span>{loading ? 'Building Map…' : 'Generate Mind Map'}</span>
            </button>
          </div>
          {error && <div className="inline-alert-error">{error}</div>}
        </form>

        {mapData ? (
          <>
            <div className="mindmap-split">
              <div className="mindmap-canvas">
                <ReactFlow
                  nodes={flow.nodes}
                  edges={flow.edges}
                  fitView
                  onNodeClick={(_evt, node) => {
                    setSelectedNode(node.data.raw);
                    setActiveCitation(node.data.raw?.citations?.[0] || null);
                  }}
                >
                  <Background color={isDark ? '#2E3A54' : '#B5CAF8'} gap={18} size={1.2} />
                  <MiniMap
                    nodeColor={isDark ? '#97B5FA' : '#080808'}
                    maskColor={isDark ? 'rgba(11, 15, 26, 0.72)' : 'rgba(216, 226, 250, 0.6)'}
                    style={{ backgroundColor: isDark ? '#121722' : '#FFFFFF' }}
                  />
                  <Controls />
                </ReactFlow>
              </div>

              <div className="mindmap-inspector">
                {selectedNode ? (
                  <>
                    <div className="inspector-head">
                      <span className="pill-subtle">{selectedNode.category}</span>
                      {selectedNode.supplementary && (
                        <span className="warning-pill">Supplementary Link</span>
                      )}
                    </div>
                    <h2>{selectedNode.label}</h2>
                    <p>{selectedNode.summary || 'Click citations below to inspect the source passage.'}</p>

                    {selectedNode.citations?.length > 0 && (
                      <div className="citation-chips-row">
                        {selectedNode.citations.map((cit, cIdx) => (
                          <button
                            key={`${selectedNode.id}-${cit.doc_id || ''}-${cit.passage_id}-${cit.citation_number}-${cIdx}`}
                            type="button"
                            className={`citation-chip ${
                              activeCitation?.passage_id === cit.passage_id &&
                              (activeCitation?.doc_id || '') === (cit.doc_id || '')
                                ? 'selected'
                                : ''
                            }`}
                            onClick={() => setActiveCitation(cit)}
                          >
                            [{cit.citation_number}] {cit.filename} · {cit.location_label}
                          </button>
                        ))}
                      </div>
                    )}

                    {activeCitation && (
                      <div className="rec-source-drawer">
                        <SourceCard citation={activeCitation} />
                      </div>
                    )}
                  </>
                ) : (
                  <p className="muted-sm">Click any concept node in the graph to view its evidence.</p>
                )}
              </div>
            </div>

            {/* Accessible concept outline alternative */}
            {mapData.nodes?.length > 0 && (
              <details className="mindmap-outline-details">
                <summary>Accessible Concept Outline ({mapData.nodes.length} nodes, {mapData.edges?.length || 0} links)</summary>
                <div className="mindmap-outline-grid">
                  {mapData.nodes.map((node) => (
                    <button
                      key={node.id}
                      type="button"
                      className={`outline-node-pill ${selectedNode?.id === node.id ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedNode(node);
                        setActiveCitation(node.citations?.[0] || null);
                      }}
                    >
                      <strong>{node.label}</strong>
                      <small>{node.category}</small>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </>
        ) : (
          <div className="empty-bento-card">
            <ConnectedNetworkIllustration className="empty-art-lg" />
            <h2>No mind map built yet</h2>
            <p>Generate a concept graph from your active notes to explore connected topics visually.</p>
          </div>
        )}
      </div>
    </div>
  );
}
