import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uMotion;

  void main() {
    vUv = uv;
    vec3 pos = position;
    float dist = distance(uv, uPointer);
    float waveA = sin(pos.x * 2.1 + uTime * 0.95) * cos(pos.y * 1.4 - uTime * 0.7);
    float waveB = sin((pos.x + pos.y) * 3.1 - uTime * 1.25);
    float pointerRipple = sin(dist * 12.0 - uTime * 3.2) * exp(-dist * 3.4) * 0.24;
    pos.z += (waveA * 0.11 + waveB * 0.055 + pointerRipple) * uMotion;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vViewPos = -mvPos.xyz;
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  uniform float uTime;
  uniform vec2 uPointer;
  uniform float uDarkMode;
  uniform float uIntensity;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  void main() {
    vec2 uv = vUv;
    float t = uTime * 0.36;

    // Flowing organic fluid domain warp
    float n1 = noise(uv * 3.4 + vec2(t, -t * 0.7));
    float n2 = noise(uv * 6.2 - vec2(t * 0.9, t * 0.45) + n1 * 0.85);
    float meniscusWave = sin(uv.x * 7.2 + t * 1.9 + n1 * 2.1) * 0.045;
    float meniscusDist = abs((uv.y - 0.18) + meniscusWave);
    float meniscusLine = smoothstep(0.036, 0.0, meniscusDist);

    // Localized optical highlight near pointer
    float ptrDist = distance(uv, uPointer);
    float ptrGlow = exp(-ptrDist * 4.4) * 0.55;

    // Fresnel rim calculation
    vec3 viewDir = normalize(vViewPos);
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), viewDir), 0.0), 2.3);

    // Light vs Dark optical glass spectral mix (Section 18 palette)
    vec3 lightBase = vec3(1.0, 0.976, 0.937);       // #FFF9EF Ivory
    vec3 lightAmber = vec3(1.0, 0.722, 0.420);      // #FFB86B Amber Glass
    vec3 lightOrange = vec3(1.0, 0.475, 0.094);     // #FF7918 Signature Orange

    vec3 darkBase = vec3(0.063, 0.137, 0.267);      // #102344 Deep Navy
    vec3 darkSlate = vec3(0.094, 0.169, 0.294);     // Smoked Navy Glass
    vec3 darkAmber = vec3(1.0, 0.650, 0.300);       // Smoked Amber Fresnel

    vec3 baseCol = mix(
      mix(lightBase, lightAmber, smoothstep(0.25, 0.82, n2)),
      mix(darkBase, darkSlate, smoothstep(0.25, 0.82, n2)),
      uDarkMode
    );

    vec3 causticCol = mix(lightOrange, darkAmber, uDarkMode);
    float causticBand = smoothstep(0.62, 0.92, sin((uv.x * 4.2 + n2 * 2.5 - t) * 3.14159) * 0.5 + 0.5);

    vec3 color = baseCol;
    color = mix(color, causticCol, causticBand * 0.26 * uIntensity);
    color += vec3(1.0, 0.985, 0.96) * (meniscusLine * 0.58 + fresnel * 0.34);
    color += causticCol * ptrGlow * 0.45;

    float alpha = (0.16 + causticBand * 0.11 + meniscusLine * 0.32 + ptrGlow * 0.18 + fresnel * 0.18) * uIntensity;
    gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.78));
  }
`;

/**
 * Isolated GLSL Optical Liquid Refraction Mesh for R3F Scenes.
 * Simulates flowing glass meniscus, caustic ripples, and pointer specular deflection.
 */
export function OpticalLiquidPlane({
  position = [0, -0.35, -1.6],
  scale = [9.5, 5.5, 1],
  darkMode = false,
  intensity = 1,
  animate = true,
}) {
  const meshRef = useRef(null);
  const pointerTarget = useRef(new THREE.Vector2(0.5, 0.5));
  const { pointer } = useThree();

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uDarkMode: { value: darkMode ? 1.0 : 0.0 },
        uIntensity: { value: intensity },
        uMotion: { value: animate ? 1.0 : 0.0 },
      },
    });
  }, []);

  useEffect(() => {
    material.uniforms.uDarkMode.value = darkMode ? 1.0 : 0.0;
  }, [darkMode, material]);

  useEffect(() => {
    material.uniforms.uIntensity.value = intensity;
  }, [intensity, material]);

  useEffect(() => {
    material.uniforms.uMotion.value = animate ? 1.0 : 0.0;
  }, [animate, material]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    pointerTarget.current.set(
      THREE.MathUtils.clamp(pointer.x * 0.5 + 0.5, 0, 1),
      THREE.MathUtils.clamp(pointer.y * 0.5 + 0.5, 0, 1),
    );
    material.uniforms.uPointer.value.lerp(pointerTarget.current, dt * 6.5);
    if (animate) {
      material.uniforms.uTime.value = state.clock.elapsedTime;
    }
  });

  return (
    <mesh ref={meshRef} position={position} scale={scale} material={material}>
      <planeGeometry args={[1, 1, 32, 20]} />
    </mesh>
  );
}

/**
 * Physical Curved Amber/Ivory Glass Ribbon using MeshPhysicalMaterial transmission + clearcoat.
 */
export function OpticalMeniscusRibbon({
  position = [0, -1.05, 0.3],
  darkMode = false,
  animate = true,
}) {
  const ribbonRef = useRef(null);

  useFrame((state) => {
    if (!ribbonRef.current || !animate) return;
    const t = state.clock.elapsedTime;
    ribbonRef.current.rotation.z = Math.sin(t * 0.45) * 0.035;
    ribbonRef.current.position.y = position[1] + Math.sin(t * 0.7) * 0.04;
  });

  return (
    <mesh ref={ribbonRef} position={position} rotation={[-0.25, 0, 0]}>
      <torusGeometry args={[1.65, 0.085, 24, 96, Math.PI * 1.15]} />
      <meshPhysicalMaterial
        color={darkMode ? '#FFB86B' : '#FF8A2B'}
        emissive={darkMode ? '#C84A0A' : '#FF7918'}
        emissiveIntensity={darkMode ? 0.38 : 0.22}
        transmission={0.72}
        thickness={0.8}
        roughness={0.08}
        metalness={0.05}
        clearcoat={1}
        clearcoatRoughness={0.05}
        ior={1.48}
        transparent
        opacity={0.86}
      />
    </mesh>
  );
}

export default OpticalLiquidPlane;
