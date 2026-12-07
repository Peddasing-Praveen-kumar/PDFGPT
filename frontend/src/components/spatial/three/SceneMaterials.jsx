import React from 'react';

/**
 * Shared Ember 3D Material Library & Studio Lighting Rig
 * Materials:
 * - Amber Glass: Translucent #FF6B00 / #FF934D physical sheen + rim depth (zero costly render-target passes).
 * - Ceramic Porcelain: Smooth matte warm-white #FAF8F4 / #FFFFFF study cards and tablets.
 * - Brushed Graphite: Anodized charcoal metallic #242321 for structural rings & frames.
 */
export const EMBER_MATERIAL_SPECS = {
  amberGlass: {
    color: '#FF6B00',
    emissive: '#7A2800',
    emissiveIntensity: 0.24,
    roughness: 0.16,
    metalness: 0.12,
    clearcoat: 0.95,
    clearcoatRoughness: 0.12,
    transmission: 0.26,
    thickness: 0.72,
    ior: 1.46,
  },
  warmAmberCore: {
    color: '#FFB347',
    emissive: '#FF6B00',
    emissiveIntensity: 0.34,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.9,
  },
  ceramicPorcelain: {
    color: '#FAF8F4',
    roughness: 0.38,
    metalness: 0.04,
    clearcoat: 0.25,
  },
  warmPeachCeramic: {
    color: '#FFE1CC',
    roughness: 0.36,
    metalness: 0.05,
  },
  brushedGraphite: {
    color: '#3A3632',
    roughness: 0.28,
    metalness: 0.72,
    clearcoat: 0.42,
  },
  copperRim: {
    color: '#FF934D',
    roughness: 0.26,
    metalness: 0.56,
  },
};

export function EmberStudioLighting({ intensityScale = 1, warmRim = true }) {
  return (
    <>
      <ambientLight intensity={0.78 * intensityScale} color="#FFF8F0" />
      <directionalLight position={[4.5, 6.2, 5.4]} intensity={1.35 * intensityScale} color="#FFFFFF" />
      <directionalLight position={[-4.5, 1.5, 3.2]} intensity={0.72 * intensityScale} color="#FFE1CC" />
      {warmRim && (
        <pointLight position={[0.4, -1.8, 3.2]} intensity={1.15 * intensityScale} color="#FF6B00" distance={10} />
      )}
    </>
  );
}

export function AmberGlassMaterial(overrides = {}) {
  return <meshPhysicalMaterial {...EMBER_MATERIAL_SPECS.amberGlass} {...overrides} />;
}

export function CeramicPorcelainMaterial(overrides = {}) {
  return <meshPhysicalMaterial {...EMBER_MATERIAL_SPECS.ceramicPorcelain} {...overrides} />;
}

export function BrushedGraphiteMaterial(overrides = {}) {
  return <meshPhysicalMaterial {...EMBER_MATERIAL_SPECS.brushedGraphite} {...overrides} />;
}

export function SceneFallback({ className = '', label = 'Static 3D preview', children }) {
  return (
    <div className={`ember-scene-fallback ${className}`.trim()} data-spatial-fallback="true" aria-label={label}>
      {children}
    </div>
  );
}
