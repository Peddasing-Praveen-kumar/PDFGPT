import React, { useRef } from 'react';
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

function LearningDeckRig() {
  const rigRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rigRef.current) {
      const targetRx = state.pointer.y * 0.14;
      const targetRy = state.pointer.x * 0.22 + (allowContinuousMotion ? Math.sin(state.clock.elapsedTime * 0.5) * 0.18 : 0);
      rigRef.current.rotation.x += (targetRx - rigRef.current.rotation.x) * Math.min(1, dt * 4);
      rigRef.current.rotation.y += (targetRy - rigRef.current.rotation.y) * Math.min(1, dt * 4);
    }
  });

  return (
    <group ref={rigRef}>
      <EmberStudioLighting intensityScale={1} />
      <Float speed={allowContinuousMotion ? 1.3 : 0} floatIntensity={0.2}>
        <RoundedBox args={[1.38, 0.92, 0.06]} radius={0.07} smoothness={3} position={[0, 0, -0.14]} rotation={[0.14, 0.18, -0.08]}>
          <BrushedGraphiteMaterial />
        </RoundedBox>
        <RoundedBox args={[1.38, 0.92, 0.06]} radius={0.07} smoothness={3} position={[0.04, 0.06, 0]} rotation={[0.1, 0.08, -0.03]}>
          <meshStandardMaterial color="#FFE1CC" roughness={0.36} metalness={0.06} />
        </RoundedBox>
        <RoundedBox args={[1.38, 0.92, 0.065]} radius={0.07} smoothness={3} position={[0.08, 0.12, 0.16]} rotation={[0.06, -0.05, 0.02]}>
          <CeramicPorcelainMaterial />
        </RoundedBox>
        <RoundedBox args={[0.36, 0.1, 0.08]} radius={0.03} smoothness={2} position={[0.08, 0.42, 0.21]} rotation={[0.06, -0.05, 0.02]}>
          <AmberGlassMaterial />
        </RoundedBox>
      </Float>
    </group>
  );
}

export default function LearningDeckScene({ fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.05, 3.3], fov: 38 }}
      className="three-deck-canvas"
      ariaLabel="Interactive 3D Flashcard Deck sculpture"
      minHeight={150}
    >
      <LearningDeckRig />
    </SpatialCanvasWrapper>
  );
}
