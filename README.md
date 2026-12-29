# vgpu-fluted-glass

Interactive, draggable **fluted / reeded glass** WebGPU refraction playground and reusable source renderer built with [Vercel `vgpu`](https://vgpu.sh) (modular WGSL) and [DialKit](https://www.dialkit.dev/).

Refract any **photo**, **live `<canvas>` underneath** (2D / WebGL / Three.js), **interactive HTML DOM-in-Canvas**, the **entire live webpage** (floating above UI & DialKit), or **`<video>`** in real time on your GPU.

![vgpu-fluted-glass playground with Pale Sakura photo, draggable fluted glass pane, editorial overlay, and DialKit controls](./docs/playground-hero.png)

## Features

- **Physical WebGPU fluted glass optics** (`src/shaders/fluted-glass.wgsl` + `src/shaders/glass-optics.wgsl`)
  - Four cross-section profiles: **Reeded Cylinder**, **Soft Ripple**, **Sharp Prism**, and **Convex Lens**
  - Edge-weighted anisotropic vertical light streaking (preserves clarity at the optical center of each cylinder while stretching bokeh and diagonals into crisp fluted pleats)
  - Chromatic dispersion, 3D rib specular highlights, groove darkening, beveled rim lighting, and premultiplied-alpha drop shadow compositing over live DOM
- **Glass Design & Typography Overlay**: silkscreen customizable editorial, minimal, or placard typography directly on top of the draggable glass sheet (moves and clips with the glass pane and composites into exported PNGs)
- **Interactive & draggable**
  - **Draggable Pane**: grab and slide the fluted glass sheet with spring inertia and velocity-driven light tilt; drag edges/corners or scroll to resize (`user-select` is automatically disabled while dragging)
  - **Horizontal Split / Vertical Split**: drag the glass curtain up/down or left/right to compare original vs. refracted glass
  - **Full Frame**: drag anywhere to slide the flutes and tilt light dynamically across the whole frame
  - **Pointer pass-through**: in **DOM** and **Webpage** modes, clicks outside the glass pass natively to live buttons, inputs, sliders, DialKit controls, and `contenteditable` text underneath
- **6 Optical Presets**: switch instantly via DialKit or the bottom HUD
- **Flexible GPU Sources**: curated Unsplash photography, local photo/video drop & clipboard paste (`Cmd/Ctrl+V`), live 60fps `<canvas>` underneath, interactive DOM-in-Canvas, and full-viewport Whole Webpage overlay
- **DialKit Playground**: live sliders, angle dials, color tint, version thumbnails & persistence, full-resolution PNG export, and `dialkit/vite` **Save changes** in development

## Examples

### Whole Webpage Refraction (Glass Floating Above UI & DialKit)

In **Webpage** mode, the WebGPU glass sheet expands to a full-viewport layer above the entire page. Drag it outbound past the photo directly over the top bar, HUD, and DialKit panel to refract the live UI in real time:

![Free-floating WebGPU fluted glass pane above DialKit refracting both Liquid Pastel and live DialKit controls](./docs/source-webpage.png)

### Split Comparison & Presets (`Rose Tide` · `Silk Ripple` · `Split H`)

![Horizontal split with Silk Ripple preset on Unsplash Rose Tide ocean wave](./docs/preset-split.png)

### Interactive DOM-in-Canvas & Live `<canvas>` Underneath

| Interactive DOM-in-Canvas | Live `<canvas>` Underneath (`Diagonal Pleats`) |
| --- | --- |
| ![Interactive DOM poster refracted through fluted glass](./docs/source-dom.png) | ![Live 60fps 2D canvas refracted through diagonal fluted glass](./docs/source-canvas.png) |

## Optical Presets

| Preset | Profile | Width | Character |
| --- | --- | ---: | --- |
| **Summer Light** | Reeded Cylinder | 10 px | Crisp vertical pleats, silky light streaks, subtle sunlit sheen |
| **Hammered Pebble** | Hammered Cellular | 22 px | Voronoi polygonal hammered dimples with pressed-glass shimmer |
| **Pyramid Checker** | Pyramid Grid | 24 px | 4-facet square diamond pyramids with crisp X-ridges |
| **Liquid Glass** | Liquid Glass | 20 px | Apple-style clear cushioned lens with curved perimeter meniscus & Fresnel rim arcs |
| **Frosted Reed** | Reeded Cylinder | 12 px | Soft architectural privacy glass with hazy diffusion and cool tint |
| **Crystal Prism** | Sharp Prism | 18 px | Bold faceted prism ridges with vivid chromatic dispersion |
| **Silk Ripple** | Soft Ripple | 24 px | Smooth organic sinusoidal wave glass angled at 12° |
| **Macro Lens** | Convex Lens | 28 px | Wide magnifying convex reeds that sculpt each vertical slice |
| **Diagonal Pleats** | Reeded Cylinder | 11 px | Angled (-24°) editorial fluted glass with warm catchlights |

## Flexible Sources API

`createFlutedGlassRenderer` accepts any `GlassSource` implementing `{ kind, label, getSize, getFrame }`, uploading static or per-frame drawables directly via WebGPU `copyExternalImageToTexture`:

```ts
import {
  createCanvasSource,
  createDomSource,
  createFlutedGlassRenderer,
  createImageSourceFromUrl,
  createVideoSource,
  createWebpageSource,
} from './src'

// 1. Target a remote or local photo
renderer.setSource(await createImageSourceFromUrl(photoUrl))

// 2. Target any live 2D / WebGL / OffscreenCanvas underneath (60fps)
renderer.setSource(createCanvasSource(existingCanvas))

// 3. Target a live interactive HTML/CSS DOM subtree (DOM-in-Canvas)
const domSource = createDomSource(posterElement)
await domSource.refresh()
renderer.setSource(domSource)

// 4. Target the entire live webpage (ignores [data-fluted-ignore] glass layers)
const webpageSource = createWebpageSource(document.body)
await webpageSource.refresh()
renderer.setSource(webpageSource)

// 5. Target a live HTMLVideoElement
renderer.setSource(createVideoSource(videoElement))
```

## URL Hash Query Parameters

Every control, preset override, overlay setting, and glass pane position automatically reflects in the URL hash (`#...`) so any tuned look can be bookmarked or shared directly (legacy `?` query parameters are also accepted on load):

- `#preset=summer-light|hammered-pebble|pyramid-checker|liquid-glass|frosted-reed|crystal-prism|silk-ripple|macro-lens|diagonal-pleats`
- `#mode=pane|split-h|split-v|full` & `#source=photo|canvas|dom|webpage`
- `#photo=pale-sakura|morning-curtain|rose-plaster|elderflower-jar|meadow-bokeh|morning-steam`
- **Flutes / Optics / Lighting**: `#width=10&profile=cylinder&angle=0&refraction=0.084&curvature=0.5&vshift=0.004&blur=0.031&frost=0.0012&dispersion=0.16&specular=0.06&shininess=53&groove=0.28&lightAngle=323&brightness=0.87&tint=%23f2fcff&tintStrength=0.03`
- **Overlay**: `#overlay=editorial&title=Summer%0ALight&subtitle=...&meta=...&footer=...&overlayColor=%23ffffff&overlayOpacity=0.94&clip=1`
- **Glass Pane & Position**: `#paneX=0.68&paneY=0.5&paneW=420&paneH=440&split=0.46&phase=0&thickness=1.35&radius=0.025&bevel=0.022&shadow=0.48&physics=1`
- `#docs=1` (opens the in-app docs & API modal)

## Local Development

Requires Node.js 22+ (tested on Node 24) and a WebGPU-capable browser (Chrome, Edge, or Safari).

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
6. `vitest --run` (unit tests + headless WebGPU shader test via `vgpu/node`)

## Credits

- **WebGPU runtime & modular WGSL**: [Vercel `vgpu`](https://vgpu.sh) ([vercel-labs/vgpu](https://github.com/vercel-labs/vgpu))
- **Live playground controls**: [DialKit](https://www.dialkit.dev/) ([joshpuckett/dialkit](https://github.com/joshpuckett/dialkit))
- **Sample photography** (free under the [Unsplash License](https://unsplash.com/license)):
  - [Pale Sakura](https://unsplash.com/photos/selective-focus-photography-of-blooming-pink-flower-iru3lemAGKU) · Zane Lee
  - [Morning Curtain](https://unsplash.com/photos/beige-curtain-yFUB1riRdA8) · Kelly Sikkema
  - [Rose Plaster](https://unsplash.com/photos/grey-brick-roof-beside-beige-wall-n6i81XdZAO4) · Annie Spratt
  - [Elderflower Jar](https://unsplash.com/photos/a-person-sprinkling-flowers-into-a-jar-of-water-M2ooPEqSE-k) · Svitlana
  - [Meadow Bokeh](https://unsplash.com/photos/a-close-up-of-a-plant-with-a-blurry-background-FeJvPoDiQsw) · Liana S
  - [Morning Steam](https://unsplash.com/photos/black-ceramic-teacup-on-table-_S6eV1Uz5A8) · Ioann-Mark Kuznietsov

## License

[MIT](./LICENSE) License © 2026 [Anthony Fu](https://github.com/antfu)
