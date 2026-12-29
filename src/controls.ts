// @env browser
import type { DialConfig, DialKitController } from 'dialkit/vanilla'
import type { ParsedHashState } from './hash-state'
import type {
  FluteProfile,
  GlassControlValues,
  GlassMode,
  OverlayStyle,
  PresetId,
  SamplePhoto,
  SourceKind,
} from './types'
import { createDialKit, createDialRoot } from 'dialkit/vanilla'
import { DEFAULT_PRESET_ID, getPresetById, GLASS_PRESETS, isPresetId } from './presets'
import 'dialkit/vanilla/styles.css'

export interface ControlsCallbacks {
  onSourceChange: (source: SourceKind) => void
  onPhotoChange: (url: string) => void
  onPresetChange: (presetId: PresetId) => void
  onPaneSizeChange: (width: number, height: number) => void
  onChange?: (values: GlassControlValues) => void
  onAction: (action: 'uploadMedia' | 'exportPng' | 'resetGlass') => void
}

export interface PlaygroundControls {
  getValues: () => GlassControlValues
  getRootElement: () => HTMLElement
  applyPreset: (presetId: PresetId) => void
  applyHashState: (parsed: ParsedHashState) => void
  syncPaneSize: (width: number, height: number) => void
  setPhotoValue: (url: string) => void
  setSourceKind: (source: SourceKind) => void
  setMode: (mode: GlassMode) => void
  setOverlayStyle: (style: OverlayStyle) => void
  destroy: () => void
}

function asGlassMode(value: string): GlassMode {
  if (value === 'pane' || value === 'split-h' || value === 'split-v' || value === 'full')
    return value
  return 'pane'
}

function asFluteProfile(value: string): FluteProfile {
  if (
    value === 'cylinder'
    || value === 'wave'
    || value === 'prism'
    || value === 'convex'
    || value === 'hammered'
    || value === 'pyramid'
    || value === 'liquid'
  ) {
    return value
  }
  return 'cylinder'
}

function asSourceKind(value: string): SourceKind {
  if (value === 'photo' || value === 'canvas' || value === 'dom' || value === 'webpage' || value === 'video')
    return value
  return 'photo'
}

function asOverlayStyle(value: string): OverlayStyle {
  if (value === 'none' || value === 'editorial' || value === 'minimal' || value === 'badge')
    return value
  return 'none'
}

