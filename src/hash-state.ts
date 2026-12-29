import type {
  FluteProfile,
  GlassControlValues,
  GlassMode,
  GlassOverlaySettings,
  InteractionState,
  OverlayStyle,
  PresetId,
  SamplePhoto,
  SourceKind,
  Vec2,
} from './types'
import { DEFAULT_PANE_CENTER, DEFAULT_PANE_HALF_SIZE, DEFAULT_SPLIT_POS } from './constants'
import { DEFAULT_PRESET_ID, getPresetById, isPresetId } from './presets'

export const DEFAULT_OVERLAY_SETTINGS: GlassOverlaySettings = {
  style: 'editorial',
  title: 'Summer Light',
  subtitle: 'Slow days, brighter tomorrows',
  meta: 'No. 08',
  footer: 'The same sunshine, a brighter season',
  color: '#ffffff',
  opacity: 0.94,
  clipToGlass: true,
}

export const DEFAULT_GLASS_PANE_SETTINGS = {
  width: 420,
  height: 440,
  thickness: 1.35,
  cornerRadius: 0.025,
  bevel: 0.022,
  shadow: 0.48,
  physics: true,
} as const

const VALID_MODES = new Set<GlassMode>(['pane', 'split-h', 'split-v', 'full'])
const VALID_SOURCES = new Set<SourceKind>(['photo', 'canvas', 'dom', 'webpage'])
const VALID_PROFILES = new Set<FluteProfile>([
  'cylinder',
  'wave',
  'prism',
  'convex',
  'hammered',
  'pyramid',
  'liquid',
])
const VALID_OVERLAYS = new Set<OverlayStyle>([
  'none',
  'editorial',
  'minimal',
  'badge',
])

export interface ParsedHashState {
  preset?: PresetId
  source?: SourceKind
  photo?: string
  mode?: GlassMode
  flutes?: Partial<GlassControlValues['flutes']>
  optics?: Partial<GlassControlValues['optics']>
  lighting?: Partial<GlassControlValues['lighting']>
  overlay?: Partial<GlassControlValues['overlay']>
  glassPane?: Partial<GlassControlValues['glassPane']>
  paneCenter?: Vec2
  paneHalfSize?: Vec2
  splitPos?: number
  phaseOffset?: number
  docs?: boolean
}

function approxEq(a: number, b: number, eps = 1e-4): boolean {
  return Math.abs(a - b) <= eps
}

function fmtNum(value: number, maxDecimals = 4): string {
  const fixed = Number(value.toFixed(maxDecimals))
  return String(Object.is(fixed, -0)
    ? 0
    : fixed)
}

function parseFinite(params: URLSearchParams, key: string): number | undefined {
  const raw = params.get(key)
  if (raw === null || raw === '')
    return undefined
  const num = Number(raw)
  return Number.isFinite(num)
    ? num
    : undefined
}

function parseBool(params: URLSearchParams, key: string): boolean | undefined {
  const raw = params.get(key)
  if (raw === '1' || raw === 'true')
    return true
  if (raw === '0' || raw === 'false')
    return false
  return undefined
}

function normalizeColor(raw: string): string {
  const trimmed = raw.trim()
  if (/^[0-9a-f]{3,8}$/i.test(trimmed))
    return `#${trimmed}`
  return trimmed
}

function setNumIfChanged(
  out: URLSearchParams,
  key: string,
  value: number,
  defaultValue: number,
  decimals = 4,
): void {
  if (!approxEq(value, defaultValue))
    out.set(key, fmtNum(value, decimals))
}

function normAngle(deg: number): number {
  return ((deg % 360) + 360) % 360
}

function setAngleIfChanged(
  out: URLSearchParams,
  key: string,
  value: number,
  defaultValue: number,
): void {
  if (!approxEq(normAngle(value), normAngle(defaultValue), 0.05))
    out.set(key, fmtNum(value, 1))
}

