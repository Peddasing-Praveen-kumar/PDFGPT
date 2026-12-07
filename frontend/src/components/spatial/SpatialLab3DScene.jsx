import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Layers, RotateCcw } from 'lucide-react';
import { useMotionPreferences } from './MotionPreferences';

export function detectWebGLSupport() {
  if (typeof document === 'undefined') return false;
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '')) return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

/**
 * Interactive 3D projected viewport (Canvas / WebGL capability check + static SVG fallback).
 * Supports drag-to-orbit inspection without importing multi-megabyte WebGL frameworks.
 */
export default function SpatialLab3DScene({
  lab = 'subnet', // 'subnet' | 'regression' | 'traversal'
  subnetData,
  regressionData,
  traversalOrder = [],
}) {
  const { effectiveMode, reducedMotion, tabVisible } = useMotionPreferences();
  const webglAvailable = useMemo(() => detectWebGLSupport(), []);
  const [forceFallback, setForceFallback] = useState(false);
  const [yaw, setYaw] = useState(0.55);
  const [pitch, setPitch] = useState(0.38);
  const canvasRef = useRef(null);
  const dragRef = useRef({ active: false, x: 0, y: 0 });

  const useInteractiveCanvas = webglAvailable && !forceFallback && effectiveMode !== 'essential' && !reducedMotion;

  useEffect(() => {
    if (!useInteractiveCanvas || !canvasRef.current) return undefined;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = 0;
    let phase = 0;

    const project = (x, y, z, w, h, curYaw, curPitch) => {
      const cy = Math.cos(curYaw);
      const sy = Math.sin(curYaw);
      const cp = Math.cos(curPitch);
      const sp = Math.sin(curPitch);

      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const scale = 280 / (280 + z2 * 48);
      return {
        sx: w / 2 + x1 * scale * 34,
        sy: h / 2 - y2 * scale * 34,
        scale,
        z: z2,
      };
    };

    const draw = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 480));
      const h = Math.max(200, Math.round(rect.height || 240));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Subtle floor depth grid
      ctx.strokeStyle = 'rgba(194, 65, 12, 0.14)';
      ctx.lineWidth = 1;
      for (let g = -2; g <= 2; g += 1) {
        const a = project(g, -1.6, -2, w, h, yaw, pitch);
        const b = project(g, -1.6, 2, w, h, yaw, pitch);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.stroke();

        const c = project(-2, -1.6, g, w, h, yaw, pitch);
        const d = project(2, -1.6, g, w, h, yaw, pitch);
        ctx.beginPath();
        ctx.moveTo(c.sx, c.sy);
        ctx.lineTo(d.sx, d.sy);
        ctx.stroke();
      }

      if (lab === 'subnet') {
        const nodes = [
          { label: 'Client Host', x: -2.1, y: 0.2, z: -0.6, color: '#FFF0E5' },
          { label: `Gateway ${subnetData?.network || 'Subnet'}`, x: 0, y: 0.7, z: 0.4, color: '#F97316' },
          { label: 'Switch Core', x: 2.0, y: 0.1, z: -0.5, color: '#FFB86B' },
          { label: `Broadcast`, x: 0.1, y: -0.9, z: 1.4, color: '#F5F3EF' },
        ];
        const links = [
          [0, 1],
          [1, 2],
          [1, 3],
        ];
        ctx.strokeStyle = '#C2410C';
        ctx.lineWidth = 2;
        links.forEach(([i, j]) => {
          const p1 = project(nodes[i].x, nodes[i].y, nodes[i].z, w, h, yaw, pitch);
          const p2 = project(nodes[j].x, nodes[j].y, nodes[j].z, w, h, yaw, pitch);
          ctx.beginPath();
          ctx.moveTo(p1.sx, p1.sy);
          ctx.lineTo(p2.sx, p2.sy);
          ctx.stroke();
        });
        // Animated packet dot
        const t = (phase % 120) / 120;
        const px = -2.1 + 4.1 * t;
        const py = 0.2 + Math.sin(t * Math.PI) * 0.65;
        const pz = -0.6 + Math.sin(t * Math.PI) * 0.9;
        const pkt = project(px, py, pz, w, h, yaw, pitch);
        ctx.fillStyle = '#161525';
        ctx.beginPath();
        ctx.arc(pkt.sx, pkt.sy, 5, 0, Math.PI * 2);
        ctx.fill();

        const projected = nodes
          .map((n) => ({ ...n, p: project(n.x, n.y, n.z, w, h, yaw, pitch) }))
          .sort((a, b) => a.p.z - b.p.z);
        projected.forEach((n) => {
          ctx.fillStyle = n.color;
          ctx.strokeStyle = '#161525';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(n.p.sx, n.p.sy, 14 * n.p.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#242321';
          ctx.font = '600 11px Geist Variable, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(n.label, n.p.sx, n.p.sy - 18);
        });
      } else if (lab === 'regression') {
        const pts = (regressionData?.points || []).slice(0, 14);
        pts.forEach((pt, idx) => {
          const nx = ((pt.hp - 100) / 80) * 1.9;
          const ny = ((pt.mpg - 22) / 12) * 1.4;
          const nz = ((idx % 3) - 1) * 0.55;
          const pr = project(nx, ny, nz, w, h, yaw, pitch);
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, 5.5 * pr.scale, 0, Math.PI * 2);
          ctx.fill();
        });
        // Regression plane spine
        const l1 = project(-2.1, 1.0, 0, w, h, yaw, pitch);
        const l2 = project(2.1, -1.0, 0, w, h, yaw, pitch);
        ctx.strokeStyle = '#242321';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(l1.sx, l1.sy);
        ctx.lineTo(l2.sx, l2.sy);
        ctx.stroke();
      } else {
        const coords = {
          A: [0, 1.3, 0],
          B: [-1.4, 0.2, 0.5],
          C: [1.4, 0.2, -0.5],
          D: [-2.0, -1.0, 0.9],
          E: [-0.5, -1.0, 0.3],
          F: [1.1, -1.0, -0.3],
        };
        const edges = [['A', 'B'], ['A', 'C'], ['B', 'D'], ['B', 'E'], ['C', 'F'], ['E', 'F']];
        ctx.strokeStyle = 'rgba(22, 21, 37, 0.28)';
        ctx.lineWidth = 1.6;
        edges.forEach(([u, v]) => {
          const pu = project(...coords[u], w, h, yaw, pitch);
          const pv = project(...coords[v], w, h, yaw, pitch);
          ctx.beginPath();
          ctx.moveTo(pu.sx, pu.sy);
          ctx.lineTo(pv.sx, pv.sy);
          ctx.stroke();
        });
        Object.entries(coords).forEach(([k, xyz]) => {
          const p = project(...xyz, w, h, yaw, pitch);
          const visited = traversalOrder.includes(k);
          ctx.fillStyle = visited ? '#F97316' : '#FFFFFF';
          ctx.strokeStyle = '#242321';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, 14 * p.scale, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = visited ? '#161616' : '#242321';
          ctx.font = '700 12px Space Grotesk Variable, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(k, p.sx, p.sy);
        });
      }

      ctx.restore();
      if (tabVisible && effectiveMode === 'immersive') {
        phase += 1;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [useInteractiveCanvas, lab, subnetData, regressionData, traversalOrder, yaw, pitch, tabVisible, effectiveMode]);

  return (
    <div className="spatial-lab-3d-wrap depth-level-2" data-testid="spatial-lab-3d-scene">
      <div className="spatial-lab-3d-head">
        <span className="pill-subtle">
          <Layers size={13} />
          <span>{useInteractiveCanvas ? 'Interactive 3D Viewport (Drag to Orbit)' : 'Static Spatial Projection'}</span>
        </span>
        <div className="banner-actions">
          {useInteractiveCanvas && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setYaw(0.55);
                setPitch(0.38);
              }}
            >
              <RotateCcw size={13} />
              <span>Reset Angle</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setForceFallback((f) => !f)}
            data-testid="toggle-webgl-fallback"
          >
            <Eye size={13} />
            <span>{forceFallback ? 'Use Interactive Viewport' : 'Static SVG Fallback'}</span>
          </button>
        </div>
      </div>

      {useInteractiveCanvas ? (
        <canvas
          ref={canvasRef}
          className="spatial-lab-canvas"
          aria-label={`Interactive 3D projection for ${lab}`}
          onPointerDown={(e) => {
            dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
            setYaw((y) => y + dx * 0.01);
            setPitch((p) => Math.max(-1.1, Math.min(1.1, p + dy * 0.01)));
          }}
          onPointerUp={() => {
            dragRef.current.active = false;
          }}
        />
      ) : (
        <div className="spatial-lab-fallback" data-testid="spatial-lab-static-fallback">
          <svg viewBox="0 0 360 140" className="spatial-fallback-svg" role="img" aria-label={`Static diagram for ${lab}`}>
            <rect x="16" y="18" width="90" height="44" rx="10" fill="var(--periwinkle-tint)" stroke="var(--electric-blue)" />
            <text x="61" y="44" textAnchor="middle" fontSize="12" fill="var(--text)">Source Node</text>
            <line x1="106" y1="40" x2="148" y2="40" stroke="var(--text-secondary)" strokeWidth="2" />
            <rect x="148" y="18" width="94" height="44" rx="10" fill="var(--yellow)" stroke="var(--ink-black)" />
            <text x="195" y="44" textAnchor="middle" fontSize="12" fill="#161525">Deterministic Compute</text>
            <line x1="242" y1="40" x2="274" y2="40" stroke="var(--text-secondary)" strokeWidth="2" />
            <rect x="274" y="18" width="70" height="44" rx="10" fill="var(--mint)" stroke="var(--ink-black)" />
            <text x="309" y="44" textAnchor="middle" fontSize="12" fill="#161525">Output</text>
            <text x="180" y="106" textAnchor="middle" fontSize="11" fill="var(--text-secondary)">
              {webglAvailable ? 'Static fallback mode enabled cleanly' : 'WebGL unavailable — accessible SVG fallback active'}
            </text>
          </svg>
        </div>
      )}
    </div>
  );
}
