import type { FluteProfile, GlassMode, Vec2 } from './types'

export const GLASS_MODE_INDEX: Record<GlassMode, number> = {
  'pane': 0,
  'split-h': 1,
  'split-v': 2,
  'full': 3,
}

export const FLUTE_PROFILE_INDEX: Record<FluteProfile, number> = {
  cylinder: 0,
  wave: 1,
  prism: 2,
  convex: 3,
  hammered: 4,
  pyramid: 5,
  liquid: 6,
}

export const DEFAULT_PANE_CENTER: Vec2 = [0.5, 0.66]
export const DEFAULT_PANE_HALF_SIZE: Vec2 = [0.43, 0.28]
export const DEFAULT_SPLIT_POS = 0.46

export const MIN_PANE_HALF_SIZE = 0.08
export const MAX_PANE_HALF_SIZE = 0.49
export const EDGE_HIT_THRESHOLD = 0.026
export const SPLIT_HIT_THRESHOLD = 0.04

export const SPRING_STIFFNESS = 18
export const VELOCITY_DECAY = 10
export const POINTER_SMOOTHING = 12
