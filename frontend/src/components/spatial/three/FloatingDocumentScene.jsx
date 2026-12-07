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

function DocumentSculptureRig() {
  const rigRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (rigRef.current) {
      const targetRx = state.pointer.y * 0.14;
      const targetRy = state.pointer.x * 0.2 + (allowContinuousMotion ? state.clock.elapsedTime * 0.15 : 0);
      rigRef.current.rotation.x += (targetRx - rigRef.current.rotation.x) * Math.min(1, dt * 4);
      rigRef.current.rotation.y += (targetRy - rigRef.current.rotation.y) * Math.min(1, dt * 4);
    }
  });

  return (
    <group ref={rigRef}>
      <EmberStudioLighting intensityScale={1} />
      <Float speed={allowContinuousMotion ? 1.2 : 0} floatIntensity={0.2}>
        {/* Porcelain Volume Base */}
        <RoundedBox args={[1.15, 1.48, 0.1]} radius={0.07} smoothness={3} position={[-0.08, -0.05, 0]} rotation={[0.08, 0.25, -0.06]}>
          <CeramicPorcelainMaterial />
        </RoundedBox>
        {/* Graphite Structural Spine */}
        <RoundedBox args={[0.14, 1.48, 0.14]} radius={0.04} smoothness={2} position={[-0.64, -0.05, 0.08]} rotation={[0.08, 0.25, -0.06]}>
          <BrushedGraphiteMaterial />
        </RoundedBox>
        {/* Amber-Glass Index Bookmark */}
        <RoundedBox args={[0.26, 0.62, 0.05]} radius={0.04} smoothness={2} position={[0.24, 0.62, 0.12]} rotation={[0.05, 0.2, 0.04]}>
          <AmberGlassMaterial />
        </RoundedBox>
      </Float>
    </group>
  );
}

export default function FloatingDocumentScene({ fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.05, 3.6], fov: 38 }}
      className="three-document-canvas"
      ariaLabel="Interactive 3D Document Library object"
      minHeight={160}
    >
      <DocumentSculptureRig />
    </SpatialCanvasWrapper>
  );
}
