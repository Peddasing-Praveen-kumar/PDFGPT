import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import { useMotionPreferences } from '../MotionPreferences';

function LoginDioramaRig() {
  const stageRef = useRef(null);
  const haloRef = useRef(null);
  const { allowContinuousMotion } = useMotionPreferences();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (stageRef.current) {
      const targetX = state.pointer.y * 0.14;
      const targetY =
        state.pointer.x * 0.22 +
        (allowContinuousMotion ? Math.sin(state.clock.elapsedTime * 0.32) * 0.16 : 0);
      stageRef.current.rotation.x += (targetX - stageRef.current.rotation.x) * Math.min(1, dt * 4);
      stageRef.current.rotation.y += (targetY - stageRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (haloRef.current && allowContinuousMotion) {
      haloRef.current.rotation.z += dt * 0.24;
    }
  });

  return (
    <group ref={stageRef}>
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 5, 5]} intensity={1.25} color="#ffffff" />
      <directionalLight position={[-4, 1, 3]} intensity={0.6} color="#99c8a4" />

      {/* Center Frosted Sage Botanical Sculpture Core */}
      <Float speed={allowContinuousMotion ? 1.4 : 0} floatIntensity={0.22} rotationIntensity={0.18}>
        <RoundedBox args={[1.02, 1.02, 1.02]} radius={0.16} smoothness={4} rotation={[0.32, 0.58, 0.1]}>
          <meshPhysicalMaterial
            color="#99c8a4"
            roughness={0.2}
            metalness={0.14}
            clearcoat={0.85}
            clearcoatRoughness={0.16}
          />
        </RoundedBox>
      </Float>

      {/* Warm Sand-Brass Orbital Ring */}
      <mesh ref={haloRef} rotation={[1.05, 0.25, 0]}>
        <torusGeometry args={[1.26, 0.032, 16, 64]} />
        <meshStandardMaterial color="#ddd2a9" roughness={0.28} metalness={0.58} />
      </mesh>

      {/* Layered Warm-Ivory Floating Paper Notebooks */}
      <Float speed={allowContinuousMotion ? 1.15 : 0} floatIntensity={0.18}>
        <RoundedBox args={[0.92, 1.18, 0.065]} radius={0.05} smoothness={3} position={[-1.25, -0.08, 0.15]} rotation={[0.1, 0.35, -0.16]}>
          <meshStandardMaterial color="#fafbf8" roughness={0.42} metalness={0.04} />
        </RoundedBox>
        <RoundedBox args={[0.85, 1.1, 0.065]} radius={0.05} smoothness={3} position={[-1.42, -0.15, -0.05]} rotation={[0.15, 0.28, -0.26]}>
          <meshStandardMaterial color="#dfe8df" roughness={0.42} metalness={0.04} />
        </RoundedBox>
      </Float>

      {/* Sage & Lavender Study Note Tablet */}
      <Float speed={allowContinuousMotion ? 1.3 : 0} floatIntensity={0.2}>
        <RoundedBox args={[0.82, 0.56, 0.085]} radius={0.08} smoothness={3} position={[1.28, 0.36, 0.18]} rotation={[-0.1, -0.4, 0.12]}>
          <meshStandardMaterial color="#b6b0d8" roughness={0.32} metalness={0.08} />
        </RoundedBox>
      </Float>
    </group>
  );
}

export default function ThreeLoginScene({ fallback = null }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.05, 4.4], fov: 40 }}
      className="three-login-canvas"
      ariaLabel="Interactive 3D student workspace preview"
      minHeight={190}
    >
      <LoginDioramaRig />
    </SpatialCanvasWrapper>
  );
}
