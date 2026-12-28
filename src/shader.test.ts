// @env node
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { prepareShader } from '@vgpu/wgsl/prepare'
import { resolveShader } from '@vgpu/wgsl/runtime'
import { effect, frame, init, sampler, target, texture } from 'vgpu/node'
import { describe, expect, it } from 'vitest'

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url))
const SHADER_ENTRY = path.resolve(ROOT_DIR, 'shaders/fluted-glass.wgsl')

function createDiagonalTestPixels(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const diag = x + y < width
      data[idx] = diag ? 240 : 25
      data[idx + 1] = diag ? 180 : 60
      data[idx + 2] = diag ? 90 : 120
      data[idx + 3] = 255
    }
  }
  return data
}

describe('fluted-glass WGSL shader (headless vgpu/node)', () => {
  it('refracts inside the glass pane and preserves crisp photo outside', async () => {
    const resolved = await resolveShader({ entry: SHADER_ENTRY, validate: false })
    expect(resolved.diagnostics).toEqual([])
    const prepared = prepareShader(resolved.wgsl)

    const gpu = await init()
    try {
      const width = 128
      const height = 128
      const srcPixels = createDiagonalTestPixels(width, height)

      const photoTex = texture(gpu, {
        kind: '2d',
        size: [width, height],
        format: 'rgba8unorm',
        usage: ['copy_dst', 'texture_binding'],
      })
      gpu.gpu.queue.writeTexture({ texture: photoTex.gpu }, srcPixels, { bytesPerRow: width * 4 }, [width, height])

      const outTarget = target(gpu, {
        size: [width, height],
        format: 'rgba8unorm',
      })
      const glassEffect = effect(gpu, prepared, {
        set: {
          photoTex,
          photoSampler: sampler(gpu, { magFilter: 'linear', minFilter: 'linear' }),
          params: {
            photoSize: [width, height],
            paneCenter: [0.5, 0.72],
            paneHalfSize: [0.4, 0.22],
            dragVelocity: [0, 0],
            pointerUv: [0.5, 0.5],
            tintColor: [0.95, 0.99, 1.0],
            tintStrength: 0.03,
            mode: 0,
            splitPos: 0.5,
            cornerRadius: 0.02,
            bevelWidth: 0.02,
            shadowStrength: 0.4,
            fluteCount: 24,
            fluteAngle: 0,
            fluteProfile: 0,
            refraction: 0.08,
            curvature: 0.5,
            verticalBlur: 0.015,
            frost: 0,
            dispersion: 0.1,
            specular: 0.2,
            shininess: 32,
            grooveShadow: 0.35,
            lightAngle: -0.6,
            phaseOffset: 0,
            verticalShift: 0.004,
            glassBrightness: 1.02,
          },
        },
      })

      frame(gpu, f => f.pass(outTarget, glassEffect))
      const rendered = await outTarget.color.read({ mipLevel: 0, region: 'all' })

      // Pixel (8, 8) is well outside the pane: should match original warm diagonal color.
      const topLeftIdx = (8 * width + 8) * 4
      expect(rendered[topLeftIdx]).toBeGreaterThan(225)
      expect(rendered[topLeftIdx + 1]).toBeGreaterThan(165)
      expect(rendered[topLeftIdx + 2]).toBeLessThan(110)

      // Pixels across the fluted glass pane near the diagonal seam should exhibit periodic modulation.
      let totalDiff = 0
      const row = 92
      for (let x = 24; x < 104; x++) {
        const idx = (row * width + x) * 4
        totalDiff += Math.abs(rendered[idx] - srcPixels[idx])
          + Math.abs(rendered[idx + 1] - srcPixels[idx + 1])
          + Math.abs(rendered[idx + 2] - srcPixels[idx + 2])
      }
      expect(totalDiff).toBeGreaterThan(500)

      glassEffect.dispose()
      outTarget.color.destroy()
      photoTex.destroy()
    }
    finally {
      gpu.dispose()
    }
  })
})
