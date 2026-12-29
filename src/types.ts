export type GlassMode = 'pane' | 'split-h' | 'split-v' | 'full'

export type FluteProfile = 'cylinder' | 'wave' | 'prism' | 'convex' | 'hammered' | 'pyramid' | 'liquid'

export type SourceKind = 'photo' | 'canvas' | 'dom' | 'webpage' | 'video'

export type OverlayStyle = 'none' | 'editorial' | 'minimal' | 'badge'

export type PresetId
  = | 'summer-light'
    | 'hammered-pebble'
    | 'pyramid-checker'
    | 'liquid-glass'
    | 'frosted-reed'
    | 'crystal-prism'
    | 'silk-ripple'
    | 'macro-lens'
    | 'diagonal-pleats'

export type ResizeHandle
  = | 'move'
    | 'n'
    | 's'
    | 'e'
    | 'w'
    | 'nw'
    | 'ne'
    | 'sw'
    | 'se'
    | 'split'
    | 'phase'

export type Vec2 = [number, number]
export type Vec3 = [number, number, number]

export interface SamplePhoto {
  id: string
  label: string
  url: string
  thumbnailUrl: string
  photographer: string
  unsplashUrl: string
}

export type GlassSourceDrawable
  = | HTMLCanvasElement
    | OffscreenCanvas
    | HTMLImageElement
    | HTMLVideoElement
    | ImageBitmap

export interface GlassSource {
  readonly kind: 'static' | 'live'
  readonly label: string
  getSize: () => Vec2
  /**
   * Returns a drawable frame when the GPU texture should be uploaded,
   * or `null` when nothing changed (or the source is not ready yet).
   */
  getFrame: (timeSeconds: number) => GlassSourceDrawable | null
  dispose?: () => void
}

export interface InteractionState {
  paneCenter: Vec2
  targetPaneCenter: Vec2
  paneHalfSize: Vec2
  targetPaneHalfSize: Vec2
  splitPos: number
  targetSplitPos: number
  phaseOffset: number
  targetPhaseOffset: number
  velocity: Vec2
  pointerUv: Vec2
  targetPointerUv: Vec2
  activeHandle: ResizeHandle | null
  isDragging: boolean
}

export interface GlassOpticalSettings {
  flutes: {
    /** Physical width of each individual flute in CSS pixels. */
    width: number
    profile: FluteProfile
    angle: number
    refraction: number
    curvature: number
    verticalShift: number
  }
  optics: {
    verticalBlur: number
    frost: number
    dispersion: number
  }
  lighting: {
    specular: number
    shininess: number
    grooveShadow: number
    lightAngle: number
    brightness: number
    tint: string
    tintStrength: number
  }
}

export interface GlassOverlaySettings {
  style: OverlayStyle
  title: string
  subtitle: string
  meta: string
  footer: string
  color: string
  opacity: number
  clipToGlass: boolean
}

export interface GlassPreset {
  id: PresetId
  label: string
  description: string
  settings: GlassOpticalSettings
}

export interface GlassControlValues extends GlassOpticalSettings {
  preset: PresetId
  source: SourceKind
  photo: string
  mode: GlassMode
  overlay: GlassOverlaySettings
  glassPane: {
    width: number
    height: number
    thickness: number
    cornerRadius: number
    bevel: number
    shadow: number
    physics: boolean
  }
}

export interface GlassUniformParams extends Record<string, unknown> {
  photoSize: Vec2
  canvasSize: Vec2
  paneCenter: Vec2
  paneHalfSize: Vec2
  dragVelocity: Vec2
  pointerUv: Vec2
  tintColor: Vec3
  tintStrength: number
  mode: number
  splitPos: number
  cornerRadius: number
  bevelWidth: number
  thickness: number
  shadowStrength: number
  fluteWidth: number
  fluteAngle: number
  fluteProfile: number
  refraction: number
  curvature: number
  verticalBlur: number
  frost: number
  dispersion: number
  specular: number
  shininess: number
  grooveShadow: number
  lightAngle: number
  phaseOffset: number
  verticalShift: number
  glassBrightness: number
  transparentBg: number
}
