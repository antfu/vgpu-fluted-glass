# vgpu-fluted-glass

Interactive, draggable **fluted / reeded glass** photo refraction playground powered by [Vercel `vgpu`](https://vgpu.sh) (WebGPU + modular WGSL) and [DialKit](https://www.dialkit.dev/).

## Features

- **Real-time WebGPU fluted glass optics** (`src/shaders/fluted-glass.wgsl` + `src/shaders/glass-optics.wgsl`):
  - Cylindrical reeded, soft sinusoidal ripple, sharp prism, and magnifying convex profiles
  - Edge-weighted anisotropic vertical light streaking (keeps horizontal details crisp while stretching bokeh and diagonals into silky vertical flutes)
  - Chromatic dispersion, 3D rib specular highlights, groove darkening, and beveled glass rim lighting
- **Interactive & draggable**:
  - **Pane mode**: grab and drag the fluted glass sheet freely over any part of the photo with spring inertia; drag any edge/corner or scroll to resize; click anywhere to glide the pane there
  - **Split H / Split V modes**: drag the glass curtain up/down or left/right to compare original vs. fluted glass
  - **Full mode**: drag to slide the flutes and dynamically tilt the light across the whole photo
  - Double-click the canvas to reset position
- **Works with any photo**: drag & drop an image anywhere onto the window, paste from clipboard (`Cmd+V`), click **Upload Photo**, or pick/upload inside DialKit's image control
- **DialKit playground**: live sliders, angle dials, color tint, version thumbnails & persistence, PNG export at full photo resolution, and `dialkit/vite` **Save changes** in development

## Development

```bash
pnpm install
pnpm dev
```

## Checks

```bash
pnpm run ci
```

Runs ESLint, TypeScript typecheck, Knip, `vgpu check --require-validation`, Vite production build, and Vitest (including headless GPU rendering tests via `vgpu/node`).
