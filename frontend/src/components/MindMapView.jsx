import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { AudioLines, Box, BrainCircuit, ChevronDown, ChevronRight, GitBranch, Loader2, Search, Sparkles } from 'lucide-react';
import { fetchAnalytics, generateMindMap } from '../api';
import SourceCard from './SourceCard';
import { ConnectedNetworkIllustration } from './bento/Illustrations';
import GenerationConfig from './studio/GenerationConfig';
import { useMotionPreferences } from './motion/MotionEngine';
import { detectWebGLSupport } from './spatial/three/webglCapability';

const ThreeMindMapScene = lazy(() => import('./spatial/three/ThreeMindMapScene'));

const LIGHT_BRANCH_PALETTE = ['#FFF4EB', '#FAF8F4', '#FFE1CC', '#FFF7E8', '#F3EEE8'];

function collectDescendants(rootId, rawEdges) {
  const hidden = new Set();
  const childrenMap = new Map();
  rawEdges.forEach((e) => {
    if (!childrenMap.has(e.source)) childrenMap.set(e.source, []);
    childrenMap.get(e.source).push(e.target);
  });
  const q = [...(childrenMap.get(rootId) || [])];
  while (q.length > 0) {
    const cur = q.shift();
    if (!hidden.has(cur)) {
      hidden.add(cur);
      for (const nxt of childrenMap.get(cur) || []) q.push(nxt);
    }
  }
  return hidden;
}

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
      const isInferred = Boolean(n.supplementary || n.evidence_kind === 'inferred');
      const accentBg = LIGHT_BRANCH_PALETTE[idx % LIGHT_BRANCH_PALETTE.length];
      const x = Math.round(420 - rowWidth / 2 + idx * xSpacing);
      const y = depth * ySpacing + 28;
      nodes.push({
        id: n.id,
        position: { x, y },
        data: {
          label: isInferred ? `${n.label} (inferred)` : n.label,
          raw: n,
        },
        style: {
          borderRadius: '18px',
          padding: '12px 16px',
          borderStyle: isInferred ? 'dashed' : 'solid',
          borderWidth: isRoot ? '2px' : '1.5px',
          borderColor: isInferred
            ? '#B45309'
            : isRoot
              ? isDark
                ? '#FF934D'
                : '#FF6B00'
              : isDark
                ? accentBg
                : '#E6DFD7',
          background: isRoot
            ? isDark
              ? '#C2410C'
              : '#111110'
            : isDark
              ? '#1B1917'
              : accentBg,
          color: isRoot
            ? '#FAF8F4'
            : isDark
              ? '#F6F3EE'
              : '#242321',
          fontWeight: isRoot ? 600 : 500,
          fontSize: '13.5px',
          fontFamily: "'Geist Variable', 'Geist', sans-serif",
          width: 210,
          textAlign: 'center',
          boxShadow: isDark
            ? '0 6px 14px rgba(0, 0, 0, 0.38)'
            : '0 4px 12px rgba(17, 24, 39, 0.06)',
        },
      });
    });
  }

  const nodeSet = new Set(rawNodes.map((n) => n.id));
  const edges = rawEdges
    .filter((e) => nodeSet.has(e.source) && nodeSet.has(e.target))
    .map((e) => {
      const inferred = Boolean(e.supplementary || e.evidence_kind === 'inferred');
      return {
        id: e.id,
        source: e.source,
        target: e.target,
        label: inferred ? `${e.label} (inferred)` : e.label,
        type: 'smoothstep',
        animated: false,
        style: {
          stroke: inferred ? '#B45309' : isDark ? '#FF934D' : '#C2410C',
          strokeWidth: 1.8,
          strokeDasharray: inferred ? '6 4' : undefined,
        },
        labelStyle: { fontSize: 11.5, fontWeight: 500, fill: isDark ? '#F6F3EE' : '#242321' },
        labelBgStyle: {
          fill: isDark ? '#1B1917' : '#FFFFFF',
          fillOpacity: 0.96,
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 8,
      };
    });

  return { nodes, edges };
}

