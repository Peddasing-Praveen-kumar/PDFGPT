import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line, OrbitControls } from '@react-three/drei';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import { useMotionPreferences } from '../MotionPreferences';

function MindMapConstellation({ nodes = [], edges = [], selectedNodeId, onSelectNode }) {
  const groupRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  const positions = useMemo(() => {
    const posMap = new Map();
    const total = Math.max(1, nodes.length);
    nodes.forEach((n, idx) => {
      if (idx === 0 || n.category === 'root') {
        posMap.set(n.id, [0, 0.1, 0]);
        return;
      }
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const y = 1 - (idx / total) * 2;
      const radiusAtY = Math.sqrt(Math.max(0.12, 1 - y * y));
      const theta = goldenAngle * idx;
      const spread = 2.15 + (idx % 2) * 0.45;
      posMap.set(n.id, [
        Math.cos(theta) * radiusAtY * spread,
        y * 1.45,
        Math.sin(theta) * radiusAtY * spread,
      ]);
    });
    return posMap;
  }, [nodes]);

  useFrame((_state, delta) => {
    if (groupRef.current && allowContinuousMotion) {
      groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.14;
    }
  });

  return (
    <>
      <ambientLight intensity={0.95} />
      <directionalLight position={[4, 5, 5]} intensity={1.1} color="#ffffff" />
      <pointLight position={[-3, 2, 2]} intensity={0.8} color="#5374f4" />
      <OrbitControls enablePan={false} minDistance={2.8} maxDistance={8.5} />

      <group ref={groupRef}>
        {edges.map((e) => {
          const pA = positions.get(e.source);
          const pB = positions.get(e.target);
          if (!pA || !pB) return null;
          const inferred = Boolean(e.supplementary || e.evidence_kind === 'inferred');
          return (
            <Line
              key={e.id || `${e.source}-${e.target}`}
              points={[pA, pB]}
              color={inferred ? '#f59e0b' : '#a5b8ff'}
              lineWidth={inferred ? 1.2 : 1.8}
              dashed={inferred}
              dashScale={4}
            />
          );
        })}

        {nodes.map((n, idx) => {
          const pos = positions.get(n.id) || [0, 0, 0];
          const isSelected = selectedNodeId === n.id;
          const isRoot = idx === 0 || n.category === 'root';
          const isInferred = Boolean(n.supplementary || n.evidence_kind === 'inferred');
          const mastery = n.masteryStatus;
          const color = isSelected
            ? '#f3c65d'
            : mastery === 'weak'
              ? '#f97360'
              : mastery === 'mastered'
                ? '#34d399'
                : isInferred
                  ? '#ffd2ba'
                  : isRoot
                    ? '#5374f4'
                    : '#a5b8ff';

          return (
            <group key={n.id} position={pos}>
              <mesh
                onClick={(ev) => {
                  ev.stopPropagation();
                  onSelectNode?.(n);
                }}
              >
                <sphereGeometry args={[isRoot ? 0.34 : isSelected ? 0.27 : 0.21, 24, 24]} />
                <meshStandardMaterial
                  color={color}
                  roughness={0.22}
                  metalness={0.18}
                />
              </mesh>
              <Html distanceFactor={8} position={[0, isRoot ? 0.44 : 0.32, 0]} center>
                <button
                  type="button"
                  className={`three-node-tag ${isSelected ? 'selected' : ''}`}
                  onClick={() => onSelectNode?.(n)}
                >
                  {n.label}
                </button>
              </Html>
            </group>
          );
        })}
      </group>
    </>
  );
}

export default function ThreeMindMapScene({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  fallback = null,
}) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.3, 5.4], fov: 44 }}
      className="three-mindmap-canvas"
      ariaLabel="Interactive 3D Concept Mind Map"
      minHeight={420}
    >
      <MindMapConstellation
        nodes={nodes}
        edges={edges}
        selectedNodeId={selectedNodeId}
        onSelectNode={onSelectNode}
      />
    </SpatialCanvasWrapper>
  );
}
