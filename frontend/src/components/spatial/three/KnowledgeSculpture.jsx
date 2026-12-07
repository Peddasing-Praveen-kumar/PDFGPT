import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import {
  AmberGlassMaterial,
  BrushedGraphiteMaterial,
  CeramicPorcelainMaterial,
  EmberStudioLighting,
} from './SceneMaterials';
import { useMotionPreferences } from '../MotionPreferences';

/**
 * Hero Ember Knowledge Sculpture:
 * Sculpted translucent Amber-Glass Shell + Warm Lattice Core + Brushed Graphite Calibrated Halo +
 * Orbiting Ceramic Study Slabs (inspired by visual hero reference artwork).
 */
function KnowledgeSculptureRig() {
  const rootRef = useRef(null);
  const ringOuterRef = useRef(null);
  const ringInnerRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  const slabs = useMemo(
    () => [
      { pos: [-1.48, 0.38, -0.34], rot: [0.14, 0.38, -0.14], color: '#F5F3EF', size: [1.02, 1.32, 0.072] },
      { pos: [1.46, -0.18, -0.3], rot: [-0.14, -0.44, 0.14], color: '#FFF0E5', size: [0.98, 1.24, 0.072] },
      { pos: [0.76, -0.84, -0.52], rot: [0.24, -0.2, 0.1], color: '#3A3632', size: [1.14, 0.78, 0.072] },
    ],
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rootRef.current) {
      const targetX = state.pointer.y * 0.16;
      const targetY = state.pointer.x * 0.24 + (allowContinuousMotion ? state.clock.elapsedTime * 0.14 : 0);
      rootRef.current.rotation.x += (targetX - rootRef.current.rotation.x) * Math.min(1, dt * 4);
      rootRef.current.rotation.y += (targetY - rootRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (ringOuterRef.current && allowContinuousMotion) {
      ringOuterRef.current.rotation.z += dt * 0.28;
      ringOuterRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.45) * 0.2 + 0.56;
    }
    if (ringInnerRef.current && allowContinuousMotion) {
      ringInnerRef.current.rotation.z -= dt * 0.22;
    }
  });

  return (
    <group ref={rootRef}>
      <EmberStudioLighting intensityScale={1.08} />
      <pointLight position={[0.2, 1.4, 2.6]} intensity={1.45} color="#F97316" distance={9} />

      {/* Outer Translucent Sculpted Amber-Glass Shell + Warm Inner Lattice Core */}
      <Float speed={allowContinuousMotion ? 1.55 : 0} rotationIntensity={0.22} floatIntensity={0.28}>
        <group position={[0, 0.1, 0.2]}>
          <mesh scale={[0.92, 1.14, 0.92]}>
            <icosahedronGeometry args={[0.74, 2]} />
            <AmberGlassMaterial />
          </mesh>
          <mesh rotation={[0.4, 0.6, 0.2]}>
            <icosahedronGeometry args={[0.42, 0]} />
            <meshStandardMaterial
              color="#FFB86B"
              emissive="#F97316"
              emissiveIntensity={0.5}
              roughness={0.2}
              metalness={0.35}
            />
          </mesh>
        </group>
      </Float>

      {/* Calibrated Brushed Graphite Outer Orbital Ring */}
      <mesh ref={ringOuterRef} rotation={[0.56, 0.22, 0]}>
        <torusGeometry args={[1.42, 0.036, 18, 76]} />
        <BrushedGraphiteMaterial />
      </mesh>

      {/* Warm Amber Inner Orbit Track */}
      <mesh ref={ringInnerRef} rotation={[-0.68, 0.42, 0.3]}>
        <torusGeometry args={[1.18, 0.022, 14, 64]} />
        <meshStandardMaterial color="#FF934D" roughness={0.24} metalness={0.55} />
      </mesh>

      {/* Porcelain Ceramic & Graphite Study Notebooks */}
      {slabs.map((c, i) => (
        <Float
          key={i}
          speed={allowContinuousMotion ? 1.18 + i * 0.16 : 0}
          floatIntensity={0.22}
          rotationIntensity={0.12}
        >
          <RoundedBox args={c.size} radius={0.07} smoothness={3} position={c.pos} rotation={c.rot}>
            {c.color === '#F5F3EF' ? (
              <CeramicPorcelainMaterial />
            ) : c.color === '#242321' ? (
              <BrushedGraphiteMaterial />
            ) : (
              <meshStandardMaterial color={c.color} roughness={0.36} metalness={0.08} />
            )}
          </RoundedBox>
        </Float>
      ))}
    </group>
  );
}

export default function KnowledgeSculpture({ fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.1, 4.9], fov: 40 }}
      className="three-hero-canvas"
      ariaLabel="Interactive 3D Ember knowledge sculpture"
      minHeight={240}
    >
      <KnowledgeSculptureRig />
    </SpatialCanvasWrapper>
  );
}
