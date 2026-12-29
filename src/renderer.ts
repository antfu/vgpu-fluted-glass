// @env browser
import type { Effect, FrameLoopHandle, Gpu, Surface, Texture } from 'vgpu'
import type {
  GlassControlValues,
  GlassSource,
  GlassSourceDrawable,
  GlassUniformParams,
  InteractionState,
  Vec2,
} from './types'
import { effect, frame, frameLoop, init, sampler, surface, target, texture } from 'vgpu'
import { degToRad, parseCssColorToRgb } from './color'
import { FLUTE_PROFILE_INDEX, GLASS_MODE_INDEX } from './constants'
import { drawOverlayToExportCanvas } from './overlay'
import { stepInteractionPhysics } from './physics'
import flutedGlassShader from './shaders/fluted-glass.wgsl'
import { createImageSourceFromBlob, createImageSourceFromUrl } from './sources'

export interface FlutedGlassRenderer {
  setSource: (source: GlassSource) => Vec2
  setPhotoFromUrl: (url: string) => Promise<Vec2>
  setPhotoFromBlob: (blob: Blob) => Promise<Vec2>
  getSourceSize: () => Vec2
  exportPng: () => Promise<Blob>
  dispose: () => void
}

function buildUniforms(
  controls: GlassControlValues,
  interaction: InteractionState,
  photoSize: Vec2,
  canvasSize: Vec2,
  transparentBg: boolean,
): GlassUniformParams {
  return {
    photoSize,
    canvasSize,
    paneCenter: [interaction.paneCenter[0], interaction.paneCenter[1]],
    paneHalfSize: [interaction.paneHalfSize[0], interaction.paneHalfSize[1]],
    dragVelocity: [interaction.velocity[0], interaction.velocity[1]],
    pointerUv: [interaction.pointerUv[0], interaction.pointerUv[1]],
    tintColor: parseCssColorToRgb(controls.lighting.tint),
    tintStrength: controls.lighting.tintStrength,
    mode: GLASS_MODE_INDEX[controls.mode],
    splitPos: interaction.splitPos,
    cornerRadius: controls.glassPane.cornerRadius,
    bevelWidth: controls.glassPane.bevel,
    shadowStrength: controls.glassPane.shadow,
    fluteWidth: controls.flutes.width,
    fluteAngle: degToRad(controls.flutes.angle),
    fluteProfile: FLUTE_PROFILE_INDEX[controls.flutes.profile],
    refraction: controls.flutes.refraction,
    curvature: controls.flutes.curvature,
    verticalBlur: controls.optics.verticalBlur,
    frost: controls.optics.frost,
    dispersion: controls.optics.dispersion,
    specular: controls.lighting.specular,
    shininess: controls.lighting.shininess,
    grooveShadow: controls.lighting.grooveShadow,
    lightAngle: degToRad(controls.lighting.lightAngle),
    phaseOffset: interaction.phaseOffset,
    verticalShift: controls.flutes.verticalShift,
    glassBrightness: controls.lighting.brightness,
    transparentBg: transparentBg ? 1 : 0,
  }
}

function getDrawableSize(drawable: GlassSourceDrawable): Vec2 {
  if (drawable instanceof HTMLVideoElement)
    return [drawable.videoWidth, drawable.videoHeight]
  if (drawable instanceof HTMLImageElement)
    return [drawable.naturalWidth || drawable.width, drawable.naturalHeight || drawable.height]
  return [drawable.width, drawable.height]
}

function allocateSampledTexture(gpu: Gpu, size: Vec2, label: string): Texture {
  return texture(gpu, {
    kind: '2d',
    size,
    format: 'rgba8unorm',
    usage: ['copy_dst', 'render_attachment', 'texture_binding'],
    label,
  })
}

