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
      const targetX = state.pointer.y * 0.16;
      const targetY = state.pointer.x * 0.25 + (allowContinuousMotion ? Math.sin(state.clock.elapsedTime * 0.35) * 0.18 : 0);
      stageRef.current.rotation.x += (targetX - stageRef.current.rotation.x) * Math.min(1, dt * 4);
      stageRef.current.rotation.y += (targetY - stageRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (haloRef.current && allowContinuousMotion) {
      haloRef.current.rotation.z += dt * 0.3;
    }
  });

  return (
    <group ref={stageRef}>
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 5, 5]} intensity={1.15} color="#ffffff" />
      <directionalLight position={[-4, 1, 3]} intensity={0.55} color="#5374f4" />

      {/* Center Ceramic + Sapphire Knowledge Core */}
      <Float speed={allowContinuousMotion ? 1.6 : 0} floatIntensity={0.25} rotationIntensity={0.2}>
        <RoundedBox args={[1.05, 1.05, 1.05]} radius={0.14} smoothness={4} rotation={[0.35, 0.6, 0.1]}>
          <meshPhysicalMaterial
            color="#5374f4"
            roughness={0.18}
            metalness={0.18}
            clearcoat={0.9}
            clearcoatRoughness={0.14}
          />
        </RoundedBox>
      </Float>

      {/* Orbiting Milestone Halo */}
      <mesh ref={haloRef} rotation={[1.05, 0.25, 0]}>
        <torusGeometry args={[1.25, 0.035, 16, 64]} />
        <meshStandardMaterial color="#f3c65d" roughness={0.22} metalness={0.68} />
      </mesh>

      {/* Stacked Notes Slabs */}
      <Float speed={allowContinuousMotion ? 1.25 : 0} floatIntensity={0.2}>
        <RoundedBox args={[0.92, 1.18, 0.07]} radius={0.05} smoothness={3} position={[-1.25, -0.1, 0.15]} rotation={[0.1, 0.35, -0.16]}>
          <meshStandardMaterial color="#ffffff" roughness={0.35} metalness={0.05} />
        </RoundedBox>
        <RoundedBox args={[0.85, 1.1, 0.07]} radius={0.05} smoothness={3} position={[-1.42, -0.16, -0.05]} rotation={[0.15, 0.28, -0.26]}>
          <meshStandardMaterial color="#dad5fc" roughness={0.35} metalness={0.05} />
        </RoundedBox>
      </Float>

      {/* Quiz Achievement Accent Pill */}
      <Float speed={allowContinuousMotion ? 1.45 : 0} floatIntensity={0.24}>
        <RoundedBox args={[0.82, 0.56, 0.09]} radius={0.08} smoothness={3} position={[1.28, 0.38, 0.18]} rotation={[-0.1, -0.4, 0.12]}>
          <meshStandardMaterial color="#bce5d7" roughness={0.25} metalness={0.1} />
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
