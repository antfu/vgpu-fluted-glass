import { describe, expect, it } from 'vitest'
import { DEFAULT_PRESET_ID, getPresetById, GLASS_PRESETS, isPresetId } from './presets'
import { SAMPLE_PHOTOS } from './samples'

describe('optical presets', () => {
  it('defines unique presets with valid default and lookup', () => {
    const ids = GLASS_PRESETS.map(p => p.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThanOrEqual(5)
    expect(isPresetId(DEFAULT_PRESET_ID)).toBe(true)
    expect(isPresetId('nonexistent')).toBe(false)

    const summer = getPresetById('summer-light')
    expect(summer.label).toBe('Summer Light')
    expect(summer.settings.flutes.width).toBeGreaterThan(0)
  })

  it('provides Unsplash HTTPS sample photos with attribution', () => {
    expect(SAMPLE_PHOTOS.length).toBeGreaterThanOrEqual(4)
    for (const photo of SAMPLE_PHOTOS) {
      expect(photo.url).toMatch(/^https:\/\/images\.unsplash\.com\/photo-/)
      expect(photo.unsplashUrl).toMatch(/^https:\/\/unsplash\.com\/photos\//)
      expect(photo.photographer.length).toBeGreaterThan(0)
    }
  })
})
