import React, { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import SpatialCanvasWrapper from '../spatial/three/SpatialCanvasWrapper';
import { EmberStudioLighting } from '../spatial/three/SceneMaterials';
import { OpticalLiquidPlane } from '../spatial/three/OpticalLiquidShader';
import { useMotionPreferences } from '../motion/MotionEngine';

function usePointerRig(rigRef, baseRot = [0.06, -0.18, 0], animate = true) {
  const { pointer } = useThree();
  const target = useRef(new THREE.Euler(...baseRot));

  useFrame((state, delta) => {
    if (!rigRef.current) return;
    const dt = Math.min(delta, 0.05);
    const sway = animate ? Math.sin(state.clock.elapsedTime * 0.75) * 0.045 : 0;
    const bob = animate ? Math.sin(state.clock.elapsedTime * 1.1) * 0.05 : 0;
    target.current.set(
      baseRot[0] - pointer.y * 0.24,
      baseRot[1] + pointer.x * 0.34 + sway,
      baseRot[2] + pointer.x * -0.06,
    );
    rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, target.current.x, dt * 5);
    rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, target.current.y, dt * 5);
    rigRef.current.rotation.z = THREE.MathUtils.lerp(rigRef.current.rotation.z, target.current.z, dt * 5);
    rigRef.current.position.y = THREE.MathUtils.lerp(rigRef.current.position.y, bob, dt * 4);
  });
}

