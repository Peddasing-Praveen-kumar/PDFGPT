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
      { pos: [-1.45, 0.42, -0.35], rot: [0.18, 0.4, -0.14], color: '#A5B8FF', size: [1.15, 1.48, 0.08] },
      { pos: [1.42, -0.25, -0.25], rot: [-0.14, -0.45, 0.16], color: '#F3C65D', size: [1.08, 1.38, 0.08] },
      { pos: [0.05, -0.95, 0.42], rot: [0.3, 0.08, 0.08], color: '#BCE5D7', size: [1.35, 0.92, 0.08] },
    ],
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rootRef.current) {
      const targetX = state.pointer.y * 0.18;
      const targetY = state.pointer.x * 0.28 + (allowContinuousMotion ? state.clock.elapsedTime * 0.14 : 0);
      rootRef.current.rotation.x += (targetX - rootRef.current.rotation.x) * Math.min(1, dt * 4);
      rootRef.current.rotation.y += (targetY - rootRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (ringRef.current && allowContinuousMotion) {
      ringRef.current.rotation.z += dt * 0.36;
      ringRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.5) * 0.25 + 0.52;
    }
  });

  return (
    <group ref={rootRef}>
      <ambientLight intensity={0.92} />
      <directionalLight position={[4, 6, 5]} intensity={1.15} color="#ffffff" />
      <directionalLight position={[-4, -2, 3]} intensity={0.65} color="#a5b8ff" />
      <pointLight position={[0, 1.8, 2.6]} intensity={0.95} color="#5374f4" distance={9} />

      {/* Central Ceramic-Glass Prism Sphere */}
      <Float speed={allowContinuousMotion ? 1.8 : 0} rotationIntensity={0.25} floatIntensity={0.35}>
        <mesh position={[0, 0.12, 0.2]}>
          <icosahedronGeometry args={[0.72, 1]} />
          <meshPhysicalMaterial
            color="#5374f4"
            roughness={0.16}
            metalness={0.15}
            clearcoat={0.95}
            clearcoatRoughness={0.12}
            transmission={0.25}
            thickness={0.7}
          />
        </mesh>
      </Float>

      {/* Orbital Sapphire Metallic Ring */}
      <mesh ref={ringRef} rotation={[0.52, 0.22, 0]}>
        <torusGeometry args={[1.38, 0.04, 18, 72]} />
        <meshStandardMaterial color="#dad5fc" roughness={0.22} metalness={0.72} />
      </mesh>

      {/* Ceramic Document Slabs */}
      {cards.map((c, i) => (
        <Float
          key={i}
          speed={allowContinuousMotion ? 1.4 + i * 0.2 : 0}
          floatIntensity={0.28}
          rotationIntensity={0.15}
        >
          <RoundedBox args={c.size} radius={0.07} smoothness={3} position={c.pos} rotation={c.rot}>
            <meshStandardMaterial color={c.color} roughness={0.28} metalness={0.08} />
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
