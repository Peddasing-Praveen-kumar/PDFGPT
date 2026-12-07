# 3D Rendering & WebGL Report — Workshop AI Ember Motion Engine

**Branch:** `feat/ember-motion-engine`  
**Runtimes:** `three@^0.175.0`, `@react-three/fiber@^9.1.2`, `@react-three/drei@^10.0.8` under React `^19.0.0`.

---

## 1. Motion Engine Spatial Upgrades ([`MotionEngine.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/motion/MotionEngine.jsx))

- **`SpatialScene` Wrapper:** Centralizes `!IS_TEST_ENV && allowHeroWebGL && detectWebGLSupport()` plus a React `SceneErrorBoundary` fallback so WebGL-disabled environments (`--disable-webgl`, `Essential` mode, OS reduced motion) fall back cleanly without runtime crashes.
- **`EmberLoginScene.jsx` Bounded Particles:** Added `24–40` warm Amber (`#FFB347`) additive `<points>` micro-glints orbiting behind the translucent Amber-Glass Octahedron (`34` instanced radial copper-amber blades preserved in 1 `InstancedMesh` draw call). Rotation speed scales gently (`speedMul = 2.6`) during submission.
- **`EmberIntelligenceOrb.jsx` Liquid GLSL Harmonics:** Upgraded `CORE_VERTEX_SHADER` with dual orthogonal harmonic ripples (`waveA` + `waveB` scaled by `uAmp + uAudio * 0.2`) paired with Fresnel glow across all 10 normalized orb states (`IDLE`, `LISTENING`, `TRANSCRIBING`, `UNDERSTANDING`, `RETRIEVING`, `GENERATING`, `SPEAKING`, `PAUSED`, `COMPLETED`, `ERROR`) and bounded (`<= 72`) instanced orbital satellites.
- **`ThreeMindMapScene.jsx` Selected-Node Edge Trails:** Added `edgeGroupRef` highlighting connected edges in `#FF6B00` (`lineWidth: 2.6`, dashed trail flow in `useFrame`) strictly when `selectedNodeId` is selected and continuous motion is permitted.

---

## 2. Live Chromium WebGL & Fallback Verification

| Surface | WebGL Verification (`verify_motion.mjs` / `verify_ember.mjs`) | No-WebGL Fallback (`--disable-webgl`) |
| :--- | :--- | :--- |
| Login Sculptural Scene (`EmberLoginScene`) | `loginWebglOk: true` (`page@b9e4c1ccb787db7cec035d4f6ad2941e.webm`) | Renders CSS 3D `KnowledgeCube` + `.login-3d-stage` (`webglFallbackOk: true`) |
| Landing 3D Hero (`ThreeHeroScene`) | `heroWebglOk: true`, `landingTypewriterOk: true` | Static framed spatial cards |
| Voice Tutor & Overview Orb (`EmberIntelligenceOrb`) | `voiceOrbWebglOk: true`, `overviewThreeOrbCanvas: true`, `voiceTutorThreeOrbCanvas: true` | CSS SVG concentric state orb |
| Interactive Mind Map (`MindMapView` + `ThreeMindMapScene`) | `mindmapEdgeDrawOk: true` (`react-flow` + toggleable 3D orbit) | 2D interactive SVG concept graph + outline |
