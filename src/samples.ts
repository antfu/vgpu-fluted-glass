// @env browser
import type { SamplePhoto } from './types'

function createCanvas(width: number, height: number): { canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx)
    throw new Error('Could not acquire 2D canvas context for sample image generation')
  return { canvas, ctx }
}

function drawBokehOrbs(
  ctx: CanvasRenderingContext2D,
  orbs: ReadonlyArray<readonly [number, number, number, string, number]>,
  width: number,
  height: number,
): void {
  for (const [nx, ny, nr, color, alpha] of orbs) {
    const x = nx * width
    const y = ny * height
    const r = nr * Math.min(width, height)
    const grad = ctx.createRadialGradient(x, y, r * 0.08, x, y, r)
    grad.addColorStop(0, color)
    grad.addColorStop(0.65, color)
    grad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

function drawFilmGrain(ctx: CanvasRenderingContext2D, width: number, height: number, intensity: number): void {
  const tile = createCanvas(160, 160)
  const img = tile.ctx.createImageData(160, 160)
  let seed = 1337
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    const v = (seed >>> 24) & 0xFF
    img.data[i] = v
    img.data[i + 1] = v
    img.data[i + 2] = v
    img.data[i + 3] = Math.round(intensity * 255)
  }
  tile.ctx.putImageData(img, 0, 0)
  const pattern = ctx.createPattern(tile.canvas, 'repeat')
  if (pattern) {
    ctx.save()
    ctx.globalCompositeOperation = 'overlay'
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }
}

function renderSummerLight(): string {
  const w = 1080
  const h = 1350
  const { canvas, ctx } = createCanvas(w, h)

  // Lush sunlit foliage backdrop
  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#1e4b3a')
  bg.addColorStop(0.38, '#3d7448')
  bg.addColorStop(0.72, '#89a85e')
  bg.addColorStop(1, '#dce5b2')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Soft sunlit bokeh circles across the background
  drawBokehOrbs(ctx, [
    [0.14, 0.16, 0.22, '#e6f5c9', 0.55],
    [0.24, 0.36, 0.18, '#c5e39a', 0.48],
    [0.08, 0.54, 0.24, '#f3f7cf', 0.5],
    [0.86, 0.22, 0.25, '#ffe7a8', 0.52],
    [0.82, 0.68, 0.2, '#b6dba0', 0.45],
    [0.32, 0.78, 0.22, '#fff0c4', 0.42],
    [0.18, 0.9, 0.18, '#5b9459', 0.6],
    [0.52, 0.14, 0.28, '#fff7d6', 0.45],
  ], w, h)

  // Warm diagonal sunlight beams
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const beam = ctx.createLinearGradient(w * 0.15, 0, w * 0.85, h * 0.9)
  beam.addColorStop(0, 'rgba(255, 244, 200, 0.38)')
  beam.addColorStop(0.45, 'rgba(255, 210, 150, 0.2)')
  beam.addColorStop(1, 'rgba(255, 240, 210, 0.0)')
  ctx.fillStyle = beam
  ctx.beginPath()
  ctx.moveTo(w * 0.12, 0)
  ctx.lineTo(w * 0.72, 0)
  ctx.lineTo(w, h * 0.82)
  ctx.lineTo(w * 0.35, h)
  ctx.closePath()
  ctx.fill()
  ctx.restore()

  // Editorial sunlit botanical & straw-gold sculptural still life with crisp diagonals
  // Dark botanical leaves / deep contrast silhouette behind warm blooms
  ctx.save()
  ctx.fillStyle = '#141918'
  ctx.beginPath()
  ctx.ellipse(w * 0.58, h * 0.52, w * 0.32, h * 0.24, -0.18, 0, Math.PI * 2)
  ctx.fill()

  // Warm terracotta / blush sunlit glow in center (evokes summer portrait warmth)
  const coreGlow = ctx.createRadialGradient(w * 0.6, h * 0.48, w * 0.04, w * 0.6, h * 0.5, w * 0.34)
  coreGlow.addColorStop(0, '#fff2df')
  coreGlow.addColorStop(0.32, '#f5a58d')
  coreGlow.addColorStop(0.62, '#df6d61')
  coreGlow.addColorStop(0.86, '#482423')
  coreGlow.addColorStop(1, 'rgba(20, 25, 24, 0)')
  ctx.fillStyle = coreGlow
  ctx.beginPath()
  ctx.arc(w * 0.6, h * 0.5, w * 0.34, 0, Math.PI * 2)
  ctx.fill()

  // Crisp sweeping woven-straw sunlit brim / ribbon curve (creates dramatic fluted zigzags!)
  ctx.beginPath()
  ctx.moveTo(w * 0.06, h * 0.34)
  ctx.bezierCurveTo(w * 0.34, h * 0.42, w * 0.52, h * 0.14, w * 0.98, h * 0.32)
  ctx.lineTo(w * 0.98, h * 0.14)
  ctx.bezierCurveTo(w * 0.58, h * 0.02, w * 0.34, h * 0.22, w * 0.12, h * 0.22)
  ctx.closePath()
  const strawGrad = ctx.createLinearGradient(w * 0.08, h * 0.15, w * 0.95, h * 0.35)
  strawGrad.addColorStop(0, '#f7deb0')
  strawGrad.addColorStop(0.42, '#ffecc7')
  strawGrad.addColorStop(0.7, '#e6b873')
  strawGrad.addColorStop(1, '#fff2d2')
  ctx.fillStyle = strawGrad
  ctx.fill()

  // Woven texture strokes clipped cleanly inside the golden arc
  ctx.save()
  ctx.clip()
  ctx.strokeStyle = 'rgba(130, 82, 34, 0.28)'
  ctx.lineWidth = 4
  for (let i = 0; i < 18; i++) {
    const t = i / 17
    ctx.beginPath()
    ctx.moveTo(w * 0.05, h * (0.24 + t * 0.1))
    ctx.bezierCurveTo(
      w * 0.36,
      h * (0.25 + t * 0.16),
      w * 0.56,
      h * (0.04 + t * 0.1),
      w * 0.99,
      h * (0.16 + t * 0.16),
    )
    ctx.stroke()
  }
  ctx.restore()

  // Crisp diagonal white summer shoulder / linen fold at bottom
  const linenGrad = ctx.createLinearGradient(w * 0.18, h * 0.76, w * 0.88, h)
  linenGrad.addColorStop(0, '#fff7ed')
  linenGrad.addColorStop(0.45, '#f2c4a6')
  linenGrad.addColorStop(1, '#fff4e6')
  ctx.fillStyle = linenGrad
  ctx.beginPath()
  ctx.moveTo(w * 0.12, h)
  ctx.quadraticCurveTo(w * 0.44, h * 0.72, w * 0.94, h * 0.88)
  ctx.lineTo(w * 0.98, h)
  ctx.closePath()
  ctx.fill()

  // Sun-dappled bright highlights across the warm center
  drawBokehOrbs(ctx, [
    [0.54, 0.44, 0.045, '#fff9ea', 0.85],
    [0.64, 0.47, 0.035, '#fff3d6', 0.8],
    [0.58, 0.53, 0.025, '#ffe5cf', 0.75],
    [0.48, 0.58, 0.03, '#fff6e0', 0.65],
    [0.7, 0.39, 0.04, '#fff8e2', 0.72],
  ], w, h)
  ctx.restore()

  drawFilmGrain(ctx, w, h, 0.05)
  return canvas.toDataURL('image/jpeg', 0.92)
}

function renderArchitecture(): string {
  const w = 1080
  const h = 1350
  const { canvas, ctx } = createCanvas(w, h)

  // Deep azure Mediterranean sky
  const sky = ctx.createLinearGradient(0, 0, w, h * 0.65)
  sky.addColorStop(0, '#103468')
  sky.addColorStop(0.55, '#2b6cb0')
  sky.addColorStop(1, '#84c5e8')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, w, h)

  // Sunlit cream plaster wall
  const wall = ctx.createLinearGradient(0, h * 0.18, w, h)
  wall.addColorStop(0, '#fff4e3')
  wall.addColorStop(0.5, '#f2d3b3')
  wall.addColorStop(1, '#d88c6a')
  ctx.fillStyle = wall
  ctx.beginPath()
  ctx.moveTo(0, h * 0.36)
  ctx.lineTo(w * 0.78, h * 0.12)
  ctx.lineTo(w, h * 0.24)
  ctx.lineTo(w, h)
  ctx.lineTo(0, h)
  ctx.closePath()
  ctx.fill()

  // Deep cobalt architectural shadow plane
  ctx.fillStyle = '#1d2d4a'
  ctx.beginPath()
  ctx.moveTo(w * 0.56, h * 0.19)
  ctx.lineTo(w, h * 0.38)
  ctx.lineTo(w, h)
  ctx.lineTo(w * 0.42, h)
  ctx.closePath()
  ctx.fill()

  // Terracotta geometric arch cutout
  ctx.fillStyle = '#c8553d'
  ctx.beginPath()
  ctx.arc(w * 0.36, h * 0.52, w * 0.22, Math.PI, 0)
  ctx.lineTo(w * 0.58, h * 0.92)
  ctx.lineTo(w * 0.14, h * 0.92)
  ctx.closePath()
  ctx.fill()

  // Inner sunlit shadow arch
  ctx.fillStyle = '#25171a'
  ctx.beginPath()
  ctx.arc(w * 0.39, h * 0.54, w * 0.15, Math.PI, 0)
  ctx.lineTo(w * 0.54, h * 0.92)
  ctx.lineTo(w * 0.24, h * 0.92)
  ctx.closePath()
  ctx.fill()

  // Dramatic diagonal sunbeams and steps
  for (let i = 0; i < 6; i++) {
    const y = h * (0.58 + i * 0.068)
    ctx.fillStyle = i % 2 === 0
      ? '#fff6e8'
      : '#e59a74'
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(w, y - h * 0.16)
    ctx.lineTo(w, y - h * 0.125)
    ctx.lineTo(0, y + h * 0.035)
    ctx.closePath()
    ctx.fill()
  }

  // Luminous sun disc
  drawBokehOrbs(ctx, [
    [0.24, 0.16, 0.14, '#fff8db', 0.92],
    [0.24, 0.16, 0.26, '#ffd285', 0.35],
  ], w, h)

  drawFilmGrain(ctx, w, h, 0.045)
  return canvas.toDataURL('image/jpeg', 0.92)
}

