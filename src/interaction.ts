// @env browser
import type { GlassControlValues, InteractionState, ResizeHandle, Vec2 } from './types'
import {
  DEFAULT_PANE_CENTER,
  DEFAULT_PANE_HALF_SIZE,
  DEFAULT_SPLIT_POS,
  MAX_PANE_HALF_SIZE,
  MIN_PANE_HALF_SIZE,
} from './constants'
import { clamp, clampPaneBounds, cursorForHandle, hitTestGlass } from './physics'

export interface InteractionBindings {
  canvas: HTMLCanvasElement
  dropOverlay: HTMLElement
  state: InteractionState
  getControls: () => GlassControlValues
  getPhotoSize: () => Vec2
  onPaneResizeCommit: (width: number, height: number) => void
  onImageFile: (file: File) => void
}

interface DragSnapshot {
  pointerId: number
  handle: ResizeHandle
  startUv: Vec2
  startCenter: Vec2
  startHalfSize: Vec2
  startSplit: number
  startPhase: number
}

function getPointerUv(canvas: HTMLCanvasElement, event: PointerEvent): Vec2 {
  const rect = canvas.getBoundingClientRect()
  const x = (event.clientX - rect.left) / Math.max(rect.width, 1)
  const y = (event.clientY - rect.top) / Math.max(rect.height, 1)
  return [
    clamp(x, 0, 1),
    clamp(y, 0, 1),
  ]
}

function applyPaneEdgeResize(
  handle: ResizeHandle,
  uv: Vec2,
  snap: DragSnapshot,
): { center: Vec2, halfSize: Vec2 } {
  let left = snap.startCenter[0] - snap.startHalfSize[0]
  let right = snap.startCenter[0] + snap.startHalfSize[0]
  let top = snap.startCenter[1] - snap.startHalfSize[1]
  let bottom = snap.startCenter[1] + snap.startHalfSize[1]

  const minWidth = MIN_PANE_HALF_SIZE * 2
  const minHeight = MIN_PANE_HALF_SIZE * 2

  if (handle.includes('w'))
    left = clamp(uv[0], 0.01, right - minWidth)
  if (handle.includes('e'))
    right = clamp(uv[0], left + minWidth, 0.99)
  if (handle.includes('n'))
    top = clamp(uv[1], 0.01, bottom - minHeight)
  if (handle.includes('s'))
    bottom = clamp(uv[1], top + minHeight, 0.99)

  return clampPaneBounds(
    [(left + right) * 0.5, (top + bottom) * 0.5],
    [(right - left) * 0.5, (bottom - top) * 0.5],
  )
}

