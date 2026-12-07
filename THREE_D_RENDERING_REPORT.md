# 3D Rendering & WebGL Report — Workshop AI Ember Edition

## 1. Material Library & Studio Lighting (`SceneMaterials.jsx`)

All WebGL scenes share `frontend/src/components/spatial/three/SceneMaterials.jsx` (`three` `^0.175.0`, `@react-three/fiber` `^9.1.2`, `@react-three/drei` `^10.0.8` running cleanly under React `19.0.0`):

1. **Amber Glass (`AmberGlassMaterial`):** `#FF6B00` translucent `MeshPhysicalMaterial` (`roughness: 0.16`, `clearcoat: 0.95`, `transmission: 0.26`, `ior: 1.46`, subtle `#7A2800` emissive rim) avoiding costly real-time multi-pass render targets.
2. **Ceramic Porcelain (`CeramicPorcelainMaterial`):** Matte warm-ivory `#FAF8F4` (`roughness: 0.38`, `metalness: 0.04`) for floating study sheets and flashcard decks.
3. **Brushed Graphite (`BrushedGraphiteMaterial`):** Dark metallic `#3A3632` (`roughness: 0.28`, `metalness: 0.72`, `clearcoat: 0.42`) for equatorial rings and spines.
4. **Lighting (`EmberStudioLighting`):** Key light (`#FFFFFF`), warm peach fill (`#FFE1CC`), `#FF6B00` orange rim point light, and ambient fill (`#FFF8F0`).

---

## 2. Genuine Three.js / WebGL Scenes & Fallbacks

| Scene Module | Usage & Geometry | Live Chromium Proof (`verify_ember.mjs`, `verify_v80_spatial.mjs`, `verify_omega_v6.mjs`) |
| :--- | :--- | :--- |
| **`EmberLoginScene.jsx`** (via `ThreeLoginScene`) | 34-blade spiral vortex (`InstancedMesh` single draw call), central Amber-Glass Octahedron, Brushed Graphite equatorial ring, porcelain study notebooks, pointer parallax & submit spin acceleration | `loginWebglOk: true`, `webglLoginCanvas: true`; `--disable-webgl` fallback renders `.login-3d-stage` CSS 3D cube (`webglFallbackOk: true`). |
| **`KnowledgeSculpture.jsx`** (via `ThreeHeroScene`) | Translucent outer Amber-Glass ellipsoid shell, inner faceted `#FFB347` crystal core, dual orbital rings, orbiting porcelain & graphite study cards | `heroWebglOk: true`, `webglHeroCanvas: true`. |
| **`EmberIntelligenceOrb.jsx`** (via `ThreeIntelligenceOrb`) | 10-state custom GLSL wave + Fresnel fragment shader sphere (`48×48`), additive `BackSide` atmospheric halo, 3 counter-rotating torus ribbons, instanced satellite orbiters | `overviewThreeOrbCanvas: true`, `voiceOrbWebglOk: true`, `voiceTutorThreeOrbCanvas: true`. |
| **`ThreeMindMapScene.jsx`** | Interactive orbitable 3D concept graph (`#FF6B00` root/selected spheres, `#242321` concept spheres, `#FFB347`/`#C2410C` edges) | Toggleable 2D/3D explorer in `MindMapView.jsx`. |
| **`FloatingDocumentScene.jsx`, `LearningDeckScene.jsx`, `SceneFallback.jsx`** | Standalone lazy WebGL document volume & layered card deck components + accessible SVG/HTML fallback container | Code-split cleanly so multiple canvases never strain laptop GPUs simultaneously. |
