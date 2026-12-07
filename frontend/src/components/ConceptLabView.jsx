import React, { Suspense, lazy, useMemo, useState } from 'react';
import { FlaskConical, Network, RotateCcw, SlidersHorizontal, StepForward, TrendingUp } from 'lucide-react';
import { askTutor } from '../api';
import MarkdownRenderer from './MarkdownRenderer';

const SpatialLab3DScene = lazy(() => import('./spatial/SpatialLab3DScene'));

const SAMPLE_MPG_ROWS = [
  { car: 'chevrolet chevelle', hp: 130, mpg: 18 },
  { car: 'buick skylark 320', hp: 165, mpg: 15 },
  { car: 'ford pinto', hp: null, mpg: 25 },
  { car: 'amc rebel sst', hp: 150, mpg: 16 },
  { car: 'datsun pl510', hp: 88, mpg: 27 },
  { car: 'volkswagen 1131', hp: 46, mpg: 26 },
  { car: 'toyota corona', hp: 95, mpg: 24 },
  { car: 'ford maverick', hp: null, mpg: 21 },
  { car: 'dodge challenger', hp: 170, mpg: 15 },
  { car: 'honda civic', hp: 67, mpg: 33 },
];

const TRAVERSAL_NODES = {
  A: ['B', 'C'],
  B: ['D', 'E'],
  C: ['F'],
  D: [],
  E: ['F'],
  F: [],
};

function computeIpv4Subnet(ipStr, prefix) {
  const parts = ipStr.trim().split('.').map((n) => Number(n));
  const valid =
    parts.length === 4 &&
    parts.every((p) => Number.isInteger(p) && p >= 0 && p <= 255);
  const safeParts = valid ? parts : [192, 168, 10, 42];
  const cidr = Math.min(32, Math.max(0, Number(prefix) || 0));

  const ipInt =
    ((safeParts[0] << 24) >>> 0) +
    (safeParts[1] << 16) +
    (safeParts[2] << 8) +
    safeParts[3];
  const maskInt = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;

  const toIp = (v) =>
    [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255].join('.');

  const totalAddresses = 2 ** (32 - cidr);
  const usableHosts = cidr >= 31 ? (cidr === 32 ? 1 : 2) : Math.max(0, totalAddresses - 2);
  const firstUsable = cidr >= 31 ? toIp(networkInt) : toIp(networkInt + 1);
  const lastUsable = cidr >= 31 ? toIp(broadcastInt) : toIp(broadcastInt - 1);

  return {
    valid,
    ipDisplay: toIp(ipInt),
    cidr,
    mask: toIp(maskInt),
    wildcard: toIp(wildcardInt),
    network: toIp(networkInt),
    broadcast: toIp(broadcastInt),
    firstUsable,
    lastUsable,
    totalAddresses,
    usableHosts,
  };
}

