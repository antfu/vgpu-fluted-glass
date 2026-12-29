import type { GlassPreset, PresetId } from './types'

export const GLASS_PRESETS: readonly GlassPreset[] = [
  {
    id: 'summer-light',
    label: 'Summer Light',
    description: 'Crisp cylindrical flutes with silky vertical light streaks and subtle sunlit highlights.',
    settings: {
      flutes: {
        width: 10,
        profile: 'cylinder',
        angle: 0,
        refraction: 0.084,
        curvature: 0.5,
        verticalShift: 0.004,
      },
      optics: {
        verticalBlur: 0.031,
        frost: 0.0012,
        dispersion: 0.16,
      },
      lighting: {
        specular: 0.06,
        shininess: 53,
        grooveShadow: 0.28,
        lightAngle: 323,
        brightness: 0.87,
        tint: '#f2fcff',
        tintStrength: 0.03,
      },
    },
  },
  {
    id: 'hammered-pebble',
    label: 'Hammered Pebble',
    description: 'Hand-rolled cellular Voronoi hammered glass with concave polygonal dimples and crisp ridge glints.',
    settings: {
      flutes: {
        width: 22,
        profile: 'hammered',
        angle: 0,
        refraction: 0.058,
        curvature: 0.58,
        verticalShift: 0,
      },
      optics: {
        verticalBlur: 0.016,
        frost: 0.004,
        dispersion: 0.08,
      },
      lighting: {
        specular: 0.32,
        shininess: 46,
        grooveShadow: 0.54,
        lightAngle: 318,
        brightness: 0.96,
        tint: '#eef9f8',
        tintStrength: 0.04,
      },
    },
  },
  {
    id: 'pyramid-checker',
    label: 'Pyramid Checker',
    description: 'Architectural 4-facet square pyramid glass with crisp X-ridges and shimmering diamond refraction.',
    settings: {
      flutes: {
        width: 24,
        profile: 'pyramid',
        angle: 0,
        refraction: 0.064,
        curvature: 0.35,
        verticalShift: 0,
      },
      optics: {
        verticalBlur: 0.006,
        frost: 0.0012,
        dispersion: 0.12,
      },
      lighting: {
        specular: 0.42,
        shininess: 68,
        grooveShadow: 0.58,
        lightAngle: 315,
        brightness: 0.98,
        tint: '#f4fbff',
        tintStrength: 0.03,
      },
    },
  },
  {
    id: 'liquid-glass',
    label: 'Liquid Glass',
    description: 'Physically-based Apple Liquid Glass with C1 convex squircle Snell refraction (IOR 1.5), environment Fresnel, and dual rim arcs.',
    settings: {
      flutes: {
        width: 20,
        profile: 'liquid',
        angle: 0,
        refraction: 0.052,
        curvature: 0.68,
        verticalShift: 0,
      },
      optics: {
        verticalBlur: 0.006,
        frost: 0.002,
        dispersion: 0.08,
      },
      lighting: {
        specular: 0.26,
        shininess: 76,
        grooveShadow: 0.22,
        lightAngle: 315,
        brightness: 1.03,
        tint: '#f6fbff',
        tintStrength: 0.04,
      },
    },
  },
  {
    id: 'frosted-reed',
    label: 'Frosted Reed',
    description: 'Soft architectural privacy glass with hazy vertical diffusion and cool soda-lime tint.',
    settings: {
      flutes: {
        width: 12,
        profile: 'cylinder',
        angle: 0,
        refraction: 0.068,
        curvature: 0.42,
        verticalShift: 0.006,
      },
      optics: {
        verticalBlur: 0.048,
        frost: 0.0076,
        dispersion: 0.05,
      },
      lighting: {
        specular: 0.16,
        shininess: 24,
        grooveShadow: 0.28,
        lightAngle: -30,
        brightness: 1.05,
        tint: '#e8f5f8',
        tintStrength: 0.09,
      },
    },
  },
  {
    id: 'crystal-prism',
    label: 'Crystal Prism',
    description: 'Bold sharp faceted prism ridges with vivid spectral chromatic dispersion.',
    settings: {
      flutes: {
        width: 18,
        profile: 'prism',
        angle: 0,
        refraction: 0.128,
        curvature: 0.72,
        verticalShift: 0.012,
      },
      optics: {
        verticalBlur: 0.006,
        frost: 0,
        dispersion: 0.34,
      },
      lighting: {
        specular: 0.42,
        shininess: 68,
        grooveShadow: 0.56,
        lightAngle: -48,
        brightness: 1.04,
        tint: '#ffffff',
        tintStrength: 0.02,
      },
    },
  },
  {
    id: 'silk-ripple',
    label: 'Silk Ripple',
    description: 'Smooth sinusoidal wave glass that glides organically over photography and typography.',
    settings: {
      flutes: {
        width: 24,
        profile: 'wave',
        angle: 12,
        refraction: 0.076,
        curvature: 0.65,
        verticalShift: 0.008,
      },
      optics: {
        verticalBlur: 0.014,
        frost: 0.0012,
        dispersion: 0.14,
      },
      lighting: {
        specular: 0.28,
        shininess: 44,
        grooveShadow: 0.26,
        lightAngle: -24,
        brightness: 1.03,
        tint: '#fff9f0',
        tintStrength: 0.03,
      },
    },
  },
  {
    id: 'macro-lens',
    label: 'Macro Lens',
    description: 'Wide magnifying convex reeds that stretch and sculpt each vertical slice.',
    settings: {
      flutes: {
        width: 28,
        profile: 'convex',
        angle: 0,
        refraction: 0.112,
        curvature: 0.58,
        verticalShift: 0.006,
      },
      optics: {
        verticalBlur: 0.008,
        frost: 0,
        dispersion: 0.18,
      },
      lighting: {
        specular: 0.34,
        shininess: 52,
        grooveShadow: 0.48,
        lightAngle: -42,
        brightness: 1.02,
        tint: '#f4f9ff',
        tintStrength: 0.04,
      },
    },
  },
  {
    id: 'diagonal-pleats',
    label: 'Diagonal Pleats',
    description: 'Angled editorial fluted glass with dramatic oblique refraction and warm catchlights.',
    settings: {
      flutes: {
        width: 11,
        profile: 'cylinder',
        angle: -24,
        refraction: 0.094,
        curvature: 0.56,
        verticalShift: 0.004,
      },
      optics: {
        verticalBlur: 0.02,
        frost: 0.0008,
        dispersion: 0.16,
      },
      lighting: {
        specular: 0.28,
        shininess: 42,
        grooveShadow: 0.42,
        lightAngle: -60,
        brightness: 1.04,
        tint: '#fff6eb',
        tintStrength: 0.04,
      },
    },
  },
]

export const DEFAULT_PRESET_ID: PresetId = 'summer-light'

export function isPresetId(value: string): value is PresetId {
  return GLASS_PRESETS.some(preset => preset.id === value)
}

export function getPresetById(id: PresetId): GlassPreset {
  return GLASS_PRESETS.find(preset => preset.id === id) ?? GLASS_PRESETS[0]
}
