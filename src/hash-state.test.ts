import type { GlassControlValues } from './types'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GLASS_PANE_SETTINGS,
  DEFAULT_OVERLAY_SETTINGS,
  parseHashState,
  readLocationQueryString,
  serializeHashState,
} from './hash-state'
import { createInitialInteractionState } from './physics'
import { DEFAULT_PRESET_ID, getPresetById } from './presets'
import { SAMPLE_PHOTOS } from './samples'

function createDefaultControlValues(): GlassControlValues {
  const preset = getPresetById(DEFAULT_PRESET_ID)
  return {
    preset: DEFAULT_PRESET_ID,
    source: 'photo',
    photo: SAMPLE_PHOTOS[0]!.url,
    mode: 'pane',
    overlay: { ...DEFAULT_OVERLAY_SETTINGS },
    flutes: { ...preset.settings.flutes },
    optics: { ...preset.settings.optics },
    lighting: { ...preset.settings.lighting },
    glassPane: { ...DEFAULT_GLASS_PANE_SETTINGS },
  }
}

describe('hash-state serialization and parsing', () => {
  it('returns an empty hash when all values match defaults', () => {
    const values = createDefaultControlValues()
    const interaction = createInitialInteractionState()
    expect(serializeHashState(values, interaction, SAMPLE_PHOTOS)).toBe('')
  })

  it('serializes only preset when switching to another preset cleanly', () => {
    const crystal = getPresetById('crystal-prism')
    const values: GlassControlValues = {
      ...createDefaultControlValues(),
      preset: 'crystal-prism',
      flutes: { ...crystal.settings.flutes },
      optics: { ...crystal.settings.optics },
      lighting: { ...crystal.settings.lighting },
    }
    const interaction = createInitialInteractionState()
    expect(serializeHashState(values, interaction, SAMPLE_PHOTOS)).toBe('preset=crystal-prism')
  })

  it('round-trips every option including optics, lighting, overlay, and pane position', () => {
    const crystal = getPresetById('crystal-prism')
    const values: GlassControlValues = {
      preset: 'crystal-prism',
      source: 'webpage',
      photo: SAMPLE_PHOTOS[4]!.url,
      mode: 'split-h',
      flutes: {
        ...crystal.settings.flutes,
        width: 14,
        profile: 'wave',
        angle: -15,
        refraction: 0.11,
        curvature: 0.62,
        verticalShift: 0.015,
      },
      optics: {
        verticalBlur: 0.042,
        frost: 0.004,
        dispersion: 0.25,
      },
      lighting: {
        specular: 0.12,
        shininess: 48,
        grooveShadow: 0.31,
        lightAngle: 210,
        brightness: 0.92,
        tint: '#ffe8d6',
        tintStrength: 0.07,
      },
      overlay: {
        style: 'editorial',
        title: 'Autumn\nGlass',
        subtitle: 'Quiet light',
        meta: 'No. 12',
        footer: 'Studio Kyoto',
        color: '#fef08a',
        opacity: 0.82,
        clipToGlass: false,
      },
      glassPane: {
        width: 0.52,
        height: 0.44,
        cornerRadius: 0.06,
        bevel: 0.032,
        shadow: 0.62,
        physics: false,
      },
    }
    const interaction = createInitialInteractionState()
    interaction.targetPaneCenter = [0.64, 0.42]
    interaction.targetPaneHalfSize = [0.26, 0.22]
    interaction.targetSplitPos = 0.58
    interaction.targetPhaseOffset = 1.25

    const hash = serializeHashState(values, interaction, SAMPLE_PHOTOS)
    const parsed = parseHashState(`#${hash}`, SAMPLE_PHOTOS)

    expect(parsed.preset).toBe('crystal-prism')
    expect(parsed.source).toBe('webpage')
    expect(parsed.photo).toBe(SAMPLE_PHOTOS[4]!.url)
    expect(parsed.mode).toBe('split-h')
    expect(parsed.flutes).toEqual(values.flutes)
    expect(parsed.optics).toEqual(values.optics)
    expect(parsed.lighting).toEqual(values.lighting)
    expect(parsed.overlay).toEqual(values.overlay)
    expect(parsed.glassPane).toEqual(values.glassPane)
    expect(parsed.paneCenter).toEqual([0.64, 0.42])
    expect(parsed.paneHalfSize).toEqual([0.26, 0.22])
    expect(parsed.splitPos).toBe(0.58)
    expect(parsed.phaseOffset).toBe(1.25)
  })

  it('prefers hash over search when reading location query', () => {
    expect(readLocationQueryString({ hash: '#preset=silk-ripple', search: '?preset=macro-lens' })).toBe('preset=silk-ripple')
    expect(readLocationQueryString({ hash: '', search: '?preset=macro-lens' })).toBe('preset=macro-lens')
  })
})