export function createPlaygroundControls(
  samples: readonly SamplePhoto[],
  callbacks: ControlsCallbacks,
): PlaygroundControls {
  const root = createDialRoot({
    position: 'top-right',
    theme: 'dark',
    defaultOpen: true,
    productionEnabled: true,
  })

  const defaultPhoto = samples[0]?.url ?? ''
  const defaultPreset = getPresetById(DEFAULT_PRESET_ID)

  const photoOptions = samples.map(sample => ({
    value: sample.url,
    label: sample.label,
  }))

  const presetOptions = GLASS_PRESETS.map(preset => ({
    value: preset.id,
    label: preset.label,
  }))

  const config = {
    preset: {
      type: 'select' as const,
      default: DEFAULT_PRESET_ID,
      options: presetOptions,
    },
    source: {
      type: 'select' as const,
      default: 'webpage',
      options: [
        { value: 'photo', label: 'Photo (Unsplash / File)' },
        { value: 'canvas', label: 'Live Canvas Underneath' },
        { value: 'dom', label: 'Interactive DOM-in-Canvas' },
        { value: 'webpage', label: 'Whole Webpage' },
      ],
    },
    photo: {
      type: 'image' as const,
      default: defaultPhoto,
      options: photoOptions,
    },
    mode: {
      type: 'select' as const,
      default: 'pane',
      options: [
        { value: 'pane', label: 'Draggable Pane' },
        { value: 'split-h', label: 'Horizontal Split' },
        { value: 'split-v', label: 'Vertical Split' },
        { value: 'full', label: 'Full Frame' },
      ],
    },
    overlay: {
      _collapsed: true,
      style: {
        type: 'select' as const,
        default: 'editorial',
        options: [
          { value: 'none', label: 'None' },
          { value: 'editorial', label: 'Editorial Poster' },
          { value: 'minimal', label: 'Minimal Center' },
          { value: 'badge', label: 'Glass Placard' },
        ],
      },
      title: { type: 'text' as const, default: 'Summer Light', placeholder: 'Headline…' },
      subtitle: { type: 'text' as const, default: 'Slow days, brighter tomorrows', placeholder: 'Subtitle…' },
      meta: { type: 'text' as const, default: 'No. 08', placeholder: 'Issue / meta…' },
      footer: { type: 'text' as const, default: 'The same sunshine, a brighter season', placeholder: 'Footer note…' },
      color: { type: 'color' as const, default: '#ffffff', allowGradient: false },
      opacity: [0.94, 0, 1, 0.02] as [number, number, number, number],
      clipToGlass: true,
    },
    flutes: {
      width: [
        defaultPreset.settings.flutes.width,
        4,
        80,
        1,
      ] as [number, number, number, number],
      profile: {
        type: 'select' as const,
        default: defaultPreset.settings.flutes.profile,
        options: [
          { value: 'cylinder', label: 'Reeded Cylinder' },
          { value: 'wave', label: 'Soft Ripple' },
          { value: 'prism', label: 'Sharp Prism' },
          { value: 'convex', label: 'Convex Lens' },
          { value: 'hammered', label: 'Hammered Cellular' },
          { value: 'pyramid', label: 'Pyramid Grid' },
          { value: 'liquid', label: 'Liquid Glass' },
        ],
      },
      angle: { type: 'angle' as const, default: defaultPreset.settings.flutes.angle },
      refraction: [
        defaultPreset.settings.flutes.refraction,
        0,
        0.22,
        0.002,
      ] as [number, number, number, number],
      curvature: [
        defaultPreset.settings.flutes.curvature,
        0,
        1,
        0.01,
      ] as [number, number, number, number],
      verticalShift: [
        defaultPreset.settings.flutes.verticalShift,
        -0.06,
        0.06,
        0.002,
      ] as [number, number, number, number],
    },
    optics: {
      verticalBlur: [
        defaultPreset.settings.optics.verticalBlur,
        0,
        0.1,
        0.001,
      ] as [number, number, number, number],
      frost: [
        defaultPreset.settings.optics.frost,
        0,
        0.02,
        0.0004,
      ] as [number, number, number, number],
      dispersion: [
        defaultPreset.settings.optics.dispersion,
        0,
        0.45,
        0.01,
      ] as [number, number, number, number],
    },
    lighting: {
      _collapsed: true,
      specular: [
        defaultPreset.settings.lighting.specular,
        0,
        0.8,
        0.01,
      ] as [number, number, number, number],
      shininess: [
        defaultPreset.settings.lighting.shininess,
        4,
        120,
        1,
      ] as [number, number, number, number],
      grooveShadow: [
        defaultPreset.settings.lighting.grooveShadow,
        0,
        1,
        0.01,
      ] as [number, number, number, number],
      lightAngle: { type: 'angle' as const, default: defaultPreset.settings.lighting.lightAngle },
      brightness: [
        defaultPreset.settings.lighting.brightness,
        0.75,
        1.35,
        0.01,
      ] as [number, number, number, number],
      tint: { type: 'color' as const, default: defaultPreset.settings.lighting.tint, allowGradient: false },
      tintStrength: [
        defaultPreset.settings.lighting.tintStrength,
        0,
        0.35,
        0.005,
      ] as [number, number, number, number],
    },
    glassPane: {
      _collapsed: true,
      thickness: [1.35, 0.2, 3.0, 0.05] as [number, number, number, number],
      width: [420, 80, 1600, 1] as [number, number, number, number],
      height: [440, 80, 1200, 1] as [number, number, number, number],
      cornerRadius: [0.025, 0, 0.15, 0.002] as [number, number, number, number],
      bevel: [0.022, 0, 0.08, 0.001] as [number, number, number, number],
      shadow: [0.48, 0, 1, 0.02] as [number, number, number, number],
      physics: true,
    },
    uploadMedia: { type: 'action' as const, label: 'Upload Photo / Video…' },
    exportPng: { type: 'action' as const, label: 'Export PNG' },
    resetGlass: { type: 'action' as const, label: 'Reset Position' },
  } satisfies DialConfig

  const dial: DialKitController<typeof config> = createDialKit('Fluted Glass', config, {
    id: 'vgpu-fluted-glass-v3',
    persist: true,
    onAction: (path) => {
      if (path === 'uploadMedia' || path === 'exportPng' || path === 'resetGlass')
        callbacks.onAction(path)
    },
  })

  let lastPreset: PresetId = DEFAULT_PRESET_ID
  let lastSource: SourceKind = 'photo'
  let lastPhotoUrl = ''
  let lastWidth = config.glassPane.width[0]
  let lastHeight = config.glassPane.height[0]
  let suppressPresetSync = false
  let suppressSizeCallback = false

  function readNormalized(): GlassControlValues {
    const raw = dial.values
    const preset: PresetId = isPresetId(raw.preset)
      ? raw.preset
      : DEFAULT_PRESET_ID
    return {
      preset,
      source: asSourceKind(raw.source),
      photo: raw.photo || defaultPhoto,
      mode: asGlassMode(raw.mode),
      overlay: {
        style: asOverlayStyle(raw.overlay.style),
        title: raw.overlay.title,
        subtitle: raw.overlay.subtitle,
        meta: raw.overlay.meta,
        footer: raw.overlay.footer,
        color: raw.overlay.color,
        opacity: raw.overlay.opacity,
        clipToGlass: raw.overlay.clipToGlass,
      },
      flutes: {
        width: raw.flutes.width,
        profile: asFluteProfile(raw.flutes.profile),
        angle: raw.flutes.angle,
        refraction: raw.flutes.refraction,
        curvature: raw.flutes.curvature,
        verticalShift: raw.flutes.verticalShift,
      },
      optics: {
        verticalBlur: raw.optics.verticalBlur,
        frost: raw.optics.frost,
        dispersion: raw.optics.dispersion,
      },
      lighting: {
        specular: raw.lighting.specular,
        shininess: raw.lighting.shininess,
        grooveShadow: raw.lighting.grooveShadow,
        lightAngle: raw.lighting.lightAngle,
        brightness: raw.lighting.brightness,
        tint: raw.lighting.tint,
        tintStrength: raw.lighting.tintStrength,
      },
      glassPane: {
        width: raw.glassPane.width,
        height: raw.glassPane.height,
        thickness: raw.glassPane.thickness,
        cornerRadius: raw.glassPane.cornerRadius,
        bevel: raw.glassPane.bevel,
        shadow: raw.glassPane.shadow,
        physics: raw.glassPane.physics,
      },
    }
  }

  let cached = readNormalized()
  lastPreset = cached.preset
  lastSource = cached.source
  lastPhotoUrl = cached.photo

  function applyPreset(presetId: PresetId): void {
    const preset = getPresetById(presetId)
    suppressPresetSync = true
    lastPreset = preset.id
    dial.setValues({
      preset: preset.id,
      flutes: { ...preset.settings.flutes },
      optics: { ...preset.settings.optics },
      lighting: { ...preset.settings.lighting },
    })
    suppressPresetSync = false
    cached = readNormalized()
    callbacks.onPresetChange(preset.id)
    callbacks.onChange?.(cached)
  }

  function applyHashState(parsed: ParsedHashState): void {
    const targetPreset = getPresetById(parsed.preset ?? cached.preset)
    suppressPresetSync = true
    suppressSizeCallback = true

    const patch: Record<string, unknown> = {}
    if (parsed.preset) {
      lastPreset = targetPreset.id
      patch.preset = targetPreset.id
      patch.flutes = {
        ...targetPreset.settings.flutes,
        ...parsed.flutes,
      }
      patch.optics = {
        ...targetPreset.settings.optics,
        ...parsed.optics,
      }
      patch.lighting = {
        ...targetPreset.settings.lighting,
        ...parsed.lighting,
      }
    }
    else {
      if (parsed.flutes) {
        patch.flutes = {
          ...cached.flutes,
          ...parsed.flutes,
        }
      }
      if (parsed.optics) {
        patch.optics = {
          ...cached.optics,
          ...parsed.optics,
        }
      }
      if (parsed.lighting) {
        patch.lighting = {
          ...cached.lighting,
          ...parsed.lighting,
        }
      }
    }

    if (parsed.mode)
      patch.mode = parsed.mode
    if (parsed.source) {
      lastSource = parsed.source
      patch.source = parsed.source
    }
    if (parsed.photo) {
      lastPhotoUrl = parsed.photo
      patch.photo = parsed.photo
    }
    if (parsed.overlay) {
      patch.overlay = {
        ...cached.overlay,
        ...parsed.overlay,
      }
    }
    if (parsed.glassPane) {
      const nextPane = {
        ...cached.glassPane,
        ...parsed.glassPane,
      }
      lastWidth = nextPane.width
      lastHeight = nextPane.height
      patch.glassPane = nextPane
    }

    if (Object.keys(patch).length > 0)
      dial.setValues(patch)

    suppressSizeCallback = false
    suppressPresetSync = false
    cached = readNormalized()
    if (parsed.preset)
      callbacks.onPresetChange(targetPreset.id)
  }

  const unsubscribe = dial.subscribe(() => {
    cached = readNormalized()

    if (!suppressPresetSync && cached.preset !== lastPreset) {
      applyPreset(cached.preset)
      return
    }

    if (cached.source !== lastSource) {
      lastSource = cached.source
      callbacks.onSourceChange(cached.source)
    }

    if (cached.photo && cached.photo !== lastPhotoUrl) {
      lastPhotoUrl = cached.photo
      callbacks.onPhotoChange(cached.photo)
    }

    if (!suppressSizeCallback && (cached.glassPane.width !== lastWidth || cached.glassPane.height !== lastHeight)) {
      lastWidth = cached.glassPane.width
      lastHeight = cached.glassPane.height
      callbacks.onPaneSizeChange(lastWidth, lastHeight)
    }

    if (!suppressPresetSync)
      callbacks.onChange?.(cached)
  }, false)

  function syncPaneSize(width: number, height: number): void {
    const roundedW = Math.max(80, Math.min(1600, Math.round(width)))
    const roundedH = Math.max(80, Math.min(1200, Math.round(height)))
    if (roundedW === lastWidth && roundedH === lastHeight)
      return
    suppressSizeCallback = true
    lastWidth = roundedW
    lastHeight = roundedH
    dial.setValue('glassPane.width', roundedW)
    dial.setValue('glassPane.height', roundedH)
    suppressSizeCallback = false
    cached = readNormalized()
  }

  function setPhotoValue(url: string): void {
    lastPhotoUrl = url
    dial.setValue('photo', url)
    cached = readNormalized()
    callbacks.onChange?.(cached)
  }

  function setSourceKind(source: SourceKind): void {
    if (source === 'video') {
      lastSource = 'video'
      return
    }
    lastSource = source
    dial.setValue('source', source)
    cached = readNormalized()
    callbacks.onSourceChange(source)
    callbacks.onChange?.(cached)
  }

  function setMode(mode: GlassMode): void {
    dial.setValue('mode', mode)
  }

  function setOverlayStyle(style: OverlayStyle): void {
    dial.setValue('overlay.style', style)
  }

  function destroy(): void {
    unsubscribe()
    dial.destroy()
    root.destroy()
  }

  return {
    getValues: () => cached,
    getRootElement: () => root.element,
    applyPreset,
    applyHashState,
    syncPaneSize,
    setPhotoValue,
    setSourceKind,
    setMode,
    setOverlayStyle,
    destroy,
  }
}