export function attachCanvasInteraction(bindings: InteractionBindings): () => void {
  const { canvas, dropOverlay, state, getControls, getPhotoSize, onPaneResizeCommit, onImageFile } = bindings
  let drag: DragSnapshot | null = null
  let dragDepth = 0

  function currentAspect(): number {
    const [w, h] = getPhotoSize()
    return w / Math.max(h, 1)
  }

  function updateCursor(uv: Vec2): void {
    const mode = getControls().mode
    const handle = drag
      ? drag.handle
      : hitTestGlass(uv, mode, state, currentAspect())
    canvas.style.cursor = cursorForHandle(handle, mode, Boolean(drag))
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0)
      return

    const uv = getPointerUv(canvas, event)
    const mode = getControls().mode
    let handle = hitTestGlass(uv, mode, state, currentAspect())

    // Clicking outside the pane in pane mode smoothly brings the glass sheet under the pointer.
    if (!handle && mode === 'pane') {
      const clamped = clampPaneBounds(uv, state.targetPaneHalfSize)
      state.targetPaneCenter = clamped.center
      handle = 'move'
    }
    else if (!handle && (mode === 'split-h' || mode === 'split-v')) {
      state.targetSplitPos = clamp(mode === 'split-h'
        ? uv[1]
        : uv[0], 0.04, 0.96)
      handle = 'split'
    }

    if (!handle)
      return

    canvas.setPointerCapture(event.pointerId)
    state.isDragging = true
    state.activeHandle = handle
    drag = {
      pointerId: event.pointerId,
      handle,
      startUv: uv,
      startCenter: [...state.targetPaneCenter],
      startHalfSize: [...state.targetPaneHalfSize],
      startSplit: state.targetSplitPos,
      startPhase: state.targetPhaseOffset,
    }
    updateCursor(uv)
  }

  function onPointerMove(event: PointerEvent): void {
    const uv = getPointerUv(canvas, event)
    state.targetPointerUv = uv

    if (!drag || drag.pointerId !== event.pointerId) {
      updateCursor(uv)
      return
    }

    const controls = getControls()
    const dx = uv[0] - drag.startUv[0]
    const dy = uv[1] - drag.startUv[1]

    if (drag.handle === 'move') {
      const clamped = clampPaneBounds(
        [drag.startCenter[0] + dx, drag.startCenter[1] + dy],
        state.targetPaneHalfSize,
      )
      state.targetPaneCenter = clamped.center
    }
    else if (drag.handle === 'split') {
      if (controls.mode === 'split-h') {
        state.targetSplitPos = clamp(drag.startSplit + dy, 0.03, 0.97)
        state.targetPhaseOffset = drag.startPhase - dx * controls.flutes.count * 0.45
      }
      else {
        state.targetSplitPos = clamp(drag.startSplit + dx, 0.03, 0.97)
        state.targetPhaseOffset = drag.startPhase - dy * controls.flutes.count * 0.45
      }
    }
    else if (drag.handle === 'phase') {
      const angle = (controls.flutes.angle * Math.PI) / 180
      const projected = dx * Math.cos(angle) + dy * Math.sin(angle)
      state.targetPhaseOffset = drag.startPhase - projected * controls.flutes.count * 0.75
    }
    else {
      const resized = applyPaneEdgeResize(drag.handle, uv, drag)
      state.targetPaneCenter = resized.center
      state.targetPaneHalfSize = resized.halfSize
    }

    updateCursor(uv)
  }

  function finishDrag(event: PointerEvent): void {
    if (!drag || drag.pointerId !== event.pointerId)
      return
    const finishedHandle = drag.handle
    if (canvas.hasPointerCapture(event.pointerId))
      canvas.releasePointerCapture(event.pointerId)
    drag = null
    state.isDragging = false
    state.activeHandle = null

    if (
      finishedHandle !== 'move'
      && finishedHandle !== 'split'
      && finishedHandle !== 'phase'
    ) {
      onPaneResizeCommit(state.targetPaneHalfSize[0] * 2, state.targetPaneHalfSize[1] * 2)
    }

    updateCursor(getPointerUv(canvas, event))
  }

  function onPointerLeave(): void {
    if (!drag) {
      state.targetPointerUv = [0.5, 0.5]
      canvas.style.cursor = 'default'
    }
  }

  function onWheel(event: WheelEvent): void {
    const mode = getControls().mode
    if (mode !== 'pane')
      return
    event.preventDefault()

    const scale = Math.exp(-event.deltaY * 0.0014)
    const nextHalf: Vec2 = [
      clamp(state.targetPaneHalfSize[0] * scale, MIN_PANE_HALF_SIZE, MAX_PANE_HALF_SIZE),
      clamp(state.targetPaneHalfSize[1] * scale, MIN_PANE_HALF_SIZE, MAX_PANE_HALF_SIZE),
    ]
    const clamped = clampPaneBounds(state.targetPaneCenter, nextHalf)
    state.targetPaneCenter = clamped.center
    state.targetPaneHalfSize = clamped.halfSize
    onPaneResizeCommit(clamped.halfSize[0] * 2, clamped.halfSize[1] * 2)
  }

  function onDoubleClick(): void {
    state.targetPaneCenter = [...DEFAULT_PANE_CENTER]
    state.targetPaneHalfSize = [...DEFAULT_PANE_HALF_SIZE]
    state.targetSplitPos = DEFAULT_SPLIT_POS
    state.targetPhaseOffset = 0
    onPaneResizeCommit(DEFAULT_PANE_HALF_SIZE[0] * 2, DEFAULT_PANE_HALF_SIZE[1] * 2)
  }

  function hasImageFiles(dt: DataTransfer | null): boolean {
    if (!dt)
      return false
    return Array.from(dt.types).includes('Files')
  }

  function onDragEnter(event: DragEvent): void {
    if (!hasImageFiles(event.dataTransfer))
      return
    event.preventDefault()
    dragDepth += 1
    dropOverlay.classList.add('visible')
  }

  function onDragOver(event: DragEvent): void {
    if (!hasImageFiles(event.dataTransfer))
      return
    event.preventDefault()
    if (event.dataTransfer)
      event.dataTransfer.dropEffect = 'copy'
  }

  function onDragLeave(event: DragEvent): void {
    if (!hasImageFiles(event.dataTransfer))
      return
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0)
      dropOverlay.classList.remove('visible')
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault()
    dragDepth = 0
    dropOverlay.classList.remove('visible')
    const file = event.dataTransfer?.files?.[0]
    if (file && file.type.startsWith('image/'))
      onImageFile(file)
  }

  function onPaste(event: ClipboardEvent): void {
    const items = event.clipboardData?.items
    if (!items)
      return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          event.preventDefault()
          onImageFile(file)
          return
        }
      }
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', finishDrag)
  canvas.addEventListener('pointercancel', finishDrag)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('dblclick', onDoubleClick)

  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
  window.addEventListener('paste', onPaste)

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', finishDrag)
    canvas.removeEventListener('pointercancel', finishDrag)
    canvas.removeEventListener('pointerleave', onPointerLeave)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('dblclick', onDoubleClick)

    window.removeEventListener('dragenter', onDragEnter)
    window.removeEventListener('dragover', onDragOver)
    window.removeEventListener('dragleave', onDragLeave)
    window.removeEventListener('drop', onDrop)
    window.removeEventListener('paste', onPaste)
  }
}
