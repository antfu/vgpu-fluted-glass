export type GlassMode = 'pane' | 'split-h' | 'split-v' | 'full'

export type FluteProfile = 'cylinder' | 'wave' | 'prism' | 'convex'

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

export interface GlassControlValues {
  photo: string
  mode: GlassMode
  flutes: {
    count: number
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
  glassPane: {
    width: number
    height: number
    cornerRadius: number
    bevel: number
    shadow: number
    physics: boolean
  }
}

export interface GlassUniformParams extends Record<string, unknown> {
  photoSize: Vec2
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
  shadowStrength: number
  fluteCount: number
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
}