export default function MindMapView({ activeDoc, documents = [], theme = 'light', modelId, onNavigate = null }) {
  const [topic, setTopic] = useState('Workshop Concept Architecture');
  const [selectedDocId, setSelectedDocId] = useState('');
  const [conceptCount, setConceptCount] = useState(10);
  const [conceptDraft, setConceptDraft] = useState('10');
  const [mapDepth, setMapDepth] = useState('overview');
  const [viewMode, setViewMode] = useState('2d');
  const [nodeFilter, setNodeFilter] = useState('');
  const [onlyDocumented, setOnlyDocumented] = useState(false);
  const [collapsedRoots, setCollapsedRoots] = useState({});
  const [mapData, setMapData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const isDark = theme === 'dark';
  const { allowHeroWebGL, allowContinuousMotion } = useMotionPreferences();
  const can3DMindMap = allowHeroWebGL && detectWebGLSupport();
  const [topicMasteryMap, setTopicMasteryMap] = useState({});

  useEffect(() => {
    let active = true;
    fetchAnalytics()
      .then((res) => {
        if (!active || !res) return;
        const map = {};
        (res.weak_topics || []).forEach((t) => {
          map[String(t).toLowerCase()] = 'weak';
        });
        (res.strong_topics || []).forEach((t) => {
          map[String(t).toLowerCase()] = 'mastered';
        });
        setTopicMasteryMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeDoc?.doc_id]);

  const enrichedNodes = useMemo(() => {
    if (!mapData?.nodes) return [];
    return mapData.nodes.map((n) => {
      const labelLow = String(n.label || '').toLowerCase();
      let masteryStatus = 'neutral';
      for (const [topicKey, st] of Object.entries(topicMasteryMap)) {
        if (topicKey && (labelLow.includes(topicKey) || topicKey.includes(labelLow))) {
          masteryStatus = st;
          break;
        }
      }
      return { ...n, masteryStatus };
    });
  }, [mapData, topicMasteryMap]);

  const visibleGraph = useMemo(() => {
    if (!mapData) return { nodes: [], edges: [] };
    const allNodes = enrichedNodes;
    const allEdges = mapData.edges || [];

    const hiddenByCollapse = new Set();
    Object.entries(collapsedRoots).forEach(([nid, isCollapsed]) => {
      if (isCollapsed) {
        for (const desc of collectDescendants(nid, allEdges)) {
          hiddenByCollapse.add(desc);
        }
      }
    });

    const q = nodeFilter.trim().toLowerCase();
    const filteredNodes = allNodes.filter((n) => {
      if (hiddenByCollapse.has(n.id)) return false;
      const isInferred = Boolean(n.supplementary || n.evidence_kind === 'inferred');
      if (onlyDocumented && isInferred) return false;
      if (q && !n.label.toLowerCase().includes(q) && !(n.summary || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return buildLayout(filteredNodes, allEdges, isDark);
  }, [collapsedRoots, isDark, mapData, nodeFilter, onlyDocumented]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    setActiveCitation(null);
    setCollapsedRoots({});
    try {
      const targetId = selectedDocId || activeDoc?.doc_id || documents[0]?.doc_id;
      const docIds = targetId ? [targetId] : [];
      const isBaseline = Number(conceptCount) === 10 && mapDepth === 'overview';
      const data = await generateMindMap(
        isBaseline
          ? { topic, doc_ids: docIds, model: modelId || undefined }
          : {
              topic,
              doc_ids: docIds,
              concept_count: Number(conceptCount),
              depth: mapDepth,
              model: modelId || undefined,
            }
      );
      setMapData(data);
      if (data.nodes?.length > 0) {
        setSelectedNode(data.nodes[0]);
        setActiveCitation(data.nodes[0].citations?.[0] || null);
      }
    } catch (err) {
      setError(err.message || 'Could not generate mind map.');
    } finally {
      setLoading(false);
    }
  };

  const toggleCollapseNode = (nodeId) => {
    setCollapsedRoots((prev) => ({ ...prev, [nodeId]: !prev[nodeId] }));
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="haven-page-header">
          <div>
            <span className="page-kicker">Visual Knowledge Graph</span>
            <h1>Interactive Concept Mind Map</h1>
            <p className="muted-sm">
              Inspect documented relationships (solid borders) separately from AI-inferred links (dashed amber). Select any node to read source citations.
            </p>
          </div>
          <ConnectedNetworkIllustration className="page-banner-art" />
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-inline-row">
            {documents.length > 1 && (
              <select
                aria-label="Filter source document"
                className="select-compact"
                value={selectedDocId || activeDoc?.doc_id || ''}
                onChange={(e) => setSelectedDocId(e.target.value)}
              >
                {documents.map((d) => (
                  <option key={d.doc_id} value={d.doc_id}>
                    {d.filename} (v{d.version || 1})
                  </option>
                ))}
              </select>
            )}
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
          <GenerationConfig
            quantity={{
              id: 'mm-concepts',
              label: 'Concept Nodes',
              value: conceptCount,
              draftValue: conceptDraft,
              min: 5,
              max: 30,
              batchSize: 30,
              presets: [5, 10, 20, 30],
              unitLabel: 'nodes',
              onChange: (v) => {
                setConceptCount(v);
                setConceptDraft(String(v));
              },
              onDraftChange: (raw) => {
                setConceptDraft(raw);
                const parsed = Number.parseInt(raw, 10);
                if (!Number.isNaN(parsed) && parsed >= 5 && parsed <= 30) {
                  setConceptCount(parsed);
                }
              },
            }}
            selectFields={[
              {
                id: 'mm-depth',
                label: 'Hierarchy Depth',
                value: mapDepth,
                onChange: setMapDepth,
                options: [
                  { value: 'overview', label: 'Core Overview' },
                  { value: 'detailed', label: 'Detailed Branches' },
                ],
              },
            ]}
          />
          {error && <div className="inline-alert-error">{error}</div>}
        </form>

        {mapData ? (
          <>
            <div className="filter-bar">
              <div className="search-input-wrap">
                <Search size={15} />
                <input
                  type="search"
                  className="text-input"
                  value={nodeFilter}
                  onChange={(e) => setNodeFilter(e.target.value)}
                  placeholder="Search graph concepts or summaries..."
                  aria-label="Search mind map concepts"
                />
              </div>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={onlyDocumented}
                  onChange={(e) => setOnlyDocumented(e.target.checked)}
                />
                <span>Documented nodes only</span>
              </label>

              {can3DMindMap && (
                <div className="response-length-switch" role="group" aria-label="Mind map projection">
                  <button
                    type="button"
                    className={`chip-toggle ${viewMode === '2d' ? 'active' : ''}`}
                    onClick={() => setViewMode('2d')}
                  >
                    2D Graph
                  </button>
                  <button
                    type="button"
                    className={`chip-toggle ${viewMode === '3d' ? 'active' : ''}`}
                    onClick={() => setViewMode('3d')}
                  >
                    <Box size={12} />
                    <span>3D Orbit</span>
                  </button>
                </div>
              )}
            </div>

            <div className="mindmap-split">
              <div className="mindmap-canvas">
                {viewMode === '3d' && can3DMindMap ? (
                  <Suspense fallback={<div className="view-skeleton">Loading 3D Orbit View…</div>}>
                    <ThreeMindMapScene
                      nodes={visibleGraph.nodes.map((n) => n.data?.raw || n)}
                      edges={mapData.edges || []}
                      selectedNodeId={selectedNode?.id}
                      onSelectNode={(rawNode) => {
                        setSelectedNode(rawNode);
                        setActiveCitation(rawNode?.citations?.[0] || null);
                      }}
                    />
                  </Suspense>
                ) : (
                  <ReactFlow
                    nodes={visibleGraph.nodes}
                    edges={visibleGraph.edges.map((edge) => ({
                      ...edge,
                      animated:
                        Boolean(
                          allowContinuousMotion &&
                            selectedNode?.id &&
                            (edge.source === selectedNode.id || edge.target === selectedNode.id)
                        ),
                    }))}
                    fitView
                    onNodeClick={(_evt, node) => {
                      setSelectedNode(node.data.raw);
                      setActiveCitation(node.data.raw?.citations?.[0] || null);
                    }}
                  >
                    <Background color={isDark ? '#2A2622' : '#E6DFD7'} gap={18} size={1.2} />
                    <MiniMap
                      nodeColor={isDark ? '#FF934D' : '#FF6B00'}
                      maskColor={isDark ? 'rgba(15, 14, 13, 0.72)' : 'rgba(243, 238, 232, 0.6)'}
                      style={{ backgroundColor: isDark ? '#151412' : '#FAF8F4' }}
                    />
                    <Controls />
                  </ReactFlow>
                )}
              </div>

              <div className="mindmap-inspector">
                {selectedNode ? (
                  <>
                    <div className="inspector-head">
                      <span className="pill-subtle">{selectedNode.category}</span>
                      {selectedNode.supplementary || selectedNode.evidence_kind === 'inferred' ? (
                        <span className="warning-pill" data-testid="node-evidence-badge">
                          AI-Inferred (No Direct Citation)
                        </span>
                      ) : (
                        <span className="verified-pill" data-testid="node-evidence-badge">
                          Documented Concept
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => toggleCollapseNode(selectedNode.id)}
                      >
                        {collapsedRoots[selectedNode.id] ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                        <span>{collapsedRoots[selectedNode.id] ? 'Expand children' : 'Collapse children'}</span>
                      </button>
                    </div>
                    <h2>{selectedNode.label}</h2>
                    <p>{selectedNode.summary || 'Click citations below to inspect the source passage.'}</p>

                    {selectedNode.masteryStatus && selectedNode.masteryStatus !== 'neutral' && (
                      <div className="node-mastery-banner" data-mastery={selectedNode.masteryStatus}>
                        {selectedNode.masteryStatus === 'weak'
                          ? 'Analytics flag: Topic scored below 75% in quizzes — focus revision here'
                          : 'Analytics badge: Strong topic mastery (>=75% recorded quiz average)'}
                      </div>
                    )}

                    {onNavigate && (
                      <div className="mindmap-topic-actions">
                        <button type="button" className="secondary-btn compact-btn" onClick={() => onNavigate('quiz')}>
                          <BrainCircuit size={13} /> Quiz Topic
                        </button>
                        <button type="button" className="secondary-btn compact-btn" onClick={() => onNavigate('lessons')}>
                          <Sparkles size={13} /> Visual Lesson
                        </button>
                        <button type="button" className="secondary-btn compact-btn" onClick={() => onNavigate('voice_tutor')}>
                          <AudioLines size={13} /> Voice Tutor Topic
                        </button>
                      </div>
                    )}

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

            {mapData.nodes?.length > 0 && (
              <details className="mindmap-outline-details" open>
                <summary>Accessible Concept Outline ({visibleGraph.nodes.length}/{mapData.nodes.length} nodes shown, {visibleGraph.edges.length} links)</summary>
                <div className="mindmap-outline-grid">
                  {mapData.nodes.map((node) => {
                    const isInf = Boolean(node.supplementary || node.evidence_kind === 'inferred');
                    return (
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
                        <small>{node.category} · {isInf ? 'AI-inferred' : 'Documented'}</small>
                      </button>
                    );
                  })}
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
