import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Float, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import {
  AmberGlassMaterial,
  BrushedGraphiteMaterial,
  CeramicPorcelainMaterial,
  EmberStudioLighting,
} from './SceneMaterials';
import { useMotionPreferences } from '../MotionPreferences';

/**
 * Architectural 34-blade Amber/Graphite radial turbine vortex + suspended Ember Knowledge Core
 * (inspired by sculptural login reference artwork, rendered cleanly in 1 instanced draw call).
 */
function LoginSculptureRig({ submitting = false }) {
  const stageRef = useRef(null);
  const coreRef = useRef(null);
  const haloRef = useRef(null);
  const vortexRef = useRef(null);
  const glintsRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { allowContinuousMotion, effectiveMode } = useMotionPreferences();

  const glintPositions = useMemo(() => {
    const count = effectiveMode === 'balanced' ? 24 : 40;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const t = (i / count) * Math.PI * 2;
      const r = 1.15 + (i % 5) * 0.24;
      arr[i * 3] = Math.cos(t) * r;
      arr[i * 3 + 1] = Math.sin(t) * r * 0.86;
      arr[i * 3 + 2] = -0.3 + ((i % 7) - 3) * 0.14;
    }
    return arr;
  }, [effectiveMode]);

  const bladeSpecs = useMemo(() => {
    const count = 34;
    return Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.48;
      return {
        angle,
        x: Math.cos(angle) * radius,
        y: Math.sin(angle) * radius * 0.92,
        z: -0.65 + (i % 2) * 0.04,
        tiltZ: angle + 0.56,
        tiltY: 0.42 + Math.sin(angle * 2) * 0.14,
        scaleY: 0.96 + (i % 3) * 0.06,
      };
    });
  }, []);

  React.useLayoutEffect(() => {
    if (!vortexRef.current) return;
    bladeSpecs.forEach((b, i) => {
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0.24, b.tiltY, b.tiltZ);
      dummy.scale.set(1, b.scaleY, 1);
      dummy.updateMatrix();
      vortexRef.current.setMatrixAt(i, dummy.matrix);
    });
    vortexRef.current.instanceMatrix.needsUpdate = true;
  }, [bladeSpecs, dummy]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const speedMul = submitting ? 2.6 : 1;
    if (stageRef.current) {
      const targetX = state.pointer.y * 0.16;
      const targetY =
        state.pointer.x * 0.24 +
        (allowContinuousMotion ? Math.sin(state.clock.elapsedTime * 0.35) * 0.14 : 0);
      stageRef.current.rotation.x += (targetX - stageRef.current.rotation.x) * Math.min(1, dt * 4);
      stageRef.current.rotation.y += (targetY - stageRef.current.rotation.y) * Math.min(1, dt * 4);
    }
    if (vortexRef.current && allowContinuousMotion) {
      vortexRef.current.rotation.z -= dt * 0.12 * speedMul;
    }
    if (haloRef.current && allowContinuousMotion) {
      haloRef.current.rotation.z += dt * 0.28 * speedMul;
    }
    if (coreRef.current && allowContinuousMotion) {
      coreRef.current.rotation.y += dt * 0.45 * speedMul;
      coreRef.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.7) * 0.18 + 0.28;
    }
    if (glintsRef.current && allowContinuousMotion) {
      glintsRef.current.rotation.z += dt * 0.18 * speedMul;
      glintsRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.42) * 0.16;
    }
  });

  return (
    <group ref={stageRef}>
      <EmberStudioLighting intensityScale={1.05} />
      <pointLight position={[0, -0.3, 1.8]} intensity={1.9} color="#F97316" distance={7} />

      {/* Architectural Radial Amber-Copper Blade Vortex */}
      <instancedMesh ref={vortexRef} args={[null, null, bladeSpecs.length]}>
        <boxGeometry args={[0.16, 1.55, 0.032]} />
        <meshStandardMaterial
          color="#FF7A1A"
          emissive="#8A2B04"
          emissiveIntensity={0.28}
          roughness={0.26}
          metalness={0.55}
        />
      </instancedMesh>

      {/* Translucent Amber-Glass Octahedral Core */}
      <Float speed={allowContinuousMotion ? 1.55 : 0} floatIntensity={0.22} rotationIntensity={0.18}>
        <mesh ref={coreRef} position={[0, 0, 0.22]}>
          <octahedronGeometry args={[0.72, 1]} />
          <AmberGlassMaterial />
        </mesh>
      </Float>

      {/* Brushed Graphite Precision Equatorial Ring */}
      <mesh ref={haloRef} rotation={[1.05, 0.28, 0]}>
        <torusGeometry args={[1.18, 0.036, 18, 72]} />
        <BrushedGraphiteMaterial />
      </mesh>

      {/* Porcelain Ceramic Study Notebooks */}
      <Float speed={allowContinuousMotion ? 1.15 : 0} floatIntensity={0.18}>
        <RoundedBox
          args={[0.84, 1.08, 0.06]}
          radius={0.05}
          smoothness={3}
          position={[-1.24, -0.1, 0.25]}
          rotation={[0.1, 0.36, -0.14]}
        >
          <CeramicPorcelainMaterial />
        </RoundedBox>
        <RoundedBox
          args={[0.78, 1.0, 0.058]}
          radius={0.05}
          smoothness={3}
          position={[-1.4, -0.18, 0.06]}
          rotation={[0.14, 0.28, -0.24]}
        >
          <meshStandardMaterial color="#FFF0E5" roughness={0.38} metalness={0.05} />
        </RoundedBox>
      </Float>

      {/* Peach-Amber Flashcard Slab */}
      <Float speed={allowContinuousMotion ? 1.3 : 0} floatIntensity={0.2}>
        <RoundedBox
          args={[0.78, 0.52, 0.08]}
          radius={0.075}
          smoothness={3}
          position={[1.22, 0.36, 0.28]}
          rotation={[-0.1, -0.4, 0.12]}
        >
          <meshStandardMaterial color="#FFB86B" roughness={0.28} metalness={0.2} />
        </RoundedBox>
      </Float>

      {/* Bounded Warm Amber Micro-Glints */}
      {effectiveMode !== 'essential' && (
        <points ref={glintsRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[glintPositions, 3]}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#FFB86B"
            size={0.055}
            sizeAttenuation
            transparent
            opacity={submitting ? 0.92 : 0.68}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}

export default function EmberLoginScene({ fallback = null, submitting = false }) {
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.05, 4.45], fov: 40 }}
      className="three-login-canvas"
      ariaLabel="Interactive 3D Ember student workspace sculpture"
      minHeight={210}
    >
      <LoginSculptureRig submitting={submitting} />
    </SpatialCanvasWrapper>
  );
}
