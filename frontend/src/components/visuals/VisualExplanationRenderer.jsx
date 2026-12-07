import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  GitBranch,
  Layers,
  Network,
  Play,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

function OsDeadlockVisual({ spec, externalHighlight }) {
  const [released, setReleased] = useState(null); // null | 'R1' | 'R2'
  const [phaseOverride, setPhaseOverride] = useState(null);

  useEffect(() => {
    setReleased(null);
    setPhaseOverride(externalHighlight?.phase || null);
  }, [externalHighlight?.phase, spec]);

  const effectivePhase = released ? 'resolved' : phaseOverride || 'deadlock';
  const r1Held = released !== 'R1';
  const r2Held = released !== 'R2';
  const hasCycle = r1Held && r2Held && effectivePhase !== 'hold';

  const statusText = released
    ? `Circular wait broken: Resource ${released} released. Remaining process can finish and free its lock.`
    : effectivePhase === 'hold'
      ? 'Phase 1 (Hold): P1 exclusively holds R1 and P2 exclusively holds R2.'
      : effectivePhase === 'wait'
        ? 'Phase 2 (Hold & Wait): P1 requests R2 while keeping R1; P2 requests R1 while keeping R2.'
        : 'Circular Wait Active: P1 -> R2 -> P2 -> R1. Release R1 or R2 to break the deadlock.';

  return (
    <div className="visual-preset os-deadlock-visual" data-testid="visual-os-deadlock">
      <div className="visual-toolbar">
        <div className="visual-status-badge" data-deadlock={hasCycle ? 'true' : 'false'}>
          {hasCycle ? <ShieldAlert size={15} /> : <CheckCircle2 size={15} />}
          <span>{hasCycle ? 'Deadlock Cycle Detected' : released ? `Resolved (${released} Released)` : 'Safe Progress'}</span>
        </div>
        <div className="visual-actions-row">
          <button
            type="button"
            className={`secondary-btn compact-btn ${released === 'R1' ? 'active-chip' : ''}`}
            onClick={() => setReleased('R1')}
          >
            Release R1
          </button>
          <button
            type="button"
            className={`secondary-btn compact-btn ${released === 'R2' ? 'active-chip' : ''}`}
            onClick={() => setReleased('R2')}
          >
            Release R2
          </button>
          <button
            type="button"
            className="ghost-btn compact-btn"
            onClick={() => {
              setReleased(null);
              setPhaseOverride('deadlock');
            }}
          >
            <RotateCcw size={13} /> Reset Deadlock
          </button>
        </div>
      </div>

      <svg
        viewBox="0 0 520 220"
        className="omega-diagram-svg"
        role="img"
        aria-label="OS Deadlock Resource Allocation Graph"
      >
        <defs>
          <marker id="arrowSolid" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#4f5ff5" />
          </marker>
          <marker id="arrowDanger" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#e04f44" />
          </marker>
          <marker id="arrowSafe" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#209e6b" />
          </marker>
        </defs>

        {/* P1 holds R1 (R1 -> P1) */}
        {r1Held && (
          <path
            d="M 355 58 L 175 58"
            stroke={hasCycle ? '#e04f44' : '#4f5ff5'}
            strokeWidth="2.8"
            markerEnd={hasCycle ? 'url(#arrowDanger)' : 'url(#arrowSolid)'}
          />
        )}
        <text x="265" y="48" textAnchor="middle" className="svg-edge-label">
          {r1Held ? 'R1 held by P1' : 'R1 FREE'}
        </text>

        {/* P2 holds R2 (R2 -> P2) */}
        {r2Held && (
          <path
            d="M 165 162 L 345 162"
            stroke={hasCycle ? '#e04f44' : '#4f5ff5'}
            strokeWidth="2.8"
            markerEnd={hasCycle ? 'url(#arrowDanger)' : 'url(#arrowSolid)'}
          />
        )}
        <text x="265" y="182" textAnchor="middle" className="svg-edge-label">
          {r2Held ? 'R2 held by P2' : 'R2 FREE'}
        </text>

        {/* P1 requests R2 (P1 -> R2) */}
        {effectivePhase !== 'hold' && (
          <path
            d="M 135 92 L 135 128"
            stroke={!r2Held ? '#209e6b' : '#e04f44'}
            strokeDasharray={r2Held ? '5 4' : 'none'}
            strokeWidth="2.5"
            markerEnd={!r2Held ? 'url(#arrowSafe)' : 'url(#arrowDanger)'}
          />
        )}
        <text x="80" y="113" textAnchor="middle" className="svg-edge-label">
          {effectivePhase === 'hold' ? '' : !r2Held ? 'P1 acquires R2' : 'P1 waits R2'}
        </text>

        {/* P2 requests R1 (P2 -> R1) */}
        {effectivePhase !== 'hold' && (
          <path
            d="M 385 128 L 385 92"
            stroke={!r1Held ? '#209e6b' : '#e04f44'}
            strokeDasharray={r1Held ? '5 4' : 'none'}
            strokeWidth="2.5"
            markerEnd={!r1Held ? 'url(#arrowSafe)' : 'url(#arrowDanger)'}
          />
        )}
        <text x="444" y="113" textAnchor="middle" className="svg-edge-label">
          {effectivePhase === 'hold' ? '' : !r1Held ? 'P2 acquires R1' : 'P2 waits R1'}
        </text>

        {/* Nodes: P1 (top-left), R1 (top-right), R2 (bottom-left), P2 (bottom-right) */}
        <g transform="translate(95, 32)">
          <circle cx="40" cy="26" r="28" className={`svg-node-circle ${hasCycle ? 'danger' : 'safe'}`} />
          <text x="40" y="31" textAnchor="middle" className="svg-node-title">P1</text>
        </g>
        <g transform="translate(345, 30)">
          <rect x="0" y="4" width="80" height="44" rx="12" className={`svg-node-rect ${!r1Held ? 'free' : ''}`} />
          <text x="40" y="31" textAnchor="middle" className="svg-node-title">R1</text>
        </g>
        <g transform="translate(95, 134)">
          <rect x="0" y="4" width="80" height="44" rx="12" className={`svg-node-rect ${!r2Held ? 'free' : ''}`} />
          <text x="40" y="31" textAnchor="middle" className="svg-node-title">R2</text>
        </g>
        <g transform="translate(345, 136)">
          <circle cx="40" cy="26" r="28" className={`svg-node-circle ${hasCycle ? 'danger' : 'safe'}`} />
          <text x="40" y="31" textAnchor="middle" className="svg-node-title">P2</text>
        </g>
      </svg>

      <p className="visual-foot-note" data-testid="deadlock-status-text">{statusText}</p>
    </div>
  );
}

