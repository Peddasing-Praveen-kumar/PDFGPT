import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import SpatialCanvasWrapper from './SpatialCanvasWrapper';
import { useMotionPreferences } from '../MotionPreferences';
import { normalizeOrbState } from '../OrbStateController';

const STATE_PALETTES = {
  IDLE: { core: '#315E47', rim: '#FAFBF8', halo: '#DFE8DF', ringA: '#99C8A4', ringB: '#DDD2A9', speed: 0.42, amp: 0.04 },
  LISTENING: { core: '#244A36', rim: '#DFE8DF', halo: '#99C8A4', ringA: '#FAFBF8', ringB: '#99C8A4', speed: 1.25, amp: 0.12 },
  TRANSCRIBING: { core: '#3F6E57', rim: '#FAFBF8', halo: '#C1D8DF', ringA: '#DDD2A9', ringB: '#99C8A4', speed: 1.5, amp: 0.095 },
  UNDERSTANDING: { core: '#315E47', rim: '#DDD2A9', halo: '#DFE8DF', ringA: '#FAFBF8', ringB: '#B6B0D8', speed: 1.35, amp: 0.08 },
  RETRIEVING: { core: '#2E5966', rim: '#FAFBF8', halo: '#C1D8DF', ringA: '#DDD2A9', ringB: '#99C8A4', speed: 1.7, amp: 0.09 },
  GENERATING: { core: '#315E47', rim: '#DFE8DF', halo: '#99C8A4', ringA: '#FAFBF8', ringB: '#C1D8DF', speed: 1.9, amp: 0.105 },
  SPEAKING: { core: '#3B6B52', rim: '#DDD2A9', halo: '#DFE8DF', ringA: '#FAFBF8', ringB: '#99C8A4', speed: 1.55, amp: 0.115 },
  PAUSED: { core: '#656961', rim: '#FAFBF8', halo: '#E3E6DF', ringA: '#C1D8DF', ringB: '#E3E6DF', speed: 0.1, amp: 0.015 },
  COMPLETED: { core: '#315E47', rim: '#99C8A4', halo: '#DFE8DF', ringA: '#DDD2A9', ringB: '#FAFBF8', speed: 0.6, amp: 0.05 },
  ERROR: { core: '#A53339', rim: '#FAFBF8', halo: '#E7C9CD', ringA: '#EBD7CA', ringB: '#DDD2A9', speed: 0.25, amp: 0.025 },
};

const CORE_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAmp;
  uniform float uAudio;

  void main() {
    vUv = uv;
    float wave = sin(position.x * 4.2 + uTime * 2.3) * cos(position.y * 3.8 + uTime * 1.9);
    float disp = (wave * (uAmp + uAudio * 0.18));
    vec3 displaced = position + normal * disp;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec2 vUv;
  uniform float uTime;
  uniform vec3 uCoreColor;
  uniform vec3 uRimColor;

  void main() {
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - max(0.0, dot(normalize(vNormal), viewDir)), 2.35);
    float band = 0.5 + 0.5 * sin(vUv.y * 8.0 + uTime * 1.6 + vUv.x * 4.0);
    vec3 base = mix(uCoreColor, uCoreColor * 1.24 + vec3(0.14), band * 0.55);
    vec3 col = mix(base, uRimColor, clamp(fresnel * 1.05, 0.0, 1.0));
    gl_FragColor = vec4(col, 0.94);
  }
`;

const HALO_VERTEX_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HALO_FRAGMENT_SHADER = `
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform vec3 uHaloColor;
  void main() {
    vec3 viewDir = normalize(vViewPos);
    float intensity = pow(0.66 - dot(vNormal, viewDir), 3.0);
    gl_FragColor = vec4(uHaloColor, clamp(intensity * 0.85, 0.0, 0.58));
  }
