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

function buildLayout(rawNodes = [], rawEdges = []) {
  const cols = 3;
  const nodes = rawNodes.map((n, index) => {
    const isRoot = index === 0 || n.category === 'root';
    const x = isRoot ? 300 : ((index - 1) % cols) * 260 + 40;
    const y = isRoot ? 30 : Math.floor((index - 1) / cols) * 140 + 160;
    return {
      id: n.id,
      position: { x, y },
      data: {
        label: n.label,
        raw: n,
      },
      style: {
        borderRadius: '12px',
        padding: '10px 14px',
        border: isRoot ? '2px solid #4F46E5' : '1.5px solid #CBD5E1',
        background: isRoot ? '#EEF2FF' : '#FFFFFF',
        color: '#0F172A',
        fontWeight: isRoot ? 700 : 600,
        fontSize: '13px',
        minWidth: '150px',
        textAlign: 'center',
        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
      },
    };
  });

  const edges = rawEdges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    animated: false,
    style: { stroke: '#6366F1', strokeWidth: 1.6 },
    labelStyle: { fontSize: 11, fill: '#475569' },
  }));

  return { nodes, edges };
}

export default function MindMapView({ activeDoc, documents }) {
  const [topic, setTopic] = useState('Workshop Concept Architecture');
  const [mapData, setMapData] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [activeCitation, setActiveCitation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const flow = useMemo(
    () => buildLayout(mapData?.nodes || [], mapData?.edges || []),
    [mapData]
  );

  const handleGenerate = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    setActiveCitation(null);
    try {
      const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);
      const data = await generateMindMap({ topic, doc_ids: docIds });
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
        <div className="page-head">
          <div>
            <h2>Interactive Concept Mind Map</h2>
            <p className="muted-sm">
              Explore workshop concepts and relationships extracted from your handouts. Click any node to view supporting citations.
            </p>
          </div>
        </div>

        <form className="studio-form-card" onSubmit={handleGenerate}>
          <div className="form-inline-row">
            <input
              type="text"
              className="text-input"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Central workshop topic..."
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
                <Background gap={16} size={1} />
                <MiniMap />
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
                  <h3>{selectedNode.label}</h3>
                  <p>{selectedNode.summary || 'Click citations below to inspect the source passage.'}</p>

                  {selectedNode.citations?.length > 0 && (
                    <div className="citation-chips-row">
                      {selectedNode.citations.map((cit) => (
                        <button
                          key={cit.passage_id}
                          type="button"
                          className={`citation-chip ${
                            activeCitation?.passage_id === cit.passage_id ? 'selected' : ''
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
        ) : (
          <div className="empty-card">
            <p>Generate a mind map from your active workshop notes to visualize concept links.</p>
          </div>
        )}
      </div>
    </div>
  );
}