function computeLinearFit(rows, applyDropna, outlierHp) {
  const working = rows.map((r) => ({ ...r }));
  working.push({ car: 'custom sample point', hp: outlierHp, mpg: Math.max(8, Math.round(42 - 0.14 * outlierHp)) });
  const usable = applyDropna
    ? working.filter((r) => typeof r.hp === 'number' && !Number.isNaN(r.hp))
    : working.map((r) => ({ ...r, hp: typeof r.hp === 'number' ? r.hp : 0 }));

  const n = usable.length;
  const meanX = usable.reduce((s, r) => s + r.hp, 0) / n;
  const meanY = usable.reduce((s, r) => s + r.mpg, 0) / n;
  let num = 0;
  let den = 0;
  for (const r of usable) {
    num += (r.hp - meanX) * (r.mpg - meanY);
    den += (r.hp - meanX) ** 2;
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = meanY - slope * meanX;
  let sse = 0;
  let sst = 0;
  for (const r of usable) {
    const pred = slope * r.hp + intercept;
    sse += (r.mpg - pred) ** 2;
    sst += (r.mpg - meanY) ** 2;
  }
  const r2 = sst > 0 ? 1 - sse / sst : 0;
  const mse = sse / n;
  const droppedCount = applyDropna ? working.length - usable.length : 0;

  return {
    usable,
    droppedCount,
    totalRows: working.length,
    slope,
    intercept,
    r2,
    mse,
  };
}

function runTraversalSteps(mode) {
  const frontier = ['A'];
  const visited = [];
  const seen = new Set(mode === 'bfs' ? ['A'] : []);
  const steps = [{ current: null, visited: [], frontier: ['A'], note: `Initialize ${mode.toUpperCase()} frontier with root A.` }];

  while (frontier.length > 0) {
    const cur = mode === 'bfs' ? frontier.shift() : frontier.pop();
    if (visited.includes(cur)) continue;
    visited.push(cur);
    const neighbors = TRAVERSAL_NODES[cur] || [];
    const added = [];
    if (mode === 'bfs') {
      for (const nb of neighbors) {
        if (!seen.has(nb)) {
          seen.add(nb);
          frontier.push(nb);
          added.push(nb);
        }
      }
    } else {
      for (let i = neighbors.length - 1; i >= 0; i -= 1) {
        const nb = neighbors[i];
        if (!visited.includes(nb)) {
          frontier.push(nb);
          added.push(nb);
        }
      }
    }
    steps.push({
      current: cur,
      visited: [...visited],
      frontier: [...frontier],
      note: `Visit ${cur}; push unvisited neighbors [${added.join(', ') || 'none'}] to ${mode === 'bfs' ? 'queue' : 'stack'}.`,
    });
  }
  return steps;
}

export default function ConceptLabView({ activeDoc, documents = [], modelId }) {
  const [labTab, setLabTab] = useState('subnet');

  // Lab 1: IPv4 CIDR state
  const [ipInput, setIpInput] = useState('192.168.10.42');
  const [prefix, setPrefix] = useState(26);
  const subnet = useMemo(() => computeIpv4Subnet(ipInput, prefix), [ipInput, prefix]);

  // Lab 2: Linear Regression & dropna state
  const [applyDropna, setApplyDropna] = useState(true);
  const [sampleHp, setSampleHp] = useState(110);
  const regression = useMemo(() => computeLinearFit(SAMPLE_MPG_ROWS, applyDropna, sampleHp), [applyDropna, sampleHp]);

  // Lab 3: Graph BFS / DFS Stepper
  const [algoMode, setAlgoMode] = useState('bfs');
  const [stepIdx, setStepIdx] = useState(0);
  const algoSteps = useMemo(() => runTraversalSteps(algoMode), [algoMode]);
  const curAlgoStep = algoSteps[Math.min(stepIdx, algoSteps.length - 1)];

  // Optional Groq explanation grounded in active workshop notes
  const [aiExplain, setAiExplain] = useState(null);
  const [explaining, setExplaining] = useState(false);
  const [explainErr, setExplainErr] = useState(null);

  const handleExplainFromNotes = async () => {
    const docIds = activeDoc ? [activeDoc.doc_id] : documents.map((d) => d.doc_id).slice(0, 1);
    if (docIds.length === 0) return;
    setExplaining(true);
    setExplainErr(null);
    const topicQuestion =
      labTab === 'subnet'
        ? `Explain IPv4 subnetting /${prefix} (subnet mask ${subnet.mask}, ${subnet.usableHosts} hosts) in context of our notes.`
        : labTab === 'regression'
          ? `Explain df.dropna(subset=['horsepower']) and linear regression slope/R2 using our uploaded notes.`
          : `Explain ${algoMode.toUpperCase()} graph traversal and how visited order evolves step by step.`;
    try {
      const res = await askTutor({
        question: topicQuestion,
        mode: 'beginner',
        language: 'en',
        doc_ids: docIds,
        model: modelId || undefined,
      });
      setAiExplain(res);
    } catch (err) {
      setExplainErr(err.message || 'Could not retrieve AI explanation right now.');
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div className="view-scroll">
      <div className="page-container">
        <div className="page-bento-header surface-white-soft">
          <div>
            <span className="page-kicker">Deterministic Interactive Simulations</span>
            <h1>Interactive Concept Labs</h1>
            <p className="muted-sm">
              Experiment deterministically with Networking CIDR math, Regression &amp; missing-value cleaning (<code>dropna</code>),
              and Algorithm traversal steppers — independent of LLM availability.
            </p>
          </div>
          <div className="page-head-actions">
            <button
              type="button"
              className={`chip-toggle ${labTab === 'subnet' ? 'active' : ''}`}
              onClick={() => setLabTab('subnet')}
            >
              <Network size={14} />
              <span>IPv4 Subnetting</span>
            </button>
            <button
              type="button"
              className={`chip-toggle ${labTab === 'regression' ? 'active' : ''}`}
              onClick={() => setLabTab('regression')}
            >
              <TrendingUp size={14} />
              <span>Linear Regression &amp; dropna</span>
            </button>
            <button
              type="button"
              className={`chip-toggle ${labTab === 'graph' ? 'active' : ''}`}
              onClick={() => setLabTab('graph')}
            >
              <FlaskConical size={14} />
              <span>BFS / DFS Stepper</span>
            </button>
          </div>
        </div>

        {labTab === 'subnet' && (
          <div className="diag-two-col" data-testid="concept-lab-subnet">
            <section className="bento-card">
              <h2>CIDR &amp; Subnet Mask Calculator</h2>
              <div className="studio-form-card" style={{ marginTop: 12 }}>
                <div>
                  <label htmlFor="lab-ip-input" className="field-label">IPv4 Host Address</label>
                  <input
                    id="lab-ip-input"
                    type="text"
                    className="text-input mono-num"
                    value={ipInput}
                    onChange={(e) => setIpInput(e.target.value)}
                  />
                  {!subnet.valid && (
                    <small style={{ color: 'var(--error-text)' }}>
                      Showing fallback 192.168.10.42 until 4 valid octets (0–255) are entered.
                    </small>
                  )}
                </div>

                <div>
                  <label htmlFor="lab-cidr-range" className="field-label">
                    CIDR Prefix Length: <code className="mono-num">/{prefix}</code>
                  </label>
                  <input
                    id="lab-cidr-range"
                    type="range"
                    min={8}
                    max={30}
                    value={prefix}
                    onChange={(e) => setPrefix(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="mini-action-row">
                  <button type="button" className="chip-toggle" onClick={() => { setIpInput('192.168.1.10'); setPrefix(24); }}>/24 Class C</button>
                  <button type="button" className="chip-toggle" onClick={() => { setIpInput('192.168.10.42'); setPrefix(26); }}>/26 CS 305 Lab</button>
                  <button type="button" className="chip-toggle" onClick={() => { setIpInput('10.0.0.1'); setPrefix(30); }}>/30 Point-to-Point</button>
                </div>

                <div className="cidr-bit-bar" aria-label={`${prefix} network bits and ${32 - prefix} host bits`}>
                  <div className="cidr-net-bits" style={{ width: `${(prefix / 32) * 100}%` }}>
                    Network ({prefix} bits)
                  </div>
                  <div className="cidr-host-bits" style={{ width: `${((32 - prefix) / 32) * 100}%` }}>
                    Host ({32 - prefix} bits)
                  </div>
                </div>
              </div>
            </section>

            <section className="bento-card">
              <h2>Exact Computed Addressing</h2>
              <div className="diag-kv-list">
                <div className="diag-kv-row"><span>Network Address</span><span className="mono-num"><strong>{subnet.network}/{subnet.cidr}</strong></span></div>
                <div className="diag-kv-row"><span>Subnet Mask</span><span className="mono-num">{subnet.mask}</span></div>
                <div className="diag-kv-row"><span>Broadcast Address</span><span className="mono-num">{subnet.broadcast}</span></div>
                <div className="diag-kv-row"><span>Usable Host Range</span><span className="mono-num">{subnet.firstUsable} – {subnet.lastUsable}</span></div>
                <div className="diag-kv-row"><span>Usable / Total Addresses</span><span className="mono-num">{subnet.usableHosts} usable / {subnet.totalAddresses} total</span></div>
                <div className="diag-kv-row"><span>Wildcard Mask</span><span className="mono-num">{subnet.wildcard}</span></div>
              </div>
            </section>
          </div>
        )}

        {labTab === 'regression' && (
          <div className="diag-two-col" data-testid="concept-lab-regression">
            <section className="bento-card">
              <h2>Missing Value Cleaning &amp; OLS Fit Controls</h2>
              <div className="studio-form-card" style={{ marginTop: 12 }}>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={applyDropna}
                    onChange={(e) => setApplyDropna(e.target.checked)}
                    data-testid="dropna-toggle"
                  />
                  <span>Run <code>df = df.dropna(subset=[&apos;horsepower&apos;])</code></span>
                </label>

                <div>
                  <label htmlFor="sample-hp-range" className="field-label">
                    Adjust Interactive Sample Point Horsepower: <code className="mono-num">{sampleHp} hp</code>
                  </label>
                  <input
                    id="sample-hp-range"
                    type="range"
                    min={50}
                    max={210}
                    value={sampleHp}
                    onChange={(e) => setSampleHp(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="diag-kv-list">
                  <div className="diag-kv-row"><span>Retained / Dropped Rows</span><span className="mono-num">{regression.usable.length} retained · {regression.droppedCount} dropped</span></div>
                  <div className="diag-kv-row"><span>Regression Equation</span><span className="mono-num">mpg = {regression.slope.toFixed(3)}·hp + {regression.intercept.toFixed(2)}</span></div>
                  <div className="diag-kv-row"><span>R² / Mean Squared Error</span><span className="mono-num">R² = {regression.r2.toFixed(3)} · MSE = {regression.mse.toFixed(2)}</span></div>
                </div>
              </div>
            </section>

            <section className="bento-card">
              <h2>Horsepower vs MPG Deterministic Plot</h2>
              <svg viewBox="0 0 360 220" className="lab-scatter-svg" role="img" aria-label="Horsepower versus MPG scatter plot and linear fit">
                <rect x="36" y="14" width="310" height="176" fill="var(--surface-subtle)" rx="8" />
                {[0, 1, 2, 3].map((k) => {
                  const y = 190 - k * 55;
                  return <line key={k} x1="36" y1={y} x2="346" y2={y} stroke="var(--border)" strokeDasharray="3 3" />;
                })}
                {regression.usable.map((pt, i) => {
                  const cx = 46 + (Math.min(220, Math.max(0, pt.hp)) / 220) * 290;
                  const cy = 186 - (Math.min(40, Math.max(5, pt.mpg)) / 40) * 165;
                  return (
                    <circle
                      key={`${pt.car}-${i}`}
                      cx={cx}
                      cy={cy}
                      r={i === regression.usable.length - 1 ? 6 : 4.2}
                      fill={pt.hp === 0 ? '#b42318' : i === regression.usable.length - 1 ? '#ffb347' : '#ff6b00'}
                    />
                  );
                })}
                {(() => {
                  const x1 = 40;
                  const x2 = 200;
                  const y1 = regression.slope * x1 + regression.intercept;
                  const y2 = regression.slope * x2 + regression.intercept;
                  const sx1 = 46 + (x1 / 220) * 290;
                  const sx2 = 46 + (x2 / 220) * 290;
                  const sy1 = 186 - (Math.min(40, Math.max(5, y1)) / 40) * 165;
                  const sy2 = 186 - (Math.min(40, Math.max(5, y2)) / 40) * 165;
                  return <line x1={sx1} y1={sy1} x2={sx2} y2={sy2} stroke="#080808" strokeWidth="2.2" />;
                })()}
              </svg>
              <small className="muted-sm">
                {applyDropna
                  ? 'Missing NaN rows excluded before fitting OLS line — matching Week-8 preprocessing.'
                  : 'Warning: Without dropna, uncleaned null entries distort intercept & slope.'}
              </small>
            </section>
          </div>
        )}

        {labTab === 'graph' && (
          <div className="diag-two-col" data-testid="concept-lab-graph">
            <section className="bento-card">
              <h2>Traversal Algorithm Controls</h2>
              <div className="studio-form-card" style={{ marginTop: 12 }}>
                <div className="mini-action-row">
                  <button
                    type="button"
                    className={`chip-toggle ${algoMode === 'bfs' ? 'active' : ''}`}
                    onClick={() => { setAlgoMode('bfs'); setStepIdx(0); }}
                  >
                    BFS (Queue — FIFO)
                  </button>
                  <button
                    type="button"
                    className={`chip-toggle ${algoMode === 'dfs' ? 'active' : ''}`}
                    onClick={() => { setAlgoMode('dfs'); setStepIdx(0); }}
                  >
                    DFS (Stack — LIFO)
                  </button>
                </div>

                <div className="mini-action-row">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setStepIdx((s) => Math.min(algoSteps.length - 1, s + 1))}
                    disabled={stepIdx >= algoSteps.length - 1}
                    data-testid="graph-next-step"
                  >
                    <StepForward size={14} />
                    <span>Next Step ({stepIdx}/{algoSteps.length - 1})</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setStepIdx(0)}
                  >
                    <RotateCcw size={14} />
                    <span>Reset</span>
                  </button>
                </div>

                <div className="diag-kv-list">
                  <div className="diag-kv-row"><span>Action</span><span>{curAlgoStep.note}</span></div>
                  <div className="diag-kv-row"><span>Visited Order</span><span className="mono-num">[{curAlgoStep.visited.join(' → ') || 'empty'}]</span></div>
                  <div className="diag-kv-row"><span>{algoMode === 'bfs' ? 'Queue' : 'Stack'} Frontier</span><span className="mono-num">[{curAlgoStep.frontier.join(', ') || 'empty'}]</span></div>
                </div>
              </div>
            </section>

            <section className="bento-card">
              <h2>Topology Adjacency State</h2>
              <div className="lab-graph-nodes">
                {Object.entries(TRAVERSAL_NODES).map(([id, edges]) => {
                  const isCur = curAlgoStep.current === id;
                  const isVisited = curAlgoStep.visited.includes(id);
                  return (
                    <div
                      key={id}
                      className={`lab-graph-pill ${isCur ? 'current' : isVisited ? 'visited' : ''}`}
                    >
                      <strong>Node {id}</strong>
                      <small className="mono-num">→ {edges.join(', ') || 'leaf'}</small>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        <Suspense fallback={null}>
          <SpatialLab3DScene
            lab={labTab === 'graph' ? 'traversal' : labTab}
            subnetData={subnet}
            regressionData={{ points: regression.usable }}
            traversalOrder={curAlgoStep.visited}
          />
        </Suspense>

        {(activeDoc || documents.length > 0) && (
          <section className="bento-card">
            <div className="bento-card-head">
              <div>
                <span className="bento-sub-label">Optional Note-Grounded Tie-In</span>
                <h2>Explain This Simulation Using Your Uploaded Notes</h2>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExplainFromNotes}
                disabled={explaining}
              >
                <SlidersHorizontal size={14} />
                <span>{explaining ? 'Querying AI Tutor…' : 'Connect to Active Notes'}</span>
              </button>
            </div>
            {explainErr && <div className="inline-alert-error">{explainErr}</div>}
            {aiExplain && (
              <div className="assistant-text" style={{ marginTop: 10 }}>
                <MarkdownRenderer text={aiExplain.answer} citations={aiExplain.citations || []} />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
