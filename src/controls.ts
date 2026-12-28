// @env browser
import type { DialConfig, DialKitController } from 'dialkit/vanilla'
import type { FluteProfile, GlassControlValues, GlassMode, SamplePhoto } from './types'
import { createDialKit, createDialRoot } from 'dialkit/vanilla'
import 'dialkit/vanilla/styles.css'

export interface ControlsCallbacks {
  onPhotoChange: (url: string) => void
  onPaneSizeChange: (width: number, height: number) => void
  onAction: (action: 'uploadPhoto' | 'exportPng' | 'resetGlass') => void
}

export interface PlaygroundControls {
  getValues: () => GlassControlValues
  syncPaneSize: (width: number, height: number) => void
  setPhotoValue: (url: string) => void
  setMode: (mode: GlassMode) => void
  destroy: () => void
}

function asGlassMode(value: string): GlassMode {
  if (value === 'pane' || value === 'split-h' || value === 'split-v' || value === 'full')
    return value
  return 'pane'
}

function asFluteProfile(value: string): FluteProfile {
  if (value === 'cylinder' || value === 'wave' || value === 'prism' || value === 'convex')
    return value
  return 'cylinder'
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
  const photoOptions = samples.map(sample => ({
    value: sample.url,
    label: sample.label,
  }))

  const config = {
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
    flutes: {
      count: [54, 10, 140, 1] as [number, number, number, number],
      profile: {
        type: 'select' as const,
        default: 'cylinder',
        options: [
          { value: 'cylinder', label: 'Reeded Cylinder' },
          { value: 'wave', label: 'Soft Ripple' },
          { value: 'prism', label: 'Sharp Prism' },
          { value: 'convex', label: 'Convex Lens' },
        ],
      },
      angle: { type: 'angle' as const, default: 0 },
      refraction: [0.084, 0, 0.22, 0.002] as [number, number, number, number],
      curvature: [0.5, 0, 1, 0.01] as [number, number, number, number],
      verticalShift: [0.004, -0.06, 0.06, 0.002] as [number, number, number, number],
    },
    optics: {
      verticalBlur: [0.018, 0, 0.1, 0.001] as [number, number, number, number],
      frost: [0.0008, 0, 0.02, 0.0004] as [number, number, number, number],
      dispersion: [0.1, 0, 0.45, 0.01] as [number, number, number, number],
    },
    lighting: {
      _collapsed: true,
      specular: [0.22, 0, 0.8, 0.01] as [number, number, number, number],
      shininess: [38, 4, 120, 1] as [number, number, number, number],
      grooveShadow: [0.38, 0, 1, 0.01] as [number, number, number, number],
      lightAngle: { type: 'angle' as const, default: -37 },
      brightness: [1.03, 0.75, 1.35, 0.01] as [number, number, number, number],
      tint: { type: 'color' as const, default: '#f2fcff', allowGradient: false },
      tintStrength: [0.03, 0, 0.35, 0.005] as [number, number, number, number],
    },
    glassPane: {
      _collapsed: true,
      width: [0.86, 0.16, 0.98, 0.01] as [number, number, number, number],
      height: [0.56, 0.16, 0.98, 0.01] as [number, number, number, number],
      cornerRadius: [0.025, 0, 0.15, 0.002] as [number, number, number, number],
      bevel: [0.022, 0, 0.08, 0.001] as [number, number, number, number],
      shadow: [0.48, 0, 1, 0.02] as [number, number, number, number],
      physics: true,
    },
    uploadPhoto: { type: 'action' as const, label: 'Upload Photo…' },
    exportPng: { type: 'action' as const, label: 'Export PNG' },
    resetGlass: { type: 'action' as const, label: 'Reset Position' },
  } satisfies DialConfig

  const dial: DialKitController<typeof config> = createDialKit('Fluted Glass', config, {
    id: 'vgpu-fluted-glass',
    persist: true,
    onAction: (path) => {
      if (path === 'uploadPhoto' || path === 'exportPng' || path === 'resetGlass')
        callbacks.onAction(path)
    },
  })

  let lastPhotoUrl = ''
  let lastWidth = config.glassPane.width[0]
  let lastHeight = config.glassPane.height[0]
  let suppressSizeCallback = false

  function readNormalized(): GlassControlValues {
    const raw = dial.values
    return {
      photo: raw.photo || defaultPhoto,
      mode: asGlassMode(raw.mode),
      flutes: {
        count: raw.flutes.count,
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
        cornerRadius: raw.glassPane.cornerRadius,
        bevel: raw.glassPane.bevel,
        shadow: raw.glassPane.shadow,
        physics: raw.glassPane.physics,
      },
    }
  }

  let cached = readNormalized()

  const unsubscribe = dial.subscribe(() => {
    cached = readNormalized()

    if (cached.photo && cached.photo !== lastPhotoUrl) {
      lastPhotoUrl = cached.photo
      callbacks.onPhotoChange(cached.photo)
    }

    if (!suppressSizeCallback && (cached.glassPane.width !== lastWidth || cached.glassPane.height !== lastHeight)) {
      lastWidth = cached.glassPane.width
      lastHeight = cached.glassPane.height
      callbacks.onPaneSizeChange(lastWidth, lastHeight)
    }
  })

  function syncPaneSize(width: number, height: number): void {
    const roundedW = Math.round(width * 100) / 100
    const roundedH = Math.round(height * 100) / 100
    if (roundedW === lastWidth && roundedH === lastHeight)
      return
    suppressSizeCallback = true
    lastWidth = roundedW
    lastHeight = roundedH
    dial.setValue('glassPane.width', roundedW)
    dial.setValue('glassPane.height', roundedH)
    suppressSizeCallback = false
  }

  function setPhotoValue(url: string): void {
    lastPhotoUrl = url
    dial.setValue('photo', url)
  }

  function setMode(mode: GlassMode): void {
    dial.setValue('mode', mode)
  }

  function destroy(): void {
    unsubscribe()
    dial.destroy()
    root.destroy()
  }

  return {
    getValues: () => cached,
    syncPaneSize,
    setPhotoValue,
    setMode,
    destroy,
  }
}