function appendOpticalParams(
  out: URLSearchParams,
  values: GlassControlValues,
  presetDefaults: GlassControlValues['flutes'] & GlassControlValues['optics'] & GlassControlValues['lighting'],
): void {
  setNumIfChanged(out, 'width', values.flutes.width, presetDefaults.width, 2)
  if (values.flutes.profile !== presetDefaults.profile)
    out.set('profile', values.flutes.profile)
  setAngleIfChanged(out, 'angle', values.flutes.angle, presetDefaults.angle)
  setNumIfChanged(out, 'refraction', values.flutes.refraction, presetDefaults.refraction, 4)
  setNumIfChanged(out, 'curvature', values.flutes.curvature, presetDefaults.curvature, 3)
  setNumIfChanged(out, 'vshift', values.flutes.verticalShift, presetDefaults.verticalShift, 4)

  setNumIfChanged(out, 'blur', values.optics.verticalBlur, presetDefaults.verticalBlur, 4)
  setNumIfChanged(out, 'frost', values.optics.frost, presetDefaults.frost, 5)
  setNumIfChanged(out, 'dispersion', values.optics.dispersion, presetDefaults.dispersion, 3)

  setNumIfChanged(out, 'specular', values.lighting.specular, presetDefaults.specular, 3)
  setNumIfChanged(out, 'shininess', values.lighting.shininess, presetDefaults.shininess, 1)
  setNumIfChanged(out, 'groove', values.lighting.grooveShadow, presetDefaults.grooveShadow, 3)
  setAngleIfChanged(out, 'lightAngle', values.lighting.lightAngle, presetDefaults.lightAngle)
  setNumIfChanged(out, 'brightness', values.lighting.brightness, presetDefaults.brightness, 3)
  if (values.lighting.tint.toLowerCase() !== presetDefaults.tint.toLowerCase())
    out.set('tint', values.lighting.tint)
  setNumIfChanged(out, 'tintStrength', values.lighting.tintStrength, presetDefaults.tintStrength, 4)
}

function appendOverlayParams(out: URLSearchParams, overlay: GlassOverlaySettings): void {
  if (overlay.style !== DEFAULT_OVERLAY_SETTINGS.style)
    out.set('overlay', overlay.style)
  if (overlay.title !== DEFAULT_OVERLAY_SETTINGS.title)
    out.set('title', overlay.title)
  if (overlay.subtitle !== DEFAULT_OVERLAY_SETTINGS.subtitle)
    out.set('subtitle', overlay.subtitle)
  if (overlay.meta !== DEFAULT_OVERLAY_SETTINGS.meta)
    out.set('meta', overlay.meta)
  if (overlay.footer !== DEFAULT_OVERLAY_SETTINGS.footer)
    out.set('footer', overlay.footer)
  if (overlay.color.toLowerCase() !== DEFAULT_OVERLAY_SETTINGS.color.toLowerCase())
    out.set('overlayColor', overlay.color)
  setNumIfChanged(out, 'overlayOpacity', overlay.opacity, DEFAULT_OVERLAY_SETTINGS.opacity, 3)
  if (overlay.clipToGlass !== DEFAULT_OVERLAY_SETTINGS.clipToGlass)
    out.set('clip', overlay.clipToGlass ? '1' : '0')
}

function appendPaneParams(
  out: URLSearchParams,
  values: GlassControlValues,
  interaction: InteractionState,
): void {
  const pane = values.glassPane
  setNumIfChanged(out, 'paneX', interaction.targetPaneCenter[0], DEFAULT_PANE_CENTER[0], 3)
  setNumIfChanged(out, 'paneY', interaction.targetPaneCenter[1], DEFAULT_PANE_CENTER[1], 3)
  setNumIfChanged(out, 'paneW', pane.width, DEFAULT_GLASS_PANE_SETTINGS.width, 0)
  setNumIfChanged(out, 'paneH', pane.height, DEFAULT_GLASS_PANE_SETTINGS.height, 0)
  setNumIfChanged(out, 'split', interaction.targetSplitPos, DEFAULT_SPLIT_POS, 3)
  setNumIfChanged(out, 'phase', interaction.targetPhaseOffset, 0, 3)
  setNumIfChanged(out, 'thickness', pane.thickness, DEFAULT_GLASS_PANE_SETTINGS.thickness, 2)
  setNumIfChanged(out, 'radius', pane.cornerRadius, DEFAULT_GLASS_PANE_SETTINGS.cornerRadius, 4)
  setNumIfChanged(out, 'bevel', pane.bevel, DEFAULT_GLASS_PANE_SETTINGS.bevel, 4)
  setNumIfChanged(out, 'shadow', pane.shadow, DEFAULT_GLASS_PANE_SETTINGS.shadow, 3)
  if (pane.physics !== DEFAULT_GLASS_PANE_SETTINGS.physics)
    out.set('physics', pane.physics ? '1' : '0')
}

/**
 * Serializes all non-default playground options and glass position into a URL hash query string
 * (without a leading `#`). Returns `""` when every setting matches defaults.
 */
