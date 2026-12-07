# Workshop AI 8.0 — 3D Architecture & Lazy WebGL Report

**Libraries Installed:** `three@0.175.0`, `@react-three/fiber@9.1.2`, `@react-three/drei@10.0.8` (React 19 compatible)

---

## 1. Bundle Isolation Architecture

Early testing confirmed that importing any helper directly from a module containing `import { Canvas } from '@react-three/fiber'` pulls Three.js into the synchronous main chunk (`~1,365 kB`).  
To guarantee fast initial Chat/Workspace loads, WebGL capability probing was separated cleanly into a zero-dependency helper [`webglCapability.js`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/webglCapability.js):

- **Main Initial Bundle (`index-xtgJLwLi.js`):** **`513.39 kB`** (`160.71 kB` gzip) — contains zero Three.js code.
- **Lazy R3F Runtime Chunk (`SpatialCanvasWrapper-R8N3zYnC.js`):** `847.75 kB` (`228.39 kB` gzip) — downloaded only asynchronously when a Three.js scene mounts (`LandingView`, `LoginView`, `Immersive` `AIOrb`, or `3D Orbit` Mind Map).

---

## 2. Implemented Three.js Scenes (`frontend/src/components/spatial/three/`)

| Module | Component Role | Quality & Resource Guards | Fallback |
|---|---|---|---|
| [`SpatialCanvasWrapper.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/SpatialCanvasWrapper.jsx) | Shared WebGL `<Canvas>` host | `WebGLErrorBoundary`, `webglcontextlost` recovery, `IntersectionObserver` pausing (`frameloop="always"` -> `"demand"` when hidden), `dpr` capped (`1.4` Balanced / `1.75` Immersive). | Renders crisp interactive SVG/CSS `fallback` prop (`[data-spatial-fallback="true"]`). |
| [`ThreeHeroScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/ThreeHeroScene.jsx) | Landing Hero 3D Knowledge Constellation | Sapphire physical prism + metallic torus ring + 3 floating document slabs with pointer parallax (`delta` capped at `0.05s`). | `FloatingDocumentStack` + CSS 3D `KnowledgeCube`. |
| [`ThreeLoginScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/ThreeLoginScene.jsx) | Login Diorama ("Your notes. Your progress. Your universe.") | Rounded ceramic sapphire core cube, golden milestone ring, stacked note cards, and Mint mastery badge. | 4-object CSS 3D stage (`FloatingScoreTile`, `FloatingDocumentStack`, `KnowledgeCube`, `FloatingVerifiedPill`). |
| [`ThreeIntelligenceOrb.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/ThreeIntelligenceOrb.jsx) | State-driven Holographic AI Orb (`Immersive` mode) | Reacts dynamically to `idle`, `listening`, `processing`, `error`, and `disabled` application states. | Lightweight ceramic-glass SVG ribbon orb (`AIOrb.jsx`). |
| [`ThreeMindMapScene.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/spatial/three/ThreeMindMapScene.jsx) | Opt-in 3D Concept Orbit Viewer (`MindMapView.jsx`) | Spherical node distribution, solid/dashed edge evidence distinction, clickable node inspector sync, `OrbitControls`. | Default 2D `@xyflow/react` graph + `<details>` accessible outline. |

Verified live in real Google Chrome with both `--enable-webgl --use-angle=swiftshader` (`webglLoginCanvas: true`, `webglHeroCanvas: true`) and `--disable-webgl` (`webglFallbackOk: true`, `0` console/page errors).