function renderPrismDusk(): string {
  const w = 1080
  const h = 1350
  const { canvas, ctx } = createCanvas(w, h)

  const bg = ctx.createLinearGradient(0, 0, w, h)
  bg.addColorStop(0, '#0b0d1f')
  bg.addColorStop(0.45, '#1d1842')
  bg.addColorStop(0.8, '#4a1d54')
  bg.addColorStop(1, '#120e21')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Glowing diagonal light ribbons
  const ribbons: ReadonlyArray<readonly [number, number, string, string]> = [
    [0.14, 0.2, '#38bdf8', '#818cf8'],
    [0.36, 0.16, '#fb7185', '#f59e0b'],
    [0.62, 0.18, '#34d399', '#22d3ee'],
  ]
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (const [yOff, thickness, c1, c2] of ribbons) {
    const g = ctx.createLinearGradient(0, h * yOff, w, h * (yOff + 0.35))
    g.addColorStop(0, c1)
    g.addColorStop(1, c2)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(0, h * (yOff + 0.24))
    ctx.bezierCurveTo(w * 0.35, h * (yOff - 0.06), w * 0.65, h * (yOff + 0.42), w, h * (yOff + 0.08))
    ctx.lineTo(w, h * (yOff + 0.08 + thickness))
    ctx.bezierCurveTo(w * 0.65, h * (yOff + 0.42 + thickness), w * 0.35, h * (yOff - 0.06 + thickness), 0, h * (yOff + 0.24 + thickness))
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  drawBokehOrbs(ctx, [
    [0.22, 0.28, 0.18, '#fde047', 0.7],
    [0.74, 0.42, 0.22, '#f472b6', 0.68],
    [0.48, 0.68, 0.25, '#38bdf8', 0.65],
    [0.82, 0.78, 0.15, '#fb923c', 0.72],
    [0.18, 0.74, 0.16, '#a78bfa', 0.6],
  ], w, h)

  drawFilmGrain(ctx, w, h, 0.05)
  return canvas.toDataURL('image/jpeg', 0.92)
}

export function createSamplePhotos(): SamplePhoto[] {
  return [
    {
      id: 'summer-light',
      label: 'Summer Light',
      url: renderSummerLight(),
    },
    {
      id: 'architecture',
      label: 'Sunlit Arches',
      url: renderArchitecture(),
    },
    {
      id: 'prism-dusk',
      label: 'Prism Dusk',
      url: renderPrismDusk(),
    },
  ]
}
