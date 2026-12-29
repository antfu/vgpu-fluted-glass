// @env browser
import type { GlassSource } from './types'

export { createDomSource, createWebpageSource } from './dom-raster'
export type { DomGlassSource, DomSourceOptions } from './dom-raster'

/**
 * Static image source decoded from a URL (CORS-enabled) into an ImageBitmap.
 */
export async function createImageSourceFromUrl(url: string, label = 'image-url'): Promise<GlassSource> {
  const response = await fetch(url, { mode: 'cors' })
  if (!response.ok)
    throw new Error(`Failed to fetch image (${response.status})`)
  const blob = await response.blob()
  return createImageSourceFromBlob(blob, label)
}

/**
 * Static image source decoded from a Blob or File into an ImageBitmap.
 */
export async function createImageSourceFromBlob(blob: Blob, label = 'image-blob'): Promise<GlassSource> {
  const bitmap = await createImageBitmap(blob)
  let dirty = true
  let disposed = false

  return {
    kind: 'static',
    label,
    getSize: () => [bitmap.width, bitmap.height],
    getFrame: () => {
      if (disposed || !dirty)
        return null
      dirty = false
      return bitmap
    },
    dispose: () => {
      if (!disposed) {
        disposed = true
        bitmap.close()
      }
    },
  }
}

/**
 * Live `<canvas>` source that targets any existing 2D, WebGL, or OffscreenCanvas underneath.
 * Optionally accepts an `onTick` hook if the caller wants to animate the canvas each frame.
 */
export function createCanvasSource(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  options?: {
    label?: string
    onTick?: (timeSeconds: number) => void
    onDispose?: () => void
  },
): GlassSource {
  return {
    kind: 'live',
    label: options?.label ?? 'canvas',
    getSize: () => [
      Math.max(1, canvas.width),
      Math.max(1, canvas.height),
    ],
    getFrame: (timeSeconds) => {
      options?.onTick?.(timeSeconds)
      return canvas.width > 0 && canvas.height > 0
        ? canvas
        : null
    },
    dispose: options?.onDispose,
  }
}

/**
 * Live `<video>` source that streams decoded video frames directly into WebGPU.
 */
export function createVideoSource(video: HTMLVideoElement, onDispose?: () => void): GlassSource {
  return {
    kind: 'live',
    label: 'video',
    getSize: () => [
      Math.max(1, video.videoWidth || 1280),
      Math.max(1, video.videoHeight || 720),
    ],
    getFrame: () => {
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth === 0)
        return null
      return video
    },
    dispose: () => {
      video.pause()
      onDispose?.()
    },
  }
}

export async function createVideoSourceFromFile(file: File): Promise<GlassSource> {
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.src = objectUrl
  video.loop = true
  video.muted = true
  video.playsInline = true
  video.crossOrigin = 'anonymous'

  await new Promise<void>((resolve, reject) => {
    function cleanup(): void {
      video.removeEventListener('loadeddata', onLoaded)
      video.removeEventListener('error', onError)
    }
    function onLoaded(): void {
      cleanup()
      resolve()
    }
    function onError(): void {
      cleanup()
      reject(new Error('Could not decode video file'))
    }
    video.addEventListener('loadeddata', onLoaded)
    video.addEventListener('error', onError)
    video.load()
  })

  await video.play().catch(() => {})

  return createVideoSource(video, () => {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(objectUrl)
  })
}

/**
 * Built-in live `<canvas>` demo underneath the WebGPU surface:
 * animates sunlit ribbons, drifting bokeh orbs, and rotating geometric diagonals at 60fps.
 */
export function createKineticCanvasDemo(canvas: HTMLCanvasElement): GlassSource {
  const width = 1080
  const height = 1350
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  function renderFrame(t: number): void {
    if (!ctx)
      return

    const bg = ctx.createLinearGradient(0, 0, width, height)
    bg.addColorStop(0, '#0f172a')
    bg.addColorStop(0.5, '#1e293b')
    bg.addColorStop(1, '#312e81')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, width, height)

    const orbs: ReadonlyArray<readonly [number, number, number, string]> = [
      [
        0.24 + Math.sin(t * 0.55) * 0.14,
        0.25 + Math.cos(t * 0.4) * 0.08,
        280,
        'rgba(251, 146, 60, 0.85)',
      ],
      [
        0.72 + Math.cos(t * 0.45) * 0.16,
        0.42 + Math.sin(t * 0.6) * 0.1,
        320,
        'rgba(56, 189, 248, 0.8)',
      ],
      [
        0.48 + Math.sin(t * 0.35 + 1.4) * 0.18,
        0.72 + Math.cos(t * 0.5) * 0.09,
        340,
        'rgba(244, 114, 182, 0.78)',
      ],
      [
        0.2 + Math.cos(t * 0.7) * 0.1,
        0.82 + Math.sin(t * 0.45) * 0.07,
        240,
        'rgba(52, 211, 153, 0.72)',
      ],
    ]

    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    for (const [nx, ny, radius, color] of orbs) {
      const cx = nx * width
      const cy = ny * height
      const g = ctx.createRadialGradient(cx, cy, radius * 0.06, cx, cy, radius)
      g.addColorStop(0, color)
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, radius, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()

    ctx.save()
    ctx.translate(width * 0.5, height * 0.5)
    ctx.rotate(Math.sin(t * 0.35) * 0.22 - 0.32)
    for (let i = -3; i <= 3; i++) {
      const y = i * 135 + Math.sin(t * 0.8 + i) * 28
      const grad = ctx.createLinearGradient(-width, y, width, y + 60)
      grad.addColorStop(0, 'rgba(255, 248, 225, 0.92)')
      grad.addColorStop(0.5, i % 2 === 0
        ? 'rgba(253, 186, 116, 0.88)'
        : 'rgba(125, 211, 252, 0.88)')
      grad.addColorStop(1, 'rgba(255, 255, 255, 0.15)')
      ctx.fillStyle = grad
      ctx.fillRect(-width, y, width * 2, 46)
    }
    ctx.restore()

    const ringX = width * (0.5 + Math.sin(t * 0.5) * 0.12)
    const ringY = height * (0.48 + Math.cos(t * 0.4) * 0.06)
    ctx.save()
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)'
    ctx.lineWidth = 10
    ctx.beginPath()
    ctx.arc(ringX, ringY, 170, 0, Math.PI * 2)
    ctx.stroke()

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
    ctx.font = '600 44px -apple-system, BlinkMacSystemFont, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('LIVE CANVAS SOURCE', width * 0.5, height * 0.12)
    ctx.font = '400 22px ui-monospace, SFMono-Regular, monospace'
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
    ctx.fillText(`60 FPS · t = ${t.toFixed(2)}s`, width * 0.5, height * 0.16)
    ctx.restore()
  }

  return createCanvasSource(canvas, {
    label: 'kinetic-canvas',
    onTick: renderFrame,
  })
}
