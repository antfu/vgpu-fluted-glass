import { describe, expect, it } from 'vitest'
import {
  clampPaneBounds,
  createInitialInteractionState,
  cursorForHandle,
  hitTestGlass,
  stepInteractionPhysics,
} from './physics'

describe('glass interaction physics & hit testing', () => {
  it('detects interior move, corners, and edges in pane mode', () => {
    const state = createInitialInteractionState()
    state.paneCenter = [0.5, 0.5]
    state.paneHalfSize = [0.3, 0.25]

    expect(hitTestGlass([0.5, 0.5], 'pane', state, 1)).toBe('move')
    expect(hitTestGlass([0.2, 0.25], 'pane', state, 1)).toBe('nw')
    expect(hitTestGlass([0.8, 0.75], 'pane', state, 1)).toBe('se')
    expect(hitTestGlass([0.5, 0.25], 'pane', state, 1)).toBe('n')
    expect(hitTestGlass([0.05, 0.05], 'pane', state, 1)).toBeNull()
  })

  it('detects split and full mode handles', () => {
    const state = createInitialInteractionState()
    state.splitPos = 0.5

    expect(hitTestGlass([0.5, 0.5], 'split-h', state, 1)).toBe('split')
    expect(hitTestGlass([0.5, 0.2], 'split-h', state, 1)).toBeNull()
    expect(hitTestGlass([0.1, 0.1], 'full', state, 1)).toBe('phase')
  })

  it('clamps pane bounds within safe viewport limits', () => {
    const clamped = clampPaneBounds([-1, 5], [0.01, 2])
    expect(clamped.halfSize[0]).toBeGreaterThanOrEqual(0.08)
    expect(clamped.halfSize[1]).toBeLessThanOrEqual(0.49)
    expect(clamped.center[0]).toBeGreaterThan(0)
    expect(clamped.center[1]).toBeLessThan(1)
  })

  it('interpolates smoothly toward targets and tracks velocity when physics is enabled', () => {
    const state = createInitialInteractionState()
    state.targetPaneCenter = [0.7, 0.4]

    stepInteractionPhysics(state, 0.016, true)
    expect(state.paneCenter[0]).toBeGreaterThan(0.5)
    expect(state.paneCenter[0]).toBeLessThan(0.7)
    expect(state.velocity[0]).toBeGreaterThan(0)

    stepInteractionPhysics(state, 0.016, false)
    expect(state.paneCenter).toEqual([0.7, 0.4])
    expect(state.velocity).toEqual([0, 0])
  })

  it('returns appropriate cursors for handles', () => {
    expect(cursorForHandle('move', 'pane', false)).toBe('grab')
    expect(cursorForHandle('move', 'pane', true)).toBe('grabbing')
    expect(cursorForHandle('split', 'split-h', false)).toBe('ns-resize')
    expect(cursorForHandle('split', 'split-v', false)).toBe('ew-resize')
    expect(cursorForHandle('nw', 'pane', false)).toBe('nwse-resize')
  })
})
