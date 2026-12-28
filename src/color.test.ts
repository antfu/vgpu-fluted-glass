import { describe, expect, it } from 'vitest'
import { degToRad, parseCssColorToRgb } from './color'

describe('color utilities', () => {
  it('parses 6-digit and 3-digit hex strings', () => {
    expect(parseCssColorToRgb('#ff8000')).toEqual([1, 128 / 255, 0])
    expect(parseCssColorToRgb('#fff')).toEqual([1, 1, 1])
    expect(parseCssColorToRgb('#000')).toEqual([0, 0, 0])
  })

  it('parses rgb() and hsl() strings', () => {
    expect(parseCssColorToRgb('rgb(255, 0, 127.5)')).toEqual([1, 0, 0.5])
    const [r, g, b] = parseCssColorToRgb('hsl(120, 100%, 50%)')
    expect(r).toBeCloseTo(0, 4)
    expect(g).toBeCloseTo(1, 4)
    expect(b).toBeCloseTo(0, 4)
  })

  it('falls back to default glass tint on invalid color', () => {
    expect(parseCssColorToRgb('not-a-color')).toEqual([0.95, 0.99, 1.0])
  })

  it('converts degrees to radians', () => {
    expect(degToRad(180)).toBeCloseTo(Math.PI, 6)
    expect(degToRad(-90)).toBeCloseTo(-Math.PI / 2, 6)
  })
})
