# vgpu-fluted-glass

[![CI][ci-src]][ci-href]
[![Release][release-src]][release-href]
[![License][license-src]][license-href]

Interactive **fluted, hammered, pyramid, and Apple-style liquid glass** WebGPU refraction playground and reusable source renderer built with [Vercel `vgpu`](https://vgpu.sh) and [DialKit](https://www.dialkit.dev/).

![vgpu-fluted-glass default playground hero](docs/playground-hero.png)

## Showcase

| *Apple-Style Liquid Glass (Whole Webpage Over DialKit)* | *Hammered Cellular Voronoi Glass* |
| :---: | :---: |
| ![Apple-style Liquid Glass floating above DialKit](docs/source-webpage.png) | ![Hammered Pebble cellular Voronoi glass](docs/preset-hammered.png) |

| *Pyramid Checker Diamond Grid* | *Diagonal Pleats (Horizontal Split Curtain)* |
| :---: | :---: |
| ![Pyramid Checker 4-facet diamond glass](docs/preset-pyramid.png) | ![Diagonal Pleats horizontal split curtain](docs/preset-split.png) |

| *Interactive DOM-in-Canvas* | *Live 60fps Canvas Source* |
| :---: | :---: |
| ![Interactive DOM-in-Canvas Source](docs/source-dom.png) | ![Live Kinetic 2D Canvas Source](docs/source-canvas.png) |

## Features

- **7 Physical WebGPU Optical Profiles (`src/shaders/glass-optics.wgsl`, `src/shaders/fluted-glass.wgsl`)**
  - **Reeded Cylinder**, **Soft Ripple**, **Sharp Prism**, **Convex Lens** (1D fluted profiles with physical CSS-pixel flute width, 5-tap bilinear Gaussian streaking, and asymmetric RGB dispersion)
  - **Hammered Cellular (`hammered`)**: 2-pass exact-bisector Voronoi polygonal cells with concave dimple slopes, per-cell random facet tilt, and pressed-glass micro-grain
  - **Pyramid Grid (`pyramid`)**: 4-facet square diamond pyramids with anti-aliased diagonal X-ridges and 4-way optical splitting
  - **Apple-Style Liquid Glass (`liquid`)**: C¹ convex squircle height field $h(x) = (1 - (1 - x)^4)^{1/4}$ with exact self-bounding Snell's Law refraction (IOR `1.5`), jewel-sharp lens rim with optional frosted interior, environment-mirrored Schlick Fresnel, and directional dual specular rim arcs
- **Shared Physical Glass Craft**
  - Scale-invariant physical CSS-pixel optics (identical flute pitch, refraction, bevel, and shadow across any canvas or window size)
  - Separable $C^\infty$ continuous superellipse corner bevels (zero 45° miter crease at any corner radius)
  - Adjustable physical **Thickness** (`0.2-3.0`, default `1.35`) and **CSS-pixel Width / Height** (`80-1600 px`)
  - Airy multi-layer exponential floating glass shadow and whisper-fine ~1 px directional optical rim
- **Interactive Whole-Webpage & Flexible GPU Sources**
  - **Whole Webpage** (default): floats the glass sheet above the entire page (including DialKit) in **Pane** mode, and layers DialKit, topbar, and HUD cleanly over the glass in **Split H / Split V / Full** modes
  - **Direct hardware canvas blitting**: zero synchronous JPEG encoding, cached stylesheets, drag-safe debouncing, and idle GPU skip for locked 60 FPS dragging
  - **Photo / Video**, **Live `<canvas>`**, and **Interactive DOM-in-Canvas** (clicks outside the glass pass through to real HTML underneath)
- **Glass-Size-Adaptive Typography Overlay (`src/overlay.ts`)**
  - Enabled by default (`Editorial Poster`), powered by CSS size container queries (`cqmin`) so typography scales smoothly down to compact glass cards and composites cleanly into full-resolution PNG exports
- **Full Bidirectional URL `#hash` State (`src/hash-state.ts`)**
  - Every preset, optical parameter, overlay field, thickness, pixel size, and glass position syncs live to `window.location.hash` for instant bookmarking and sharing

## Optical Presets

| Preset | Profile | Width | Character |
| --- | --- | ---: | --- |
| **Summer Light** | Reeded Cylinder | 10 px | Crisp vertical pleats, silky light streaks, subtle sunlit sheen |
| **Hammered Pebble** | Hammered Cellular | 22 px | Voronoi polygonal hammered dimples with pressed-glass shimmer |
| **Pyramid Checker** | Pyramid Grid | 24 px | 4-facet square diamond pyramids with crisp X-ridges |
| **Liquid Glass** | Liquid Glass | 20 px | Apple-style clear cushioned lens with C¹ squircle Snell refraction & dual rim arcs |
| **Frosted Reed** | Reeded Cylinder | 12 px | Soft architectural privacy glass with hazy diffusion and cool tint |
| **Crystal Prism** | Sharp Prism | 18 px | Bold faceted prism ridges with vivid chromatic dispersion |
| **Silk Ripple** | Soft Ripple | 24 px | Smooth organic sinusoidal wave glass angled at 12° |
| **Macro Lens** | Convex Lens | 28 px | Wide magnifying convex reeds that sculpt each vertical slice |
| **Diagonal Pleats** | Reeded Cylinder | 11 px | Angled (-24°) editorial fluted glass with warm catchlights |

## Flexible Sources API

```ts
import {
  createCanvasSource,
  createDomSource,
  createFlutedGlassRenderer,
  createImageSourceFromUrl,
  createVideoSource,
  createWebpageSource,
} from './src'

const renderer = await createFlutedGlassRenderer(canvas, getControls, interaction)

// 1. Static photo URL or uploaded File
renderer.setSource(await createImageSourceFromUrl(photoUrl))

// 2. Live 2D / WebGL / Three.js <canvas> underneath (60fps)
renderer.setSource(createCanvasSource(existingCanvas))

// 3. Interactive HTML DOM subtree (DOM-in-Canvas)
renderer.setSource(createDomSource(domElement))

// 4. Whole live webpage (ignores [data-fluted-ignore] glass layers)
renderer.setSource(createWebpageSource(document.body))

// 5. Playing <video> element
renderer.setSource(createVideoSource(videoEl))
```

## URL Hash Query Parameters

Every control, preset override, overlay setting, and glass pane position automatically reflects in the URL hash (`#...`) so any tuned look can be bookmarked or shared directly (legacy `?` query parameters are also accepted on load):

- `#preset=summer-light|hammered-pebble|pyramid-checker|liquid-glass|frosted-reed|crystal-prism|silk-ripple|macro-lens|diagonal-pleats`
- `#mode=pane|split-h|split-v|full` & `#source=webpage|photo|canvas|dom`
- `#photo=pale-sakura|morning-curtain|rose-plaster|elderflower-jar|meadow-bokeh|morning-steam`
- **Flutes / Optics / Lighting**: `#width=10&profile=cylinder&angle=0&refraction=0.084&curvature=0.5&vshift=0.004&blur=0.031&frost=0.0012&dispersion=0.16&specular=0.06&shininess=53&groove=0.28&lightAngle=323&brightness=0.87&tint=%23f2fcff&tintStrength=0.03`
- **Overlay**: `#overlay=editorial&title=Summer+Light&subtitle=...&meta=...&footer=...&overlayColor=%23ffffff&overlayOpacity=0.94&clip=1`
- **Glass Pane & Position**: `#paneX=0.66&paneY=0.48&paneW=420&paneH=440&split=0.46&phase=0&thickness=1.35&radius=0.025&bevel=0.022&shadow=0.48&physics=1`
- `#docs=1` (opens the in-app docs & API modal)

## Development

Requires **Node.js 24+**, **pnpm**, and a WebGPU-enabled browser (Chrome, Edge, or Safari).

```bash
pnpm install
pnpm dev
```

### Verification & CI

```bash
pnpm run ci
```

Runs:
1. `eslint --cache` (`@antfu/eslint-config` with `antislop: true`)
2. `tsc --noEmit`
3. `knip`
4. `vgpu check src/shaders/fluted-glass.wgsl --require-validation`
5. `vite build`
6. `vitest --run` (unit tests + headless WebGPU shader tests via `vgpu/node`)

## Credits

- **WebGPU runtime & modular WGSL**: [Vercel `vgpu`](https://vgpu.sh) ([vercel-labs/vgpu](https://github.com/vercel-labs/vgpu))
- **Live playground controls**: [DialKit](https://www.dialkit.dev/) ([joshpuckett/dialkit](https://github.com/joshpuckett/dialkit))
- **Liquid Glass optical references**: [kube.io](https://kube.io/blog/liquid-glass-css-svg/), [liquidglass.shayxo.dev](https://liquidglass.shayxo.dev/research/optical-model/), [Justin Perea](https://justinperea.com/lab/liquid-glass), [anuero/LiquidGlass](https://github.com/anuero/LiquidGlass), [cadmium228/RefractGL](https://github.com/cadmium228/RefractGL)
- **Sample photography** (free under the [Unsplash License](https://unsplash.com/license)):
  - [Pale Sakura](https://unsplash.com/photos/selective-focus-photography-of-blooming-pink-flower-iru3lemAGKU) · Zane Lee
  - [Morning Curtain](https://unsplash.com/photos/beige-curtain-yFUB1riRdA8) · Kelly Sikkema
  - [Rose Plaster](https://unsplash.com/photos/grey-brick-roof-beside-beige-wall-n6i81XdZAO4) · Annie Spratt
  - [Elderflower Jar](https://unsplash.com/photos/a-person-sprinkling-flowers-into-a-jar-of-water-M2ooPEqSE-k) · Svitlana
  - [Meadow Bokeh](https://unsplash.com/photos/a-close-up-of-a-plant-with-a-blurry-background-FeJvPoDiQsw) · Liana S
  - [Morning Steam](https://unsplash.com/photos/black-ceramic-teacup-on-table-_S6eV1Uz5A8) · Ioann-Mark Kuznietsov

## Sponsors

<p align="center">
  <a href="https://cdn.jsdelivr.net/gh/antfu/static/sponsors.svg">
    <img src="https://cdn.jsdelivr.net/gh/antfu/static/sponsors.svg" alt="Sponsors"/>
  </a>
</p>

## License

[MIT](./LICENSE) License © 2026 [Anthony Fu](https://github.com/antfu)

<!-- Badges -->

[ci-src]: https://img.shields.io/github/actions/workflow/status/antfu/vgpu-fluted-glass/ci.yml?style=flat&colorA=080f12&colorB=1fa669&label=CI
[ci-href]: https://github.com/antfu/vgpu-fluted-glass/actions/workflows/ci.yml
[release-src]: https://img.shields.io/github/v/release/antfu/vgpu-fluted-glass?style=flat&colorA=080f12&colorB=1fa669
[release-href]: https://github.com/antfu/vgpu-fluted-glass/releases
[license-src]: https://img.shields.io/github/license/antfu/vgpu-fluted-glass.svg?style=flat&colorA=080f12&colorB=1fa669
[license-href]: https://github.com/antfu/vgpu-fluted-glass/blob/main/LICENSE
