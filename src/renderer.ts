// @env browser
import type { Effect, FrameLoopHandle, Gpu, Surface, Texture } from 'vgpu'
import type { GlassControlValues, GlassUniformParams, InteractionState, Vec2 } from './types'
import { effect, frame, frameLoop, init, sampler, surface, target, texture } from 'vgpu'
import { degToRad, parseCssColorToRgb } from './color'
import { FLUTE_PROFILE_INDEX, GLASS_MODE_INDEX } from './constants'
import { stepInteractionPhysics } from './physics'
import flutedGlassShader from './shaders/fluted-glass.wgsl'

export interface FlutedGlassRenderer {
  setPhotoFromUrl: (url: string) => Promise<Vec2>
  setPhotoFromBlob: (blob: Blob) => Promise<Vec2>
  getPhotoSize: () => Vec2
  exportPng: () => Promise<Blob>
  dispose: () => void
}

function buildUniforms(
  controls: GlassControlValues,
  interaction: InteractionState,
  photoSize: Vec2,
): GlassUniformParams {
  return {
    photoSize,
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
    fluteCount: controls.flutes.count,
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
  }
}

async function decodeUrlToBitmap(url: string): Promise<ImageBitmap> {
  const response = await fetch(url)
  if (!response.ok)
    throw new Error(`Failed to load image (${response.status})`)
  const blob = await response.blob()
  return createImageBitmap(blob)
}

function uploadBitmapTexture(gpu: Gpu, bitmap: ImageBitmap): Texture {
  const size: readonly [number, number] = [bitmap.width, bitmap.height]
  const imgTex = texture(gpu, {
    kind: '2d',
    size,
    format: 'rgba8unorm',
    usage: ['copy_dst', 'render_attachment', 'texture_binding'],
    label: 'photo-texture',
  })
  gpu.gpu.queue.copyExternalImageToTexture({ source: bitmap }, { texture: imgTex.gpu }, size)
  return imgTex
}

export async function createFlutedGlassRenderer(
  canvas: HTMLCanvasElement,
  getControls: () => GlassControlValues,
  interaction: InteractionState,
  onPhotoResize?: (size: Vec2) => void,
): Promise<FlutedGlassRenderer> {
  const gpu: Gpu = await init()
  const canvasSurface: Surface = surface(gpu, canvas, {
    dpr: [1, 2],
  })
  const linearSampler = sampler(gpu, {
    magFilter: 'linear',
    minFilter: 'linear',
    addressModeU: 'clamp-to-edge',
    addressModeV: 'clamp-to-edge',
  })

  // Start with a 2x2 placeholder texture until the first photo loads.
  let currentTexture: Texture = texture(gpu, {
    kind: '2d',
    size: [2, 2],
    format: 'rgba8unorm',
    usage: ['copy_dst', 'render_attachment', 'texture_binding'],
    label: 'placeholder-photo',
  })
  gpu.gpu.queue.writeTexture(
    { texture: currentTexture.gpu },
    new Uint8Array([
      24,
      24,
      28,
      255,
      24,
      24,
      28,
      255,
      24,
      24,
      28,
      255,
      24,
      24,
      28,
      255,
    ]),
    { bytesPerRow: 8 },
    [2, 2],
  )

  let photoSize: Vec2 = [1080, 1350]
  let lastFrameMs = performance.now()
  let disposed = false

  const glassEffect: Effect = effect(gpu, flutedGlassShader, {
    label: 'fluted-glass',
    set: {
      photoTex: currentTexture,
      photoSampler: linearSampler,
      params: buildUniforms(getControls(), interaction, photoSize),
    },
  })

  const loop: FrameLoopHandle = frameLoop(gpu, (f) => {
    const now = performance.now()
    const dt = (now - lastFrameMs) / 1000
    lastFrameMs = now

    const controls = getControls()
    stepInteractionPhysics(interaction, dt, controls.glassPane.physics)
    glassEffect.set({
      params: buildUniforms(controls, interaction, photoSize),
    })
    f.pass(canvasSurface, glassEffect)
  })

  function swapPhotoBitmap(bitmap: ImageBitmap): Vec2 {
    if (disposed) {
      bitmap.close()
      return photoSize
    }
    const nextTex = uploadBitmapTexture(gpu, bitmap)
    const nextSize: Vec2 = [bitmap.width, bitmap.height]
    bitmap.close()

    photoSize = nextSize
    // Bind the new texture before destroying the previous one to keep vgpu resource tracking valid.
    glassEffect.set({
      photoTex: nextTex,
      params: buildUniforms(getControls(), interaction, photoSize),
    })
    const prevTex = currentTexture
    currentTexture = nextTex
    prevTex.destroy()
    onPhotoResize?.(photoSize)
    return photoSize
  }

  async function setPhotoFromUrl(url: string): Promise<Vec2> {
    const bitmap = await decodeUrlToBitmap(url)
    return swapPhotoBitmap(bitmap)
  }

  async function setPhotoFromBlob(blob: Blob): Promise<Vec2> {
    const bitmap = await createImageBitmap(blob)
    return swapPhotoBitmap(bitmap)
  }

  async function exportPng(): Promise<Blob> {
    const [w, h] = photoSize
    const exportTarget = target(gpu, {
      size: [w, h],
      format: 'rgba8unorm',
      label: 'fluted-glass-export',
    })

    try {
      glassEffect.set({
        params: buildUniforms(getControls(), interaction, photoSize),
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
    glassEffect.dispose()
    currentTexture.destroy()
    canvasSurface.dispose()
    gpu.dispose()
  }

  return {
    setPhotoFromUrl,
    setPhotoFromBlob,
    getPhotoSize: () => [...photoSize],
    exportPng,
    dispose,
  }
}
