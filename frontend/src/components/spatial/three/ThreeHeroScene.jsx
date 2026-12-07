import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import { useMotionPreferences } from '../MotionPreferences';

function KnowledgeConstellationRig() {
  const rootRef = useRef(null);
  const ringRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  const cards = useMemo(
    () => [
      { pos: [-1.42, 0.4, -0.32], rot: [0.18, 0.4, -0.14], color: '#DFE8DF', size: [1.14, 1.46, 0.075] },
      { pos: [1.4, -0.24, -0.24], rot: [-0.14, -0.45, 0.16], color: '#DDD2A9', size: [1.06, 1.36, 0.075] },
      { pos: [0.05, -0.92, 0.42], rot: [0.3, 0.08, 0.08], color: '#C1D8DF', size: [1.34, 0.9, 0.075] },
    ],
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rootRef.current) {
      const targetX = state.pointer.y * 0.16;
      const targetY = state.pointer.x * 0.24 + (allowContinuousMotion ? state.clock.elapsedTime * 0.12 : 0);
      rootRef.current.rotation.x += (targetX - rootRef.current.rotation.x) * Math.min(1, dt * 4);
      rootRef.current.rotation.y += (targetY - rootRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (ringRef.current && allowContinuousMotion) {
      ringRef.current.rotation.z += dt * 0.3;
      ringRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.45) * 0.22 + 0.52;
    }
  });

  return (
    <group ref={rootRef}>
      <ambientLight intensity={0.94} />
      <directionalLight position={[4, 6, 5]} intensity={1.2} color="#ffffff" />
      <directionalLight position={[-4, -2, 3]} intensity={0.65} color="#99C8A4" />
      <pointLight position={[0, 1.8, 2.6]} intensity={0.85} color="#315E47" distance={9} />

      {/* Central Frosted Sage Ceramic Prism */}
      <Float speed={allowContinuousMotion ? 1.55 : 0} rotationIntensity={0.22} floatIntensity={0.3}>
        <mesh position={[0, 0.12, 0.2]}>
          <icosahedronGeometry args={[0.72, 1]} />
          <meshPhysicalMaterial
            color="#315E47"
            roughness={0.22}
            metalness={0.14}
            clearcoat={0.9}
            clearcoatRoughness={0.14}
            transmission={0.2}
            thickness={0.65}
          />
        </mesh>
      </Float>

      {/* Orbital Warm Sand Metallic Ring */}
      <mesh ref={ringRef} rotation={[0.52, 0.22, 0]}>
        <torusGeometry args={[1.38, 0.036, 18, 72]} />
        <meshStandardMaterial color="#DDD2A9" roughness={0.26} metalness={0.62} />
      </mesh>

      {/* Botanical Notebook Slabs */}
      {cards.map((c, i) => (
        <Float
          key={i}
          speed={allowContinuousMotion ? 1.2 + i * 0.18 : 0}
          floatIntensity={0.24}
          rotationIntensity={0.12}
        >
          <RoundedBox args={c.size} radius={0.07} smoothness={3} position={c.pos} rotation={c.rot}>
            <meshStandardMaterial color={c.color} roughness={0.36} metalness={0.06} />
          </RoundedBox>
        </Float>
      ))}
    </group>
  );
}

export default function ThreeHeroScene({ fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.1, 4.9], fov: 40 }}
      className="three-hero-canvas"
      ariaLabel="Interactive 3D knowledge constellation"
      minHeight={235}
    >
      <KnowledgeConstellationRig />
    </SpatialCanvasWrapper>
  );
}