export function serializeHashState(
  values: GlassControlValues,
  interaction: InteractionState,
  samples: readonly SamplePhoto[],
): string {
  const out = new URLSearchParams()

  if (values.preset !== DEFAULT_PRESET_ID)
    out.set('preset', values.preset)
  if (values.source !== 'webpage' && values.source !== 'video')
    out.set('source', values.source)

  const defaultPhotoUrl = samples[0]?.url ?? ''
  if (values.photo && values.photo !== defaultPhotoUrl) {
    const matchedSample = samples.find(s => s.url === values.photo)
    if (matchedSample)
      out.set('photo', matchedSample.id)
    else if (/^https?:\/\//.test(values.photo))
      out.set('photo', values.photo)
  }

  if (values.mode !== 'pane')
    out.set('mode', values.mode)

  const presetDef = getPresetById(values.preset).settings
  appendOpticalParams(out, values, {
    ...presetDef.flutes,
    ...presetDef.optics,
    ...presetDef.lighting,
  })
  appendOverlayParams(out, values.overlay)
  appendPaneParams(out, values, interaction)

  return out.toString()
}

function parseFluteOverrides(params: URLSearchParams): Partial<GlassControlValues['flutes']> | undefined {
  const flutes: Partial<GlassControlValues['flutes']> = {}
  const width = parseFinite(params, 'width')
  if (width !== undefined)
    flutes.width = width
  const profile = params.get('profile')
  if (profile && VALID_PROFILES.has(profile as FluteProfile))
    flutes.profile = profile as FluteProfile
  const angle = parseFinite(params, 'angle')
  if (angle !== undefined)
    flutes.angle = angle
  const refraction = parseFinite(params, 'refraction')
  if (refraction !== undefined)
    flutes.refraction = refraction
  const curvature = parseFinite(params, 'curvature')
  if (curvature !== undefined)
    flutes.curvature = curvature
  const vshift = parseFinite(params, 'vshift')
  if (vshift !== undefined)
    flutes.verticalShift = vshift
  return Object.keys(flutes).length > 0
    ? flutes
    : undefined
}

function parseOpticsAndLightingOverrides(params: URLSearchParams): {
  optics?: Partial<GlassControlValues['optics']>
  lighting?: Partial<GlassControlValues['lighting']>
} {
  const optics: Partial<GlassControlValues['optics']> = {}
  const blur = parseFinite(params, 'blur')
  if (blur !== undefined)
    optics.verticalBlur = blur
  const frost = parseFinite(params, 'frost')
  if (frost !== undefined)
    optics.frost = frost
  const dispersion = parseFinite(params, 'dispersion')
  if (dispersion !== undefined)
    optics.dispersion = dispersion

  const lighting: Partial<GlassControlValues['lighting']> = {}
  const specular = parseFinite(params, 'specular')
  if (specular !== undefined)
    lighting.specular = specular
  const shininess = parseFinite(params, 'shininess')
  if (shininess !== undefined)
    lighting.shininess = shininess
  const groove = parseFinite(params, 'groove')
  if (groove !== undefined)
    lighting.grooveShadow = groove
  const lightAngle = parseFinite(params, 'lightAngle')
  if (lightAngle !== undefined)
    lighting.lightAngle = lightAngle
  const brightness = parseFinite(params, 'brightness')
  if (brightness !== undefined)
    lighting.brightness = brightness
  const tint = params.get('tint')
  if (tint)
    lighting.tint = normalizeColor(tint)
  const tintStrength = parseFinite(params, 'tintStrength')
  if (tintStrength !== undefined)
    lighting.tintStrength = tintStrength

  return {
    optics: Object.keys(optics).length > 0
      ? optics
      : undefined,
    lighting: Object.keys(lighting).length > 0
      ? lighting
      : undefined,
  }
}

function parseOverlayOverrides(params: URLSearchParams): Partial<GlassOverlaySettings> | undefined {
  const overlay: Partial<GlassOverlaySettings> = {}
  const style = params.get('overlay')
  if (style && VALID_OVERLAYS.has(style as OverlayStyle))
    overlay.style = style as OverlayStyle
  for (const key of ['title', 'subtitle', 'meta', 'footer'] as const) {
    const val = params.get(key)
    if (val !== null)
      overlay[key] = val
  }
  const color = params.get('overlayColor')
  if (color)
    overlay.color = normalizeColor(color)
  const opacity = parseFinite(params, 'overlayOpacity')
  if (opacity !== undefined)
    overlay.opacity = opacity
  const clip = parseBool(params, 'clip')
  if (clip !== undefined)
    overlay.clipToGlass = clip
  return Object.keys(overlay).length > 0
    ? overlay
    : undefined
}

function parsePaneSizeOverrides(
  params: URLSearchParams,
  glassPane: Partial<GlassControlValues['glassPane']>,
): Vec2 | undefined {
  const paneW = parseFinite(params, 'paneW')
  const paneH = parseFinite(params, 'paneH')
  if (paneW !== undefined && paneW > 1)
    glassPane.width = Math.round(paneW)
  if (paneH !== undefined && paneH > 1)
    glassPane.height = Math.round(paneH)
  if ((paneW !== undefined && paneW <= 1) || (paneH !== undefined && paneH <= 1)) {
    const wFrac = paneW !== undefined && paneW <= 1
      ? paneW
      : DEFAULT_PANE_HALF_SIZE[0] * 2
    const hFrac = paneH !== undefined && paneH <= 1
      ? paneH
      : DEFAULT_PANE_HALF_SIZE[1] * 2
    return [wFrac * 0.5, hFrac * 0.5]
  }
  return undefined
}

function parsePaneOverrides(params: URLSearchParams): Pick<
  ParsedHashState,
  'glassPane' | 'paneCenter' | 'paneHalfSize' | 'splitPos' | 'phaseOffset'
> {
  const result: Pick<
    ParsedHashState,
    'glassPane' | 'paneCenter' | 'paneHalfSize' | 'splitPos' | 'phaseOffset'
  > = {}
  const glassPane: Partial<GlassControlValues['glassPane']> = {}

  const legacyHalf = parsePaneSizeOverrides(params, glassPane)
  if (legacyHalf)
    result.paneHalfSize = legacyHalf

  const paneX = parseFinite(params, 'paneX')
  const paneY = parseFinite(params, 'paneY')
  if (paneX !== undefined || paneY !== undefined) {
    result.paneCenter = [
      paneX ?? DEFAULT_PANE_CENTER[0],
      paneY ?? DEFAULT_PANE_CENTER[1],
    ]
  }

  const split = parseFinite(params, 'split')
  if (split !== undefined)
    result.splitPos = split
  const phase = parseFinite(params, 'phase')
  if (phase !== undefined)
    result.phaseOffset = phase

  const thickness = parseFinite(params, 'thickness')
  if (thickness !== undefined)
    glassPane.thickness = thickness
  const radius = parseFinite(params, 'radius')
  if (radius !== undefined)
    glassPane.cornerRadius = radius
  const bevel = parseFinite(params, 'bevel')
  if (bevel !== undefined)
    glassPane.bevel = bevel
  const shadow = parseFinite(params, 'shadow')
  if (shadow !== undefined)
    glassPane.shadow = shadow
  const physics = parseBool(params, 'physics')
  if (physics !== undefined)
    glassPane.physics = physics

  if (Object.keys(glassPane).length > 0)
    result.glassPane = glassPane

  return result
}

/**
 * Parses a URL hash (`#preset=...`) or search string (`?preset=...`) into typed option overrides.
 */
export function parseHashState(
  rawQuery: string,
  samples: readonly SamplePhoto[],
): ParsedHashState {
  const cleaned = rawQuery.replace(/^[#?]+/, '')
  if (!cleaned)
    return {}

  const params = new URLSearchParams(cleaned)
  const parsed: ParsedHashState = {}

  const preset = params.get('preset')
  if (preset && isPresetId(preset))
    parsed.preset = preset

  const source = params.get('source')
  if (source && VALID_SOURCES.has(source as SourceKind))
    parsed.source = source as SourceKind

  const photo = params.get('photo')
  if (photo) {
    const sample = samples.find(s => s.id === photo)
    if (sample)
      parsed.photo = sample.url
    else if (/^https?:\/\//.test(photo))
      parsed.photo = photo
  }

  const mode = params.get('mode')
  if (mode && VALID_MODES.has(mode as GlassMode))
    parsed.mode = mode as GlassMode

  parsed.flutes = parseFluteOverrides(params)
  const { optics, lighting } = parseOpticsAndLightingOverrides(params)
  parsed.optics = optics
  parsed.lighting = lighting
  parsed.overlay = parseOverlayOverrides(params)
  Object.assign(parsed, parsePaneOverrides(params))

  if (parseBool(params, 'docs'))
    parsed.docs = true

  return parsed
}

/**
 * Reads the active URL hash (`#...`), falling back to `?search` when hash is empty.
 */
export function readLocationQueryString(loc: Pick<Location, 'hash' | 'search'> = window.location): string {
  const hashBody = loc.hash.replace(/^#/, '')
  if (hashBody)
    return hashBody
  return loc.search.replace(/^\?/, '')
}
