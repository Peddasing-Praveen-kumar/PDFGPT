import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import { useMotionPreferences } from '../MotionPreferences';

function IntelligenceOrbMesh({ orbState = 'idle' }) {
  const coreRef = useRef(null);
  const ringARef = useRef(null);
  const ringBRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  const palette = {
    idle: { core: '#5374f4', ringA: '#a5b8ff', ringB: '#dad5fc', speed: 0.45 },
    listening: { core: '#da8ef2', ringA: '#ffd2ba', ringB: '#f3c65d', speed: 1.35 },
    processing: { core: '#5374f4', ringA: '#bce5d7', ringB: '#f3c65d', speed: 1.9 },
    error: { core: '#f78d2d', ringA: '#ffd2ba', ringB: '#f3c65d', speed: 0.25 },
    disabled: { core: '#98a0be', ringA: '#c8d4ff', ringB: '#e0e4ee', speed: 0 },
  }[orbState] || { core: '#5374f4', ringA: '#a5b8ff', ringB: '#dad5fc', speed: 0.45 };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const mult = allowContinuousMotion ? palette.speed : 0;
    if (coreRef.current && mult > 0) {
      const pulse = orbState === 'listening' ? 1 + Math.sin(state.clock.elapsedTime * 5) * 0.07 : 1;
      coreRef.current.scale.setScalar(pulse);
      coreRef.current.rotation.y += dt * mult * 0.6;
    }
    if (ringARef.current && mult > 0) {
      ringARef.current.rotation.z += dt * mult * 0.9;
      ringARef.current.rotation.x += dt * mult * 0.45;
    }
    if (ringBRef.current && mult > 0) {
      ringBRef.current.rotation.y -= dt * mult * 0.8;
    }
  });

  return (
    <group>
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 4, 4]} intensity={1.2} color="#ffffff" />
      <pointLight position={[-2, -2, 3]} intensity={0.85} color={palette.core} />

      <mesh ref={coreRef}>
        <sphereGeometry args={[0.72, 32, 32]} />
        <meshPhysicalMaterial
          color={palette.core}
          roughness={0.14}
          metalness={0.12}
          clearcoat={1}
          clearcoatRoughness={0.1}
          transmission={0.32}
          thickness={0.8}
        />
      </mesh>

      <mesh ref={ringARef} rotation={[0.7, 0.3, 0]}>
        <torusGeometry args={[1.08, 0.036, 16, 64]} />
        <meshStandardMaterial color={palette.ringA} roughness={0.22} metalness={0.55} />
      </mesh>

      <mesh ref={ringBRef} rotation={[-0.65, 0.55, 0.4]}>
        <torusGeometry args={[1.22, 0.026, 16, 64]} />
        <meshStandardMaterial color={palette.ringB} roughness={0.25} metalness={0.5} />
      </mesh>
    </group>
  );
}

export default function ThreeIntelligenceOrb({ state = 'idle', fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0, 3.6], fov: 38 }}
      className="three-orb-canvas"
      ariaLabel="AI intelligence orb"
      minHeight={132}
    >
      <IntelligenceOrbMesh orbState={state} />
    </SpatialCanvasWrapper>
  );
}
