import type { Vec3 } from './types'

const DEFAULT_TINT: Vec3 = [0.95, 0.99, 1.0]

function clampUnit(value: number): number {
  return Math.max(0, Math.min(1, value))
}

function parseHexColor(hex: string): Vec3 | null {
  const clean = hex.slice(1).trim()
  if (clean.length === 3 || clean.length === 4) {
    const r = Number.parseInt(clean[0] + clean[0], 16)
    const g = Number.parseInt(clean[1] + clean[1], 16)
    const b = Number.parseInt(clean[2] + clean[2], 16)
    return [r / 255, g / 255, b / 255]
  }
  if (clean.length === 6 || clean.length === 8) {
    const r = Number.parseInt(clean.slice(0, 2), 16)
    const g = Number.parseInt(clean.slice(2, 4), 16)
    const b = Number.parseInt(clean.slice(4, 6), 16)
    return [r / 255, g / 255, b / 255]
  }
  return null
}

function parseRgbColor(input: string): Vec3 | null {
  const match = input.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i)
  if (!match)
    return null
  return [
    clampUnit(Number(match[1]) / 255),
    clampUnit(Number(match[2]) / 255),
    clampUnit(Number(match[3]) / 255),
  ]
}

function hslSectorRgb(hp: number, c: number, x: number): Vec3 {
  if (hp < 1)
    return [c, x, 0]
  if (hp < 2)
    return [x, c, 0]
  if (hp < 3)
    return [0, c, x]
  if (hp < 4)
    return [0, x, c]
  if (hp < 5)
    return [x, 0, c]
  return [c, 0, x]
}

function hslToRgb(h: number, s: number, l: number): Vec3 {
  const c = (1 - Math.abs(2 * l - 1)) * s
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  const rgb = hslSectorRgb(hp, c, x)
  const m = l - c / 2
  return [
    clampUnit(rgb[0] + m),
    clampUnit(rgb[1] + m),
    clampUnit(rgb[2] + m),
  ]
}

function parseHslColor(input: string): Vec3 | null {
  const match = input.match(/^hsla?\(\s*([-\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i)
  if (!match)
    return null
  return hslToRgb(Number(match[1]), clampUnit(Number(match[2]) / 100), clampUnit(Number(match[3]) / 100))
}

export function parseCssColorToRgb(color: string): Vec3 {
  const trimmed = color.trim()
  if (trimmed.startsWith('#')) {
    const parsed = parseHexColor(trimmed)
    if (parsed && parsed.every(n => !Number.isNaN(n)))
      return parsed
  }

  const rgb = parseRgbColor(trimmed)
  if (rgb && rgb.every(n => !Number.isNaN(n)))
    return rgb

  const hsl = parseHslColor(trimmed)
  if (hsl && hsl.every(n => !Number.isNaN(n)))
    return hsl

  return [...DEFAULT_TINT]
}

export function degToRad(degrees: number): number {
  return (degrees * Math.PI) / 180
}