`;

function IntelligenceOrbMesh({ orbState = 'idle', audioLevel = 0, particleCount = 48 }) {
  const groupRef = useRef(null);
  const ringARef = useRef(null);
  const ringBRef = useRef(null);
  const ringCRef = useRef(null);
  const instancedRef = useRef(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { allowContinuousMotion } = useMotionPreferences();

  const normalized = normalizeOrbState(orbState);
  const pal = STATE_PALETTES[normalized] || STATE_PALETTES.IDLE;

  const coreUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uAmp: { value: pal.amp },
      uAudio: { value: 0 },
      uCoreColor: { value: new THREE.Color(pal.core) },
      uRimColor: { value: new THREE.Color(pal.rim) },
    }),
    []
  );

  const haloUniforms = useMemo(
    () => ({
      uHaloColor: { value: new THREE.Color(pal.halo) },
    }),
    []
  );

  const particleSeeds = useMemo(() => {
    const safeCount = Math.max(0, Math.min(72, particleCount || 48));
    return Array.from({ length: safeCount }, (_, i) => {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / Math.max(1, safeCount));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      return {
        phi,
        theta,
        radius: 1.18 + (i % 5) * 0.09,
        speed: 0.4 + (i % 4) * 0.22,
        scale: 0.018 + (i % 3) * 0.008,
      };
    });
  }, [particleCount]);

  const smoothAudioRef = useRef(0);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const mult = allowContinuousMotion ? pal.speed : 0;

    // Smooth color & audio reactivity transitions (500-900ms interpolation feel)
    smoothAudioRef.current += (Math.min(1, Math.max(0, audioLevel)) - smoothAudioRef.current) * 0.18;
    coreUniforms.uTime.value += dt * Math.max(0.25, mult);
    coreUniforms.uAmp.value += (pal.amp - coreUniforms.uAmp.value) * 0.08;
    coreUniforms.uAudio.value = normalized === 'SPEAKING'
      ? Math.max(smoothAudioRef.current, 0.28 + 0.18 * Math.sin(state.clock.elapsedTime * 7.5))
      : smoothAudioRef.current;

    coreUniforms.uCoreColor.value.lerp(new THREE.Color(pal.core), 0.08);
    coreUniforms.uRimColor.value.lerp(new THREE.Color(pal.rim), 0.08);
    haloUniforms.uHaloColor.value.lerp(new THREE.Color(pal.halo), 0.08);

    if (groupRef.current) {
      const targetRx = state.pointer.y * 0.16;
      const targetRy = state.pointer.x * 0.22;
      groupRef.current.rotation.x += (targetRx - groupRef.current.rotation.x) * 0.06;
      groupRef.current.rotation.y += (targetRy - groupRef.current.rotation.y) * 0.06;
      const breathe = allowContinuousMotion ? 1 + Math.sin(state.clock.elapsedTime * 2.1) * 0.025 + smoothAudioRef.current * 0.08 : 1;
      groupRef.current.scale.setScalar(breathe);
    }

    if (ringARef.current && mult > 0) {
      ringARef.current.rotation.z += dt * mult * 0.72;
      ringARef.current.rotation.x += dt * mult * 0.28;
    }
    if (ringBRef.current && mult > 0) {
      ringBRef.current.rotation.y -= dt * mult * 0.64;
      ringBRef.current.rotation.z += dt * mult * 0.22;
    }
    if (ringCRef.current && mult > 0) {
      ringCRef.current.rotation.x -= dt * mult * 0.52;
      ringCRef.current.rotation.y += dt * mult * 0.34;
    }

    if (instancedRef.current && particleSeeds.length > 0) {
      const t = state.clock.elapsedTime;
      const expand = normalized === 'LISTENING' ? 1.12 + smoothAudioRef.current * 0.24 : normalized === 'TRANSCRIBING' ? 0.84 : 1.0;
      particleSeeds.forEach((seed, idx) => {
        const ang = seed.theta + t * seed.speed * Math.max(0.25, mult * 0.45);
        const r = seed.radius * expand;
        dummy.position.set(
          r * Math.sin(seed.phi) * Math.cos(ang),
          r * Math.cos(seed.phi),
          r * Math.sin(seed.phi) * Math.sin(ang)
        );
        dummy.scale.setScalar(seed.scale);
        dummy.updateMatrix();
        instancedRef.current.setMatrixAt(idx, dummy.matrix);
      });
      instancedRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.95} />
      <directionalLight position={[3, 4, 4]} intensity={1.15} color="#ffffff" />
      <pointLight position={[-2.5, -1.5, 3]} intensity={0.9} color={pal.core} />

      {/* Outer Atmospheric Fresnel Glow */}
      <mesh>
        <sphereGeometry args={[0.92, 32, 32]} />
        <shaderMaterial
          vertexShader={HALO_VERTEX_SHADER}
          fragmentShader={HALO_FRAGMENT_SHADER}
          uniforms={haloUniforms}
          side={THREE.BackSide}
          blending={THREE.AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* Luminous GLSL Fresnel Core */}
      <mesh>
        <sphereGeometry args={[0.66, 48, 48]} />
        <shaderMaterial
          vertexShader={CORE_VERTEX_SHADER}
          fragmentShader={CORE_FRAGMENT_SHADER}
          uniforms={coreUniforms}
          transparent
        />
      </mesh>

      {/* Three Counter-Rotating Pearlescent Orbital Ribbons */}
      <mesh ref={ringARef} rotation={[0.72, 0.32, 0.15]}>
        <torusGeometry args={[1.0, 0.032, 16, 72]} />
        <meshStandardMaterial color={pal.ringA} roughness={0.18} metalness={0.48} transparent opacity={0.92} />
      </mesh>

      <mesh ref={ringBRef} rotation={[-0.64, 0.58, 0.42]}>
        <torusGeometry args={[1.12, 0.024, 16, 72]} />
        <meshStandardMaterial color={pal.ringB} roughness={0.22} metalness={0.52} transparent opacity={0.85} />
      </mesh>

      <mesh ref={ringCRef} rotation={[1.12, -0.35, -0.4]}>
        <torusGeometry args={[1.22, 0.016, 12, 64]} />
        <meshStandardMaterial color="#DDD2A9" roughness={0.28} metalness={0.48} transparent opacity={0.78} />
      </mesh>

      {/* Instanced Energy Satellites */}
      {particleSeeds.length > 0 && (
        <instancedMesh ref={instancedRef} args={[null, null, particleSeeds.length]}>
          <sphereGeometry args={[1, 8, 8]} />
          <meshBasicMaterial color={pal.rim} transparent opacity={0.82} />
        </instancedMesh>
      )}
    </group>
  );
}

export default function ThreeIntelligenceOrb({
  state = 'idle',
  audioLevel = 0,
  minHeight = 138,
  fallback = null,
}) {
  const { particleCount } = useMotionPreferences();
  return (
    <SpatialCanvasWrapper
      fallback={fallback}
      camera={{ position: [0, 0, 3.6], fov: 38 }}
      className="three-orb-canvas"
      ariaLabel="Interactive 3D AI intelligence core"
      minHeight={minHeight}
    >
      <IntelligenceOrbMesh orbState={state} audioLevel={audioLevel} particleCount={particleCount} />
    </SpatialCanvasWrapper>
  );
}