export async function createFlutedGlassRenderer(
  canvas: HTMLCanvasElement,
  getControls: () => GlassControlValues,
  interaction: InteractionState,
  options?: {
    onSourceResize?: (size: Vec2) => void
    onAfterFrame?: (controls: GlassControlValues, interaction: InteractionState) => void
  },
): Promise<FlutedGlassRenderer> {
  const gpu: Gpu = await init()
  const canvasSurface: Surface = surface(gpu, canvas, {
    dpr: [1, 2],
    alphaMode: 'premultiplied',
  })
  const linearSampler = sampler(gpu, {
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  })

  let currentTexture: Texture = allocateSampledTexture(gpu, [2, 2], 'placeholder-source')
  let textureSize: Vec2 = [2, 2]
  gpu.gpu.queue.writeTexture(
    { texture: currentTexture.gpu },
    new Uint8Array([
      20,
      20,
      24,
      255,
      20,
      20,
      24,
      255,
      20,
      20,
      24,
      255,
      20,
      20,
      24,
      255,
    ]),
    { bytesPerRow: 8 },
    [2, 2],
  )

  let activeSource: GlassSource | null = null
  let sourceSize: Vec2 = [1080, 1350]
  const startMs = performance.now()
  let lastFrameMs = startMs
  let disposed = false

  function getCanvasCssSize(): Vec2 {
    const rect = canvas.getBoundingClientRect()
    return [
      Math.max(1, rect.width || sourceSize[0]),
      Math.max(1, rect.height || sourceSize[1]),
    ]
  }

  const initialControls = getControls()
  const glassEffect: Effect = effect(gpu, flutedGlassShader, {
    label: 'fluted-glass',
    set: {
      photoTex: currentTexture,
      photoSampler: linearSampler,
      params: buildUniforms(
        initialControls,
        interaction,
        sourceSize,
        getCanvasCssSize(),
        initialControls.source === 'dom' || initialControls.source === 'webpage',
      ),
    },
  })

  function uploadDrawable(drawable: GlassSourceDrawable, label: string): void {
    const [w, h] = getDrawableSize(drawable)
    if (w <= 0 || h <= 0)
      return

    if (w !== textureSize[0] || h !== textureSize[1]) {
      const nextTex = allocateSampledTexture(gpu, [w, h], `source-${label}`)
      gpu.gpu.queue.copyExternalImageToTexture({ source: drawable }, { texture: nextTex.gpu }, [w, h])

      textureSize = [w, h]
      sourceSize = [w, h]
      // Bind replacement before destroying old texture so vgpu resource tracking stays valid.
      glassEffect.set({ photoTex: nextTex })
      const prevTex = currentTexture
      currentTexture = nextTex
      prevTex.destroy()
      options?.onSourceResize?.([...sourceSize])
    }
    else {
      gpu.gpu.queue.copyExternalImageToTexture({ source: drawable }, { texture: currentTexture.gpu }, [w, h])
    }
  }

  const loop: FrameLoopHandle = frameLoop(gpu, (f) => {
    const now = performance.now()
    const dt = (now - lastFrameMs) / 1000
    lastFrameMs = now

    if (activeSource) {
      const drawable = activeSource.getFrame((now - startMs) / 1000)
      if (drawable)
        uploadDrawable(drawable, activeSource.label)
    }

    const controls = getControls()
    const transparentBg = controls.source === 'dom' || controls.source === 'webpage'
    stepInteractionPhysics(interaction, dt, controls.glassPane.physics)
    glassEffect.set({
      params: buildUniforms(controls, interaction, sourceSize, getCanvasCssSize(), transparentBg),
    })
    f.pass(
      {
        target: canvasSurface,
        clear: transparentBg
          ? [0, 0, 0, 0]
          : [0.05, 0.05, 0.06, 1],
      },
      pass => pass.draw(glassEffect),
    )
    options?.onAfterFrame?.(controls, interaction)
  })

  function setSource(nextSource: GlassSource): Vec2 {
    if (disposed) {
      nextSource.dispose?.()
      return [...sourceSize]
    }

    const prevSource = activeSource
    activeSource = nextSource
    prevSource?.dispose?.()

    const initialDrawable = nextSource.getFrame((performance.now() - startMs) / 1000)
    if (initialDrawable) {
      uploadDrawable(initialDrawable, nextSource.label)
    }
    else {
      const nextSize = nextSource.getSize()
      if (nextSize[0] > 0 && nextSize[1] > 0) {
        sourceSize = [...nextSize]
        options?.onSourceResize?.([...sourceSize])
      }
    }
    return [...sourceSize]
  }

  async function setPhotoFromUrl(url: string): Promise<Vec2> {
    const source = await createImageSourceFromUrl(url)
    return setSource(source)
  }

  async function setPhotoFromBlob(blob: Blob): Promise<Vec2> {
    const source = await createImageSourceFromBlob(blob)
    return setSource(source)
  }

  async function exportPng(): Promise<Blob> {
    const [w, h] = sourceSize
    const exportTarget = target(gpu, {
      size: [w, h],
      format: 'rgba8unorm',
      label: 'fluted-glass-export',
    })

    try {
      const controls = getControls()
      const displaySize = getCanvasCssSize()
      // Render opaque background into export target using the exact displayed CSS size
      // so exported PNGs match the on-screen physical flute pitch, refraction, and bevel 1:1.
      glassEffect.set({
        params: buildUniforms(controls, interaction, sourceSize, displaySize, false),
      })
      frame(gpu, f => f.pass(exportTarget, glassEffect))
      const rgba = await exportTarget.color.read({ mipLevel: 0, region: 'all' })

      const outCanvas = document.createElement('canvas')
      outCanvas.width = w
      outCanvas.height = h
      const ctx = outCanvas.getContext('2d')
      if (!ctx)
        throw new Error('Could not create 2D canvas for PNG export')
      const imageData = new ImageData(new Uint8ClampedArray(rgba), w, h)
      ctx.putImageData(imageData, 0, 0)

      drawOverlayToExportCanvas(
        ctx,
        w,
        h,
        controls.overlay,
        controls.mode,
        interaction,
        controls.glassPane.cornerRadius,
        displaySize[1],
      )

      return await new Promise<Blob>((resolve, reject) => {
        outCanvas.toBlob((blob) => {
          if (blob)
            resolve(blob)
          else
            reject(new Error('Failed to encode PNG'))
        }, 'image/png')
      })
    }
    finally {
      exportTarget.color.destroy()
    }
  }

  function dispose(): void {
    if (disposed)
      return
    disposed = true
    loop.stop()
    activeSource?.dispose?.()
    activeSource = null
    glassEffect.dispose()
    currentTexture.destroy()
    canvasSurface.dispose()
    gpu.dispose()
  }

  return {
    setSource,
    setPhotoFromUrl,
    setPhotoFromBlob,
    getSourceSize: () => [...sourceSize],
    exportPng,
    dispose,
  }
}