function TcpHandshakeVisual({ spec, externalHighlight }) {
  const packets = Array.isArray(spec?.packets) && spec.packets.length > 0
    ? spec.packets
    : [
        { step: 1, label: 'SYN (seq = x)', direction: 'c2s', client_state: 'SYN_SENT', server_state: 'LISTEN' },
        { step: 2, label: 'SYN-ACK (seq = y, ack = x+1)', direction: 's2c', client_state: 'SYN_SENT', server_state: 'SYN_RCVD' },
        { step: 3, label: 'ACK (ack = y+1)', direction: 'c2s', client_state: 'ESTABLISHED', server_state: 'ESTABLISHED' },
      ];

  const [activeStep, setActiveStep] = useState(1);
  const [autoPlay, setAutoPlay] = useState(false);

  useEffect(() => {
    if (typeof externalHighlight?.active_packet === 'number') {
      setActiveStep(Math.max(1, Math.min(packets.length, externalHighlight.active_packet)));
    }
  }, [externalHighlight?.active_packet, packets.length]);

  useEffect(() => {
    if (!autoPlay) return undefined;
    const id = window.setInterval(() => {
      setActiveStep((prev) => (prev >= packets.length ? 1 : prev + 1));
    }, 1500);
    return () => window.clearInterval(id);
  }, [autoPlay, packets.length]);

  const current = packets[Math.max(0, Math.min(packets.length - 1, activeStep - 1))] || packets[0];

  return (
    <div className="visual-preset tcp-handshake-visual" data-testid="visual-tcp-handshake">
      <div className="visual-toolbar">
        <div className="visual-status-badge">
          <Network size={15} />
          <span>
            Step {activeStep}/{packets.length}: Client {current.client_state} · Server {current.server_state}
          </span>
        </div>
        <div className="visual-actions-row">
          <button type="button" className="secondary-btn compact-btn" onClick={() => setAutoPlay((v) => !v)}>
            <Play size={13} /> {autoPlay ? 'Pause Loop' : 'Animate Packets'}
          </button>
          <button
            type="button"
            className="secondary-btn compact-btn"
            onClick={() => setActiveStep((prev) => (prev >= packets.length ? 1 : prev + 1))}
          >
            Next Packet
          </button>
        </div>
      </div>

      <svg viewBox="0 0 520 205" className="omega-diagram-svg" role="img" aria-label="TCP 3-Way Handshake Sequence">
        <defs>
          <marker id="tcpArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#5b6df6" />
          </marker>
          <marker id="tcpActiveArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#16a34a" />
          </marker>
        </defs>
        <rect x="44" y="14" width="128" height="32" rx="10" className="svg-node-rect" />
        <text x="108" y="34" textAnchor="middle" className="svg-node-title">{spec?.client || 'Client'}</text>
        <rect x="348" y="14" width="128" height="32" rx="10" className="svg-node-rect" />
        <text x="412" y="34" textAnchor="middle" className="svg-node-title">{spec?.server || 'Server'}</text>

        <line x1="108" y1="48" x2="108" y2="192" className="svg-lifeline" />
        <line x1="412" y1="48" x2="412" y2="192" className="svg-lifeline" />

        {packets.map((pkt, idx) => {
          const y = 76 + idx * 42;
          const isCurrent = idx + 1 === activeStep;
          const fromX = pkt.direction === 's2c' ? 404 : 116;
          const toX = pkt.direction === 's2c' ? 116 : 404;
          return (
            <g key={pkt.step || idx} onClick={() => setActiveStep(idx + 1)} style={{ cursor: 'pointer' }}>
              <line
                x1={fromX}
                y1={y}
                x2={toX}
                y2={y + 10}
                stroke={isCurrent ? '#16a34a' : '#8b97e8'}
                strokeWidth={isCurrent ? 3.2 : 1.8}
                markerEnd={isCurrent ? 'url(#tcpActiveArrow)' : 'url(#tcpArrow)'}
              />
              <rect
                x="170"
                y={y - 14}
                width="180"
                height="22"
                rx="11"
                className={isCurrent ? 'svg-pkt-pill active' : 'svg-pkt-pill'}
              />
              <text x="260" y={y + 1} textAnchor="middle" className="svg-pkt-text">
                {pkt.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DbNormalizationVisual({ externalHighlight }) {
  const stages = [
    {
      key: 'UNF',
      title: 'UNF — Repeating Groups',
      note: 'A single row stores multiple comma-separated subjects, violating atomicity.',
      tables: [
        { name: 'Enrollment_UNF', cols: ['StudentID', 'Name', 'Courses'], rows: [['101', 'Aarav', 'OS, DBMS'], ['102', 'Meera', 'CN']] },
      ],
    },
    {
      key: '1NF',
      title: '1NF — Atomic Columns',
      note: 'Each cell contains one atomic value; composite PK is (StudentID, Course).',
      tables: [
        { name: 'Enrollment_1NF', cols: ['StudentID', 'Name', 'Course'], rows: [['101', 'Aarav', 'OS'], ['101', 'Aarav', 'DBMS'], ['102', 'Meera', 'CN']] },
      ],
    },
    {
      key: '2NF',
      title: '2NF — No Partial Dependency',
      note: 'Name depends only on StudentID (part of key), so Student attributes move to Students table.',
      tables: [
        { name: 'Students', cols: ['StudentID (PK)', 'Name'], rows: [['101', 'Aarav'], ['102', 'Meera']] },
        { name: 'StudentCourses', cols: ['StudentID', 'Course', 'DeptCode'], rows: [['101', 'OS', 'D1'], ['101', 'DBMS', 'D1']] },
      ],
    },
    {
      key: '3NF',
      title: '3NF — No Transitive Dependency',
      note: 'Non-key attributes depend strictly on the key: DepName moved to Departments(DeptCode).',
      tables: [
        { name: 'Courses_3NF', cols: ['Course (PK)', 'DeptCode (FK)'], rows: [['OS', 'D1'], ['DBMS', 'D1']] },
        { name: 'Departments_3NF', cols: ['DeptCode (PK)', 'DeptName'], rows: [['D1', 'Computer Science']] },
      ],
    },
  ];

  const [stageIdx, setStageIdx] = useState(0);
  useEffect(() => {
    if (typeof externalHighlight?.stage === 'number') {
      setStageIdx(Math.max(0, Math.min(stages.length - 1, externalHighlight.stage)));
    }
  }, [externalHighlight?.stage, stages.length]);

  const current = stages[stageIdx] || stages[0];

  return (
    <div className="visual-preset db-norm-visual" data-testid="visual-db-normalization">
      <div className="visual-toolbar">
        <div className="visual-status-badge">
          <Database size={15} />
          <span>{current.title}</span>
        </div>
        <div className="visual-actions-row">
          {stages.map((st, idx) => (
            <button
              key={st.key}
              type="button"
              className={`secondary-btn compact-btn ${stageIdx === idx ? 'active-chip' : ''}`}
              onClick={() => setStageIdx(idx)}
            >
              {st.key}
            </button>
          ))}
        </div>
      </div>

      <div className="norm-tables-grid">
        {current.tables.map((tbl) => (
          <div key={tbl.name} className="norm-table-card">
            <div className="norm-table-head">{tbl.name}</div>
            <table className="omega-mini-table">
              <thead>
                <tr>{tbl.cols.map((c) => <th key={c}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {tbl.rows.map((r, ri) => (
                  <tr key={ri}>{r.map((cell, ci) => <td key={ci}>{cell}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="visual-foot-note">{current.note}</p>
    </div>
  );
}

function DataStructuresVisual({ spec }) {
  const initialMode = ['stack', 'queue', 'bst', 'hash', 'sort', 'array'].includes(spec?.structure)
    ? spec.structure
    : 'stack';
  const [mode, setMode] = useState(initialMode);
  const [items, setItems] = useState(Array.isArray(spec?.values) && spec.values.length ? spec.values : [14, 27, 42, 63]);
  const [activeIndex, setActiveIndex] = useState(0);

  const pushNext = () => {
    const nextVal = Math.round(((items[items.length - 1] || 10) + 13) % 97) + 3;
    setItems((prev) => [...prev.slice(-6), nextVal]);
    setActiveIndex(items.length);
  };

  const popItem = () => {
    if (items.length <= 1) return;
    if (mode === 'queue') {
      setItems((prev) => prev.slice(1));
    } else {
      setItems((prev) => prev.slice(0, -1));
    }
    setActiveIndex(0);
  };

  const stepSort = () => {
    setItems((prev) => {
      const next = [...prev];
      const i = activeIndex % Math.max(1, next.length - 1);
      if (next[i] > next[i + 1]) {
        const tmp = next[i];
        next[i] = next[i + 1];
        next[i + 1] = tmp;
      }
      setActiveIndex((i + 1) % Math.max(1, next.length - 1));
      return next;
    });
  };

  return (
    <div className="visual-preset ds-visual" data-testid="visual-data-structures">
      <div className="visual-toolbar">
        <div className="visual-actions-row">
          {['stack', 'queue', 'array', 'sort', 'bst', 'hash'].map((kind) => (
            <button
              key={kind}
              type="button"
              className={`secondary-btn compact-btn ${mode === kind ? 'active-chip' : ''}`}
              onClick={() => setMode(kind)}
            >
              {kind.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="visual-actions-row">
          {mode === 'sort' ? (
            <button type="button" className="secondary-btn compact-btn" onClick={stepSort}>
              Step Bubble Pass
            </button>
          ) : (
            <>
              <button type="button" className="secondary-btn compact-btn" onClick={pushNext}>
                {mode === 'queue' ? 'Enqueue' : 'Push / Insert'}
              </button>
              <button type="button" className="ghost-btn compact-btn" onClick={popItem}>
                {mode === 'queue' ? 'Dequeue' : 'Pop / Remove'}
              </button>
            </>
          )}
        </div>
      </div>

      {mode === 'bst' ? (
        <svg viewBox="0 0 460 155" className="omega-diagram-svg" role="img" aria-label="Binary Search Tree">
          <line x1="230" y1="34" x2="140" y2="82" stroke="#8b97e8" strokeWidth="2.2" />
          <line x1="230" y1="34" x2="320" y2="82" stroke="#8b97e8" strokeWidth="2.2" />
          <line x1="140" y1="82" x2="90" y2="128" stroke="#8b97e8" strokeWidth="2" />
          <line x1="320" y1="82" x2="370" y2="128" stroke="#8b97e8" strokeWidth="2" />
          {[
            { x: 230, y: 34, v: items[2] ?? 42 },
            { x: 140, y: 82, v: items[1] ?? 27 },
            { x: 320, y: 82, v: items[3] ?? 63 },
            { x: 90, y: 128, v: items[0] ?? 14 },
            { x: 370, y: 128, v: items[4] ?? 81 },
          ].map((node, i) => (
            <g key={i}>
              <circle cx={node.x} cy={node.y} r="18" className={`svg-node-circle ${i === activeIndex % 5 ? 'active' : ''}`} />
              <text x={node.x} y={node.y + 5} textAnchor="middle" className="svg-node-title">{node.v}</text>
            </g>
          ))}
        </svg>
      ) : mode === 'hash' ? (
        <div className="hash-buckets-grid">
          {[0, 1, 2, 3, 4].map((bucket) => {
            const matched = items.filter((val) => val % 5 === bucket);
            return (
              <div key={bucket} className="hash-bucket-cell">
                <span className="hash-bucket-idx">mod 5 = {bucket}</span>
                <div className="hash-bucket-vals">
                  {matched.length ? matched.join(' -> ') : 'null'}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`ds-cells-row mode-${mode}`}>
          {items.map((val, idx) => (
            <button
              key={`${val}-${idx}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className={`ds-cell-box ${idx === activeIndex ? 'active' : ''}`}
            >
              <span className="ds-cell-val">{val}</span>
              <span className="ds-cell-idx">[{idx}]</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NetworkLayersVisual({ spec }) {
  const layers = [
    { num: 7, name: 'Application', pdu: 'Data', protocols: 'HTTP, DNS, SMTP' },
    { num: 4, name: 'Transport', pdu: 'Segment / Datagram', protocols: 'TCP, UDP' },
    { num: 3, name: 'Network', pdu: 'Packet', protocols: 'IPv4, IPv6, ICMP' },
    { num: 2, name: 'Data Link', pdu: 'Frame', protocols: 'Ethernet, MAC, ARP' },
    { num: 1, name: 'Physical', pdu: 'Bits', protocols: 'Fiber, Copper, RF' },
  ];
  const [selectedNum, setSelectedNum] = useState(spec?.highlight_layer || 4);
  const current = layers.find((l) => l.num === selectedNum) || layers[1];

  return (
    <div className="visual-preset network-layers-visual" data-testid="visual-network-layers">
      <div className="network-stack-list">
        {layers.map((layer) => (
          <button
            key={layer.num}
            type="button"
            className={`network-layer-row ${selectedNum === layer.num ? 'active' : ''}`}
            onClick={() => setSelectedNum(layer.num)}
          >
            <span className="layer-num">L{layer.num}</span>
            <span className="layer-name">{layer.name}</span>
            <span className="layer-pdu">{layer.pdu}</span>
          </button>
        ))}
      </div>
      <p className="visual-foot-note">
        Layer {current.num} ({current.name}): Encapsulates payload as <strong>{current.pdu}</strong> · Key protocols: {current.protocols}
      </p>
    </div>
  );
}

function FlowConceptVisual({ spec, externalHighlight, activeElements }) {
  const nodes = Array.isArray(spec?.nodes) && spec.nodes.length ? spec.nodes : [{ id: 'n0', label: 'Core Topic', kind: 'root' }];
  const edges = Array.isArray(spec?.edges) ? spec.edges : [];
  const focusId = externalHighlight?.focus_node || activeElements?.[0] || nodes[0]?.id;

  const width = Math.max(460, nodes.length * 140);
  return (
    <svg viewBox={`0 0 ${width} 165`} className="omega-diagram-svg" role="img" aria-label="Concept Flow Diagram">
      <defs>
        <marker id="flowArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#5b6df6" />
        </marker>
      </defs>
      {edges.map((e, idx) => {
        const sIdx = Math.max(0, nodes.findIndex((n) => n.id === e.source));
        const tIdx = Math.max(0, nodes.findIndex((n) => n.id === e.target));
        const sx = 82 + sIdx * 135;
        const tx = 82 + tIdx * 135;
        const y = 82;
        return (
          <g key={`${e.source}-${e.target}-${idx}`}>
            <path
              d={Math.abs(tIdx - sIdx) > 1 ? `M ${sx} 56 Q ${(sx + tx) / 2} 18 ${tx} 56` : `M ${sx + 48} ${y} L ${tx - 48} ${y}`}
              fill="none"
              stroke="#7e8cf5"
              strokeWidth="2.1"
              markerEnd="url(#flowArrow)"
            />
            {e.label && (
              <text x={(sx + tx) / 2} y={Math.abs(tIdx - sIdx) > 1 ? 30 : 70} textAnchor="middle" className="svg-edge-label">
                {e.label.slice(0, 20)}
              </text>
            )}
          </g>
        );
      })}
      {nodes.map((node, idx) => {
        const x = 22 + idx * 135;
        const isActive = node.id === focusId || activeElements?.includes(node.id);
        return (
          <g key={node.id} transform={`translate(${x}, 54)`}>
            <rect width="120" height="54" rx="14" className={`svg-node-rect ${isActive ? 'active' : ''}`} />
            <text x="60" y="31" textAnchor="middle" className="svg-node-title">
              {String(node.label || '').slice(0, 18)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function SequenceVisual({ spec }) {
  const actors = Array.isArray(spec?.actors) && spec.actors.length ? spec.actors : ['Student', 'RAG', 'Notes'];
  const messages = Array.isArray(spec?.messages) ? spec.messages : [];
  const spacing = Math.max(130, Math.floor(460 / Math.max(1, actors.length)));
  const height = 74 + messages.length * 40;

  return (
    <svg viewBox={`0 0 ${Math.max(460, actors.length * spacing + 40)} ${height}`} className="omega-diagram-svg" role="img" aria-label="Sequence Diagram">
      <defs>
        <marker id="seqArrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0,0 L8,4 L0,8 Z" fill="#5b6df6" />
        </marker>
      </defs>
      {actors.map((actor, idx) => {
        const cx = 75 + idx * spacing;
        return (
          <g key={actor}>
            <rect x={cx - 56} y="12" width="112" height="30" rx="9" className="svg-node-rect" />
            <text x={cx} y="31" textAnchor="middle" className="svg-node-title">{actor.slice(0, 16)}</text>
            <line x1={cx} y1="42" x2={cx} y2={height - 12} className="svg-lifeline" />
          </g>
        );
      })}
      {messages.map((m, idx) => {
        const sIdx = Math.max(0, actors.indexOf(m.from));
        const tIdx = Math.max(0, actors.indexOf(m.to));
        const sx = 75 + sIdx * spacing;
        const tx = 75 + (tIdx === -1 ? Math.min(actors.length - 1, sIdx + 1) : tIdx) * spacing;
        const y = 72 + idx * 38;
        return (
          <g key={idx}>
            <line x1={sx} y1={y} x2={tx} y2={y} stroke="#5b6df6" strokeWidth="2.2" markerEnd="url(#seqArrow)" />
            <text x={(sx + tx) / 2} y={y - 7} textAnchor="middle" className="svg-edge-label">
              {String(m.label || '').slice(0, 42)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Unified Allowlisted Visual Explanation Renderer (Zero eval / Zero arbitrary HTML injection).
 */
export default function VisualExplanationRenderer({
  visualSpec,
  activeStep = null,
  onSelectVisualType = null,
}) {
  const containerRef = useRef(null);
  const visualType = visualSpec?.visual_type || 'flowchart';
  const diagramSpec = visualSpec?.diagram_spec || {};
  const externalHighlight = activeStep?.highlight_state || {};
  const activeElements = activeStep?.active_elements || [];

  const downloadSvg = () => {
    const svgEl = containerRef.current?.querySelector('svg');
    if (!svgEl || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
    const serialized = new XMLSerializer().serializeToString(svgEl);
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${visualType}-diagram.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderedDiagram = useMemo(() => {
    if (!visualSpec || visualType === 'none') return null;
    switch (visualType) {
      case 'os_deadlock':
        return <OsDeadlockVisual spec={diagramSpec} externalHighlight={externalHighlight} />;
      case 'tcp_handshake':
        return <TcpHandshakeVisual spec={diagramSpec} externalHighlight={externalHighlight} />;
      case 'db_normalization':
        return <DbNormalizationVisual spec={diagramSpec} externalHighlight={externalHighlight} />;
      case 'data_structures':
        return <DataStructuresVisual spec={diagramSpec} />;
      case 'network_layers':
        return <NetworkLayersVisual spec={diagramSpec} />;
      case 'comparison_table': {
        const cols = Array.isArray(diagramSpec.columns) ? diagramSpec.columns : ['Concept', 'Detail'];
        const rows = Array.isArray(diagramSpec.rows) ? diagramSpec.rows : [];
        return (
          <div className="omega-table-wrap" data-testid="visual-comparison-table">
            <table className="omega-mini-table">
              <thead>
                <tr>{cols.map((c, i) => <th key={i}>{c}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((r, ri) => (
                  <tr key={ri}>
                    {(Array.isArray(r) ? r : [String(r)]).map((cell, ci) => <td key={ci}>{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      case 'timeline': {
        const events = Array.isArray(diagramSpec.events) ? diagramSpec.events : [];
        const activeIdx = typeof externalHighlight?.stage === 'number' ? externalHighlight.stage : -1;
        return (
          <div className="omega-timeline-list" data-testid="visual-timeline">
            {events.map((ev, idx) => (
              <div key={idx} className={`omega-timeline-item ${idx === activeIdx ? 'active' : ''}`}>
                <span className="tl-phase">{ev.phase || `Stage ${idx + 1}`}</span>
                <div className="tl-body">
                  <strong>{ev.title}</strong>
                  <p>{ev.detail}</p>
                </div>
              </div>
            ))}
          </div>
        );
      }
      case 'math_graph': {
        const pts = Array.isArray(diagramSpec.points) ? diagramSpec.points : [];
        return (
          <div className="omega-math-chart" style={{ width: '100%', height: 220 }} data-testid="visual-math-graph">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={pts} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                <XAxis dataKey="x" name={diagramSpec.x_label || 'x'} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="y" name={diagramSpec.series_a || 'Series A'} stroke="#5b6df6" strokeWidth={2.5} dot={{ r: 3 }} />
                {pts.some((p) => typeof p.baseline === 'number') && (
                  <Line type="monotone" dataKey="baseline" name={diagramSpec.series_b || 'Baseline'} stroke="#22c55e" strokeDasharray="4 4" strokeWidth={2} />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        );
      }
      case 'sequence':
        return <SequenceVisual spec={diagramSpec} />;
      case 'concept_map':
      case 'flowchart':
      default:
        return <FlowConceptVisual spec={diagramSpec} externalHighlight={externalHighlight} activeElements={activeElements} />;
    }
  }, [activeElements, diagramSpec, externalHighlight, visualSpec, visualType]);

  if (!visualSpec || visualType === 'none') return null;

  return (
    <section
      ref={containerRef}
      className="omega-visual-card"
      data-testid="visual-explanation-card"
      data-visual-type={visualType}
    >
      <header className="visual-card-header">
        <div>
          <span className="visual-kicker">
            <Layers size={13} />
            {visualType.replace('_', ' ').toUpperCase()}
          </span>
          <h4>{visualSpec.title || 'Interactive Concept Visual'}</h4>
          {visualSpec.summary && <p className="muted small">{visualSpec.summary}</p>}
        </div>
        <div className="visual-header-controls">
          {onSelectVisualType && (
            <select
              aria-label="Visual layout type"
              className="compact-select"
              value={visualType}
              onChange={(e) => onSelectVisualType(e.target.value)}
            >
              <option value="flowchart">Flowchart</option>
              <option value="concept_map">Concept Map</option>
              <option value="comparison_table">Comparison Table</option>
              <option value="timeline">Timeline</option>
              <option value="sequence">Sequence Diagram</option>
              <option value="math_graph">Math Curve</option>
              <option value="os_deadlock">OS Deadlock</option>
              <option value="tcp_handshake">TCP Handshake</option>
              <option value="db_normalization">DB Normalization</option>
              <option value="data_structures">Data Structures</option>
              <option value="network_layers">Network Layers</option>
            </select>
          )}
          <button type="button" className="ghost-btn compact-btn" onClick={downloadSvg} title="Download SVG visual">
            <Download size={14} /> SVG
          </button>
        </div>
      </header>
      <div className="visual-card-body">{renderedDiagram}</div>
    </section>
  );
}
