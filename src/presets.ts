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
