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

function createUniformGrayPixels(width: number, height: number): Uint8Array {
  const data = new Uint8Array(width * height * 4)
  for (let i = 0; i < width * height * 4; i += 4) {
    data[i] = 160
    data[i + 1] = 160
    data[i + 2] = 160
    data[i + 3] = 255
  }
  return data
}

function baseShaderParams(width: number, height: number, canvasSize: [number, number]): Record<string, unknown> {
  return {
    photoSize: [width, height],
    canvasSize,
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
    thickness: 1.35,
    shadowStrength: 0.4,
    fluteWidth: 16,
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
    transparentBg: 0,
  }
}

describe('fluted-glass WGSL shader (headless vgpu/node)', () => {
  it('refracts inside the glass pane, preserves outside, and supports transparent compositing', async () => {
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
          params: baseShaderParams(width, height, [520, 760]),
        },
      })

      frame(gpu, f => f.pass(outTarget, glassEffect))
      const rendered = await outTarget.color.read({ mipLevel: 0, region: 'all' })

      // Pixel (8, 8) is outside the pane: matches original warm diagonal color.
      const topLeftIdx = (8 * width + 8) * 4
      expect(rendered[topLeftIdx]).toBeGreaterThan(225)
      expect(rendered[topLeftIdx + 1]).toBeGreaterThan(165)
      expect(rendered[topLeftIdx + 2]).toBeLessThan(110)

      // Pixels across the fluted glass pane exhibit refraction modulation.
      let totalDiff = 0
      const row = 92
      for (let x = 24; x < 104; x++) {
        const idx = (row * width + x) * 4
        totalDiff += Math.abs(rendered[idx] - srcPixels[idx])
          + Math.abs(rendered[idx + 1] - srcPixels[idx + 1])
          + Math.abs(rendered[idx + 2] - srcPixels[idx + 2])
      }
      expect(totalDiff).toBeGreaterThan(500)

      // Transparent compositing mode: transparent outside glass, opaque inside glass.
      glassEffect.set({
        params: { transparentBg: 1 },
      })
      frame(gpu, f => f.pass(outTarget, glassEffect))
      const transparentRendered = await outTarget.color.read({ mipLevel: 0, region: 'all' })
      expect(transparentRendered[topLeftIdx + 3]).toBe(0)
      const insideIdx = (92 * width + 64) * 4
      expect(transparentRendered[insideIdx + 3]).toBe(255)

      glassEffect.dispose()
      outTarget.color.destroy()
      photoTex.destroy()
    }
    finally {
      gpu.dispose()
    }
  })

  it('keeps identical physical flute pitch across different canvas sizes', async () => {
    const resolved = await resolveShader({ entry: SHADER_ENTRY, validate: false })
    const prepared = prepareShader(resolved.wgsl)

    const gpu = await init()
    try {
      const renderSmallAndLarge = async (w: number, h: number): Promise<Uint8Array> => {
        const tex = texture(gpu, {
          kind: '2d',
          size: [w, h],
          format: 'rgba8unorm',
          usage: ['copy_dst', 'texture_binding'],
        })
        const pixels = createUniformGrayPixels(w, h)
        gpu.gpu.queue.writeTexture({ texture: tex.gpu }, pixels, { bytesPerRow: w * 4 }, [w, h])
        const out = target(gpu, {
          size: [w, h],
          format: 'rgba8unorm',
        })
        const fx = effect(gpu, prepared, {
          set: {
            photoTex: tex,
            photoSampler: sampler(gpu, { magFilter: 'linear', minFilter: 'linear' }),
            params: {
              ...baseShaderParams(w, h, [w, h]),
              mode: 3, // full frame so center is at (w/2, h/2)
              fluteWidth: 10,
            },
          },
        })
        frame(gpu, f => f.pass(out, fx))
        const result = await out.color.read({ mipLevel: 0, region: 'all' })
        fx.dispose()
        out.color.destroy()
        tex.destroy()
        return result
      }

      // Render a narrow portrait canvas (200x300) and a wide viewport canvas (600x400)
      // with identical settings; pixels at the same CSS-pixel offset from center must match.
      const small = await renderSmallAndLarge(200, 300)
      const large = await renderSmallAndLarge(600, 400)

      let maxChannelDelta = 0
      for (let dx = -60; dx <= 60; dx++) {
        const sx = 100 + dx
        const lx = 300 + dx
        const sIdx = (150 * 200 + sx) * 4
        const lIdx = (200 * 600 + lx) * 4
        maxChannelDelta = Math.max(maxChannelDelta, Math.abs(small[sIdx]! - large[lIdx]!))
      }
      expect(maxChannelDelta).toBeLessThanOrEqual(4)
    }
    finally {
      gpu.dispose()
    }
  })

  it('renders hammered cellular, pyramid grid, and liquid glass profiles on the GPU', async () => {
    const resolved = await resolveShader({ entry: SHADER_ENTRY, validate: false })
    const prepared = prepareShader(resolved.wgsl)

    const gpu = await init()
    try {
      const w = 128
      const h = 128
      const tex = texture(gpu, {
        kind: '2d',
        size: [w, h],
        format: 'rgba8unorm',
        usage: ['copy_dst', 'texture_binding'],
      })
      const pixels = createDiagonalTestPixels(w, h)
      gpu.gpu.queue.writeTexture({ texture: tex.gpu }, pixels, { bytesPerRow: w * 4 }, [w, h])
      const photoSampler = sampler(gpu, { magFilter: 'linear', minFilter: 'linear' })

      const renderProfile = async (profileIndex: number): Promise<Uint8Array> => {
        const out = target(gpu, {
          size: [w, h],
          format: 'rgba8unorm',
        })
        const fx = effect(gpu, prepared, {
          set: {
            photoTex: tex,
            photoSampler,
            params: {
              ...baseShaderParams(w, h, [w, h]),
              mode: 0,
              fluteWidth: 18,
              fluteProfile: profileIndex,
              refraction: 0.06,
              curvature: 0.55,
              specular: 0.35,
            },
          },
        })
        frame(gpu, f => f.pass(out, fx))
        const result = await out.color.read({ mipLevel: 0, region: 'all' })
        fx.dispose()
        out.color.destroy()
        return result
      }

      const [hammered, pyramid, liquid] = await Promise.all([
        renderProfile(4),
        renderProfile(5),
        renderProfile(6),
      ])

      let diffHP = 0
      let diffPL = 0
      for (let i = 0; i < hammered.length; i += 4) {
        diffHP += Math.abs(hammered[i]! - pyramid[i]!)
        diffPL += Math.abs(pyramid[i]! - liquid[i]!)
      }
      expect(diffHP).toBeGreaterThan(20_000)
      expect(diffPL).toBeGreaterThan(20_000)
      tex.destroy()
    }
    finally {
      gpu.dispose()
    }
  })
})
