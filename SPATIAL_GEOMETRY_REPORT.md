# Spatial Geometry & Camera Projection Report — Workshop AI Knowledge Archive

**Engine Files:**
- Layout & Spherical Math: [`useSphereLayout.js`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/archive/hooks/useSphereLayout.js) (`106` lines)
- Camera Loop, Counter-Rotation & Depth Shading: [`usePointerRotation.js`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/archive/hooks/usePointerRotation.js) (`295` lines)
- Shared Origin Stage & Cards: [`KnowledgeExplorer.jsx`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/components/archive/KnowledgeExplorer.jsx) (`376` lines) + [`archive.css`](file:///c:/Users/pedda/OneDrive/Desktop/Ani/frontend/src/styles/archive.css)

---

## 1. Fibonacci Sphere Coordinate Distribution

`computeFibonacciVectors(count)` distributes `N` cards evenly on a unit sphere using the golden angle (`GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))`), guarding `count === 1` against division by zero:

```js
y = 1 - (i / (count - 1)) * 2
rad = Math.sqrt(Math.max(0, 1 - y * y))
theta = i * GOLDEN_ANGLE
x = Math.cos(theta) * rad
z = Math.sin(theta) * rad
lat = Math.asin(y) / (Math.PI / 180)
lon = Math.atan2(x, z) / (Math.PI / 180)
```

Each card receives an exact CSS 3D surface placement transform:
```css
translate3d(x * R px, -y * R px, z * R px) rotateY(lon deg) rotateX(lat deg)
```

Live Playwright geometry measurement (`archiveMode=reference21` at `1366×768`):
- `cardCount`: `21`
- `minZ..maxZ`: `-320px .. 335px`
- `minY..maxY`: `-353px .. 353px`
- `distinctDims`: `18` unique computed `--d` depth-wash levels across the sphere.

---

## 2. Responsive Radius, Card Width & Perspective Breakpoints

`computeResponsiveMetrics(w, h)` updates CSS `--cw` and `--persp` with `20px` width/height resize hysteresis plus `orientationchange` (`220ms` settle) and `visualViewport` listeners:

| Breakpoint | Height Factor (`hr`) | Width Factor (`wr`) | Radius Floor | Card Width Factor | Perspective (`--persp`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `<= 380px` (`tiny`) | `0.38` | `0.48` | `108px` | `max(72, R * 0.44)` | `620px` |
| `<= 640px` (`small`) | `0.42` | `0.52` | `120px` | `max(72, R * 0.46)` | `760px` |
| `<= 900px` | `0.46` | `0.58` | `155px` | `max(72, R * 0.47)` | `920px` |
| `> 900px` | `0.46` | `0.58` | `155px` | `max(72, R * 0.47)` | `1150px` |

Radius formula: `R = Math.max(floor, Math.min(480, h * hr, w * wr))`.

---

## 3. Shared `0×0` Origin & Counter-Rotating Centered Headline Invariant

To prevent CSS 3D rotation drift on the centered editorial title, `#archive-headline` sits inside `#archive-world` (`top: 50%; left: 50%; width: 0; height: 0; transform-style: preserve-3d;`) as an immediate sibling of `#archive-orb`:
1. `#archive-headline` anchors its box via `margin-left: calc(var(--hw) / -2); width: var(--hw); height: 0; top: 0; left: 0;`.
2. `.archive-headline-inner` vertically centers text around `0` via `transform: translateY(-50%)`.
3. `usePointerRotation` applies exact inverse camera Euler angles each animation frame:
   - World transform: `translateZ(camZ px) rotateY(sy deg) rotateX(sx deg)`
   - Headline transform: `rotateX(-sx deg) rotateY(-sy deg) translateZ(R * 0.62 px)`

### Live Measured Centering Delta (`verify_cinematic_archive.mjs` after final edit)

| Camera / Viewport State | `worldTransform` | `headlineTransform` | `dx` (px) | `dy` (px) | Pass (`<= 1.5px`) |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **Rest (`1366×768`)** | `translateZ(0px) rotateY(0deg) rotateX(-4deg)` | `rotateX(4deg) rotateY(0deg) translateZ(219.034px)` | **`0`** | **`0`** | Pass |
| **Drag Left (`1366×768`)** | `translateZ(0px) rotateY(-26deg) rotateX(-4deg)` | `rotateX(4deg) rotateY(26deg) translateZ(219.034px)` | **`0`** | **`0`** | Pass |
| **Drag Right + Tilt** | `translateZ(0px) rotateY(7.8deg) rotateX(-11.8deg)` | `rotateX(11.8deg) rotateY(-7.8deg) translateZ(219.034px)` | **`0`** | **`0`** | Pass |
| **Inertial Momentum** | `translateZ(0px) rotateY(7.8deg) rotateX(-11.8deg)` | `rotateX(11.8deg) rotateY(-7.8deg) translateZ(219.034px)` | **`0`** | **`0`** | Pass |
| **16vh Scroll Dolly** | `translateZ(5.97713px) rotateY(27.8455deg) rotateX(-16.4259deg)` | `rotateX(16.4259deg) rotateY(-27.8455deg) translateZ(219.034px)` | **`0`** | **`0`** | Pass |
| **Mobile (`390×844`)** | `translateZ(0.0759328px) rotateY(53.9033deg) rotateX(-22.4392deg)` | `rotateX(22.4392deg) rotateY(-53.9033deg) translateZ(125.736px)` | **`0`** | **`0`** | Pass |

---

## 4. Depth Shading, Near-Plane Fade & Dolly Projection

For every card vector `a`, the camera matrix forward depth factor `zf` is computed directly in JavaScript inside the `rAF` loop:
- `zf = clamp(-syaw * a.x + cyaw * (-a.y * ss + a.z * cs), -1, 1)`
- `base = 0.14 + 0.86 * Math.pow((zf + 1) / 2, 0.85)`
- `absZ = zf * R + cam.camZ`
- `dim = shade * (1 - base)` (applied as CSS `--d` scrim opacity inside `figure::after`)
- `fade = absZ > persp * 0.66 ? Math.max(0, 1 - (absZ - persp * 0.66) / 190) : 1`
- Lightbox open (`isLit`): dims background cards (`dim = clamp(dim + 0.78, 0, 1)`) and hides source card (`i === fIdx` -> `fade = 0`) during FLIP flight.
- DOM mutations execute only when formatted `toFixed(4)` strings actually change, producing zero React re-renders during drag or momentum.
