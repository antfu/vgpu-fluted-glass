import type { GlassMode, InteractionState, ResizeHandle, Vec2 } from './types'
import {
  DEFAULT_PANE_CENTER,
  DEFAULT_PANE_HALF_SIZE,
  DEFAULT_SPLIT_POS,
  EDGE_HIT_THRESHOLD,
  MAX_PANE_HALF_SIZE,
  MIN_PANE_HALF_SIZE,
  POINTER_SMOOTHING,
  SPLIT_HIT_THRESHOLD,
  SPRING_STIFFNESS,
  VELOCITY_DECAY,
} from './constants'

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function createInitialInteractionState(): InteractionState {
  return {
    paneCenter: [...DEFAULT_PANE_CENTER],
    targetPaneCenter: [...DEFAULT_PANE_CENTER],
    paneHalfSize: [...DEFAULT_PANE_HALF_SIZE],
    targetPaneHalfSize: [...DEFAULT_PANE_HALF_SIZE],
    splitPos: DEFAULT_SPLIT_POS,
    targetSplitPos: DEFAULT_SPLIT_POS,
    phaseOffset: 0,
    targetPhaseOffset: 0,
    velocity: [0, 0],
    pointerUv: [0.5, 0.5],
    targetPointerUv: [0.5, 0.5],
    activeHandle: null,
    isDragging: false,
  }
}

export function clampPaneBounds(center: Vec2, halfSize: Vec2): { center: Vec2, halfSize: Vec2 } {
  const hw = clamp(halfSize[0], MIN_PANE_HALF_SIZE, MAX_PANE_HALF_SIZE)
  const hh = clamp(halfSize[1], MIN_PANE_HALF_SIZE, MAX_PANE_HALF_SIZE)
  const cx = clamp(center[0], hw * 0.35, 1 - hw * 0.35)
  const cy = clamp(center[1], hh * 0.35, 1 - hh * 0.35)
  return {
    center: [cx, cy],
    halfSize: [hw, hh],
  }
}

function hitTestPaneEdges(uv: Vec2, state: InteractionState, aspect: number): ResizeHandle | null {
  const [cx, cy] = state.paneCenter
  const [hw, hh] = state.paneHalfSize
  const left = cx - hw
  const right = cx + hw
  const top = cy - hh
  const bottom = cy + hh

  const threshX = EDGE_HIT_THRESHOLD / Math.max(aspect, 0.5)
  const threshY = EDGE_HIT_THRESHOLD

  const inY = uv[1] >= top - threshY && uv[1] <= bottom + threshY
  const inX = uv[0] >= left - threshX && uv[0] <= right + threshX
  const nearLeft = inY && Math.abs(uv[0] - left) <= threshX
  const nearRight = inY && Math.abs(uv[0] - right) <= threshX
  const nearTop = inX && Math.abs(uv[1] - top) <= threshY
  const nearBottom = inX && Math.abs(uv[1] - bottom) <= threshY

  const vertical = nearTop
    ? 'n'
    : nearBottom ? 's' : ''
  const horizontal = nearLeft
    ? 'w'
    : nearRight ? 'e' : ''
  const edge = `${vertical}${horizontal}`
  if (edge)
    return edge as ResizeHandle

  return uv[0] >= left && uv[0] <= right && uv[1] >= top && uv[1] <= bottom
    ? 'move'
    : null
}

export function hitTestGlass(
  uv: Vec2,
  mode: GlassMode,
  state: InteractionState,
  aspect: number,
): ResizeHandle | null {
  if (mode === 'full')
    return 'phase'

  if (mode === 'split-h' || mode === 'split-v') {
    const coord = mode === 'split-h'
      ? uv[1]
      : uv[0]
    const nearLine = Math.abs(coord - state.splitPos) <= SPLIT_HIT_THRESHOLD
    return nearLine || coord >= state.splitPos
      ? 'split'
      : null
  }

  return hitTestPaneEdges(uv, state, aspect)
}

export function cursorForHandle(handle: ResizeHandle | null, mode: GlassMode, isDragging: boolean): string {
  if (!handle)
    return 'default'
  if (handle === 'move' || handle === 'phase')
    return isDragging ? 'grabbing' : 'grab'
  if (handle === 'split') {
    return mode === 'split-h'
      ? 'ns-resize'
      : 'ew-resize'
  }
  if (handle === 'n' || handle === 's')
    return 'ns-resize'
  if (handle === 'e' || handle === 'w')
    return 'ew-resize'
  if (handle === 'nw' || handle === 'se')
    return 'nwse-resize'
  return 'nesw-resize'
}

export function stepInteractionPhysics(
  state: InteractionState,
  dtSeconds: number,
  enablePhysics: boolean,
): void {
  const dt = clamp(dtSeconds, 0.001, 0.05)

  if (!enablePhysics) {
    state.paneCenter[0] = state.targetPaneCenter[0]
    state.paneCenter[1] = state.targetPaneCenter[1]
    state.paneHalfSize[0] = state.targetPaneHalfSize[0]
    state.paneHalfSize[1] = state.targetPaneHalfSize[1]
    state.splitPos = state.targetSplitPos
    state.phaseOffset = state.targetPhaseOffset
    state.pointerUv[0] = state.targetPointerUv[0]
    state.pointerUv[1] = state.targetPointerUv[1]
    state.velocity[0] = 0
    state.velocity[1] = 0
    return
  }

  const alpha = 1 - Math.exp(-SPRING_STIFFNESS * dt)
  const prevX = state.paneCenter[0]
  const prevY = state.paneCenter[1]
  const prevSplit = state.splitPos
  const prevPhase = state.phaseOffset

  state.paneCenter[0] += (state.targetPaneCenter[0] - state.paneCenter[0]) * alpha
  state.paneCenter[1] += (state.targetPaneCenter[1] - state.paneCenter[1]) * alpha
  state.paneHalfSize[0] += (state.targetPaneHalfSize[0] - state.paneHalfSize[0]) * alpha
  state.paneHalfSize[1] += (state.targetPaneHalfSize[1] - state.paneHalfSize[1]) * alpha
  state.splitPos += (state.targetSplitPos - state.splitPos) * alpha
  state.phaseOffset += (state.targetPhaseOffset - state.phaseOffset) * alpha

  const ptrAlpha = 1 - Math.exp(-POINTER_SMOOTHING * dt)
  state.pointerUv[0] += (state.targetPointerUv[0] - state.pointerUv[0]) * ptrAlpha
  state.pointerUv[1] += (state.targetPointerUv[1] - state.pointerUv[1]) * ptrAlpha

  const instVx = (state.paneCenter[0] - prevX) / dt + (state.phaseOffset - prevPhase) * 0.08 / dt
  const instVy = (state.paneCenter[1] - prevY) / dt + (state.splitPos - prevSplit) / dt

  const velAlpha = 1 - Math.exp(-VELOCITY_DECAY * dt)
  state.velocity[0] += (clamp(instVx * 0.35, -0.4, 0.4) - state.velocity[0]) * velAlpha
  state.velocity[1] += (clamp(instVy * 0.35, -0.4, 0.4) - state.velocity[1]) * velAlpha
}
