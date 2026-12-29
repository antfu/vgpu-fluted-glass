import { describe, expect, it, vi } from 'vitest'
import { createCanvasSource } from './sources'

describe('glass sources', () => {
  it('wraps any canvas-like target and invokes onTick per frame', () => {
    const fakeCanvas: HTMLCanvasElement = Object.assign(Object.create(null), { width: 640, height: 480 })
    const onTick = vi.fn()
    const onDispose = vi.fn()

    const source = createCanvasSource(fakeCanvas, {
      label: 'test-canvas',
      onTick,
      onDispose,
    })

    expect(source.kind).toBe('live')
    expect(source.getSize()).toEqual([640, 480])
    expect(source.getFrame(1.25)).toBe(fakeCanvas)
    expect(onTick).toHaveBeenCalledWith(1.25)

    source.dispose?.()
    expect(onDispose).toHaveBeenCalledOnce()
  })
})
