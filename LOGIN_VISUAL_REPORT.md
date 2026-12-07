# Login Experience Visual Report — Workshop AI Ember Edition

## 1. Visual Architecture (`LoginView.jsx` & `EmberLoginScene.jsx`)

Inspired directly by the uploaded sculptural amber-vortex login reference (`media_1796641189502_101a76d6.jpg`):
- **Outer Architectural Canvas (`.login-canvas-bg`):** Dark radial charcoal backdrop layered with warm angled copper-amber light blades around the elevated split login card.
- **Left Spatial Panel (`.login-visual-panel`):**
  - Obsidian base `#111110` with focused warm `#FF6B00` spotlight behind **`EmberLoginScene`**.
  - **WebGL Sculpture:** 34-blade brushed-copper spiral vortex (`InstancedMesh`), suspended **Amber-Glass Octahedron Core**, **Brushed Graphite Equatorial Ring**, and orbiting **Porcelain Ceramic Notebooks**. Accelerates smoothly during live request submission (`submitting` prop).
  - **Editorial Framing:** Compact precision `WorkshopLogo`, translucent bordered card bottom-left featuring Space Grotesk heading **`Knowledge starts here.`**, supporting copy **`Your notes. Your scores. Only yours. / Your notes. Your progress. Your learning space.`**, and highlight pills (`PDF & TXT`, `Cited Q&A`, `SM-2 Review`, `Argon2id Private`).
- **Right Form Panel (`.login-auth-panel`):**
  - Pure white porcelain `#FFFFFF` panel, `Sign in` / `Create account` tabs, crisp Email & Password inputs (`border-color: #FF6B00` focus illumination), password visibility toggle, **`GraphiteButton`** (`#111110` CTA with Ember hover sheen and non-shifting request spinner), local demo quick-switch buttons (`Aarav`, `Meera`), and local workspace option.

---

## 2. Security & Behavioral Verification Results

- **WebGL Rendering & Graceful Fallback:** `loginWebglOk: true` (`verify_ember.mjs`), `webglLoginCanvas: true` (`verify_v80_spatial.mjs`), and crisp CSS 3D fallback under `--disable-webgl` (`webglFallbackOk: true`, screenshots `01_ember_login_1366.png` & `12_ember_webgl_fallback_1366.png`).
- **Invalid Credentials Protection (`verify_ember.mjs` & `WorkshopAI_v70_Spatial.test.jsx`):** Submitting wrong password (`WrongPass999`) kept entered inputs intact, displayed server rejection banner (`wrongPasswordRejected: true`), and never triggered false transition animations.
- **Genuine Sign-In:** Authenticated `aarav@student.edu` cleanly and navigated to personalized `Hello, Aarav` workspace.