function FlashcardsRig({ darkMode, animate }) {
  const rigRef = useRef(null);
  const { pointer } = useThree();
  const frontRef = useRef(null);
  const midRef = useRef(null);
  const backRef = useRef(null);

  usePointerRig(rigRef, [0.08, -0.22, -0.04], animate);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const spread = Math.min(0.45, (Math.abs(pointer.x) + Math.abs(pointer.y)) * 0.32);
    if (frontRef.current) {
      frontRef.current.position.z = THREE.MathUtils.lerp(frontRef.current.position.z, 0.28 + spread * 0.5, dt * 6);
    }
    if (midRef.current) {
      midRef.current.position.x = THREE.MathUtils.lerp(midRef.current.position.x, 0.16 + spread * 0.35, dt * 6);
    }
    if (backRef.current) {
      backRef.current.position.x = THREE.MathUtils.lerp(backRef.current.position.x, 0.34 + spread * 0.55, dt * 6);
    }
  });

  return (
    <group ref={rigRef} position={[0, 0, 0.15]}>
      {/* Back Deep Navy Optical Slab */}
      <mesh ref={backRef} position={[0.34, 0.08, -0.28]} rotation={[0.04, 0.16, -0.14]}>
        <boxGeometry args={[1.65, 1.05, 0.08]} />
        <meshPhysicalMaterial
          color="#102344"
          roughness={0.22}
          metalness={0.18}
          clearcoat={0.9}
          clearcoatRoughness={0.12}
        />
      </mesh>

      {/* Middle Warm Amber Glass Slab */}
      <mesh ref={midRef} position={[0.16, 0.03, -0.02]} rotation={[0.02, 0.08, -0.06]}>
        <boxGeometry args={[1.68, 1.08, 0.085]} />
        <meshPhysicalMaterial
          color="#FFB86B"
          transmission={0.62}
          thickness={0.75}
          ior={1.48}
          roughness={0.1}
          clearcoat={1}
        />
      </mesh>

      {/* Front Ivory Translucent Card + Ember Bookmark Rim */}
      <group ref={frontRef} position={[-0.08, -0.02, 0.28]} rotation={[-0.02, -0.04, 0.05]}>
        <mesh>
          <boxGeometry args={[1.72, 1.1, 0.095]} />
          <meshPhysicalMaterial
            color={darkMode ? '#1A2D4F' : '#FFF9EF'}
            transmission={0.48}
            thickness={0.9}
            ior={1.48}
            roughness={0.08}
            clearcoat={1}
          />
        </mesh>
        <mesh position={[-0.56, 0.26, 0.06]}>
          <octahedronGeometry args={[0.13, 0]} />
          <meshStandardMaterial color="#FF7918" emissive="#FF7918" emissiveIntensity={0.45} roughness={0.25} />
        </mesh>
        <mesh position={[0.14, 0.05, 0.055]}>
          <boxGeometry args={[0.92, 0.075, 0.02]} />
          <meshStandardMaterial color={darkMode ? '#FFF9EF' : '#102344'} roughness={0.35} />
        </mesh>
        <mesh position={[0.04, -0.15, 0.055]}>
          <boxGeometry args={[0.72, 0.06, 0.02]} />
          <meshStandardMaterial color="#FF7918" roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

function MindMapRig({ darkMode, animate }) {
  const rigRef = useRef(null);
  usePointerRig(rigRef, [0.1, -0.15, 0], animate);

  const satellites = [
    [-0.95, 0.56, 0.15, '#FFF9EF'],
    [0.98, 0.48, -0.12, '#FFB86B'],
    [-0.86, -0.58, -0.18, '#FF7918'],
    [0.88, -0.52, 0.22, '#355D8C'],
    [0.04, 0.88, -0.14, '#FFF9EF'],
  ];

  return (
    <group ref={rigRef}>
      <mesh>
        <sphereGeometry args={[0.42, 32, 32]} />
        <meshPhysicalMaterial
          color="#FF7918"
          emissive="#C84A0A"
          emissiveIntensity={0.28}
          transmission={0.54}
          thickness={1.1}
          ior={1.48}
          roughness={0.07}
          clearcoat={1}
        />
      </mesh>
      {satellites.map(([x, y, z, col], i) => {
        const start = new THREE.Vector3(0, 0, 0);
        const end = new THREE.Vector3(x, y, z);
        const mid = start.clone().add(end).multiplyScalar(0.5);
        const len = start.distanceTo(end);
        const quat = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          end.clone().normalize(),
        );
        return (
          <group key={i}>
            <mesh position={mid} quaternion={quat}>
              <cylinderGeometry args={[0.028, 0.028, len, 12]} />
              <meshPhysicalMaterial
                color={darkMode ? '#FFB86B' : '#102344'}
                roughness={0.2}
                transparent
                opacity={0.78}
              />
            </mesh>
            <mesh position={[x, y, z]}>
              <sphereGeometry args={[0.2, 24, 24]} />
              <meshPhysicalMaterial
                color={col}
                transmission={0.42}
                thickness={0.7}
                ior={1.45}
                roughness={0.09}
                clearcoat={1}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function LessonsRig({ darkMode, animate }) {
  const rigRef = useRef(null);
  usePointerRig(rigRef, [0.42, -0.46, 0.16], animate);

  return (
    <group ref={rigRef}>
      <mesh position={[0, -0.42, -0.14]}>
        <boxGeometry args={[1.65, 0.07, 1.05]} />
        <meshPhysicalMaterial color="#FFB86B" roughness={0.14} clearcoat={0.9} transmission={0.4} thickness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[1.7, 0.07, 1.08]} />
        <meshPhysicalMaterial color="#102344" roughness={0.18} metalness={0.25} clearcoat={0.85} />
      </mesh>
      <mesh position={[0, 0.42, 0.14]}>
        <boxGeometry args={[1.76, 0.075, 1.12]} />
        <meshPhysicalMaterial
          color={darkMode ? '#223A66' : '#FFF9EF'}
          transmission={0.55}
          thickness={0.8}
          ior={1.48}
          roughness={0.08}
          clearcoat={1}
        />
      </mesh>
      <mesh position={[0, 0.49, 0.14]}>
        <boxGeometry args={[0.56, 0.04, 0.34]} />
        <meshStandardMaterial color="#FF7918" emissive="#C84A0A" emissiveIntensity={0.35} roughness={0.2} />
      </mesh>
    </group>
  );
}

function DefaultSculptureRig({ variant, darkMode, animate }) {
  const rigRef = useRef(null);
  const ringRef = useRef(null);
  usePointerRig(rigRef, [0.12, -0.22, 0], animate);

  useFrame((_, delta) => {
    if (ringRef.current && animate) {
      ringRef.current.rotation.z += Math.min(delta, 0.05) * 0.45;
    }
  });

  if (variant === 'voice') {
    return (
      <group ref={rigRef}>
        <mesh>
          <capsuleGeometry args={[0.26, 0.48, 12, 24]} />
          <meshPhysicalMaterial color="#FF7918" transmission={0.45} thickness={0.8} roughness={0.1} clearcoat={1} />
        </mesh>
        <mesh ref={ringRef} rotation={[Math.PI / 2.6, 0.25, 0]}>
          <torusGeometry args={[0.74, 0.045, 20, 64]} />
          <meshPhysicalMaterial color={darkMode ? '#FFF9EF' : '#102344'} roughness={0.18} metalness={0.3} clearcoat={0.9} />
        </mesh>
        <mesh rotation={[-Math.PI / 3, -0.2, 0]}>
          <torusGeometry args={[0.96, 0.032, 16, 64]} />
          <meshPhysicalMaterial color="#FFB86B" transmission={0.6} thickness={0.5} roughness={0.1} />
        </mesh>
      </group>
    );
  }

  if (variant === 'quiz' || variant === 'recovery') {
    return (
      <group ref={rigRef}>
        <mesh position={[-0.6, -0.32, 0.08]}>
          <boxGeometry args={[0.46, 0.62, 0.46]} />
          <meshPhysicalMaterial color={darkMode ? '#1F3760' : '#102344'} roughness={0.22} metalness={0.18} clearcoat={0.95} />
        </mesh>
        <mesh position={[0, -0.06, 0.16]}>
          <boxGeometry args={[0.48, 1.04, 0.48]} />
          <meshPhysicalMaterial color="#FFB86B" roughness={0.12} clearcoat={1} />
        </mesh>
        <mesh position={[0.6, 0.18, 0.24]}>
          <boxGeometry args={[0.5, 1.48, 0.5]} />
          <meshPhysicalMaterial color="#FF7918" emissive="#C84A0A" emissiveIntensity={0.32} clearcoat={1} roughness={0.1} />
        </mesh>
        <mesh position={[0.6, 1.12, 0.28]}>
          <sphereGeometry args={[0.2, 24, 24]} />
          <meshStandardMaterial color="#102344" roughness={0.22} metalness={0.2} />
        </mesh>
      </group>
    );
  }

  return (
    <group ref={rigRef}>
      <mesh>
        <octahedronGeometry args={[0.58, 0]} />
        <meshPhysicalMaterial
          color="#FF7918"
          emissive="#C84A0A"
          emissiveIntensity={0.24}
          transmission={0.56}
          thickness={1.0}
          ior={1.48}
          roughness={0.08}
          clearcoat={1}
        />
      </mesh>
      <mesh ref={ringRef} rotation={[0.6, 0.3, 0]}>
        <torusGeometry args={[0.92, 0.05, 20, 72]} />
        <meshPhysicalMaterial color={darkMode ? '#FFB86B' : '#102344'} roughness={0.16} clearcoat={0.95} />
      </mesh>
    </group>
  );
}

function HeroSceneContent({ variant, darkMode, animate, maxOptical }) {
  return (
    <>
      <EmberStudioLighting />
      <OpticalLiquidPlane
        position={[0, -0.25, -1.35]}
        scale={[6.8, 4.2, 1]}
        darkMode={darkMode}
        intensity={maxOptical ? 0.95 : 0.65}
        animate={animate}
      />
      {variant === 'flashcards' && <FlashcardsRig darkMode={darkMode} animate={animate} />}
      {variant === 'mindmap' && <MindMapRig darkMode={darkMode} animate={animate} />}
      {variant === 'lessons' && <LessonsRig darkMode={darkMode} animate={animate} />}
      {variant !== 'flashcards' && variant !== 'mindmap' && variant !== 'lessons' && (
        <DefaultSculptureRig variant={variant} darkMode={darkMode} animate={animate} />
      )}
    </>
  );
}

export function StudioHeroScene3D({
  variant = 'mindmap',
  fallback = null,
  className = '',
  minHeight = 178,
}) {
  const { allowContinuousMotion, allowMaxOptical } = useMotionPreferences();
  const darkMode =
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';

  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.05, 3.35], fov: 38 }}
      className={`studio-hero-canvas ${className}`.trim()}
      ariaLabel="Interactive 3D Liquid Glass Studio artwork"
      minHeight={minHeight}
    >
      <HeroSceneContent
        variant={variant}
        darkMode={darkMode}
        animate={allowContinuousMotion}
        maxOptical={allowMaxOptical}
      />
    </SpatialCanvasWrapper>
  );
}

function LoginLiquidRig({ submitting, darkMode, animate }) {
  const rigRef = useRef(null);
  const coreRef = useRef(null);
  const orbitRef = useRef(null);
  const { pointer } = useThree();

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (rigRef.current) {
      const tx = 0.08 - pointer.y * 0.24;
      const ty = -0.18 + pointer.x * 0.38 + (animate ? Math.sin(t * 0.4) * 0.14 : 0);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, tx, dt * 4.5);
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, ty, dt * 4.5);
    }
    if (coreRef.current && animate) {
      coreRef.current.rotation.y += dt * (submitting ? 1.55 : 0.35);
      coreRef.current.rotation.z = Math.sin(t * 0.6) * 0.12;
    }
    if (orbitRef.current && animate) {
      orbitRef.current.rotation.z -= dt * (submitting ? 1.1 : 0.25);
    }
  });

  return (
    <group ref={rigRef}>
      {/* Central Amber Liquid-Glass Knowledge Core */}
      <mesh ref={coreRef} position={[0, 0.06, 0.1]}>
        <icosahedronGeometry args={[0.68, 1]} />
        <meshPhysicalMaterial
          color="#FF7918"
          emissive="#C84A0A"
          emissiveIntensity={submitting ? 0.65 : 0.28}
          transmission={0.62}
          thickness={1.2}
          ior={1.48}
          roughness={0.06}
          clearcoat={1}
          clearcoatRoughness={0.04}
        />
      </mesh>

      {/* Orbiting Smoked/Navy Structural Halo */}
      <mesh ref={orbitRef} rotation={[1.05, 0.3, 0]}>
        <torusGeometry args={[1.18, 0.052, 20, 80]} />
        <meshPhysicalMaterial
          color={darkMode ? '#FFB86B' : '#102344'}
          roughness={0.15}
          metalness={0.35}
          clearcoat={1}
        />
      </mesh>

      {/* Left & Right Floating Frosted Notebook Slabs */}
      <mesh position={[-1.36, -0.18, -0.16]} rotation={[0.15, 0.45, -0.12]}>
        <boxGeometry args={[0.76, 0.96, 0.07]} />
        <meshPhysicalMaterial
          color={darkMode ? '#1A2D4F' : '#FFF9EF'}
          transmission={0.55}
          thickness={0.7}
          ior={1.46}
          roughness={0.09}
          clearcoat={1}
        />
      </mesh>
      <mesh position={[1.38, 0.16, -0.1]} rotation={[-0.12, -0.48, 0.1]}>
        <boxGeometry args={[0.78, 0.98, 0.07]} />
        <meshPhysicalMaterial
          color="#FFB86B"
          transmission={0.64}
          thickness={0.7}
          ior={1.48}
          roughness={0.08}
          clearcoat={1}
        />
      </mesh>
    </group>
  );
}

export function LoginLiquidScene3D({ fallback = null, submitting = false }) {
  const { allowContinuousMotion, allowMaxOptical } = useMotionPreferences();
  const darkMode =
    typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme') === 'dark';

  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0.04, 4.45], fov: 38 }}
      className="three-login-canvas"
      ariaLabel="Interactive 3D Liquid Glass student workspace sculpture"
      minHeight={220}
    >
      <EmberStudioLighting />
      <OpticalLiquidPlane
        position={[0, -0.22, -1.65]}
        scale={[7.6, 4.8, 1]}
        darkMode={darkMode}
        intensity={allowMaxOptical ? 0.95 : 0.72}
        animate={allowContinuousMotion}
      />
      <LoginLiquidRig submitting={submitting} darkMode={darkMode} animate={allowContinuousMotion} />
    </SpatialCanvasWrapper>
  );
}

export default StudioHeroScene3D;
