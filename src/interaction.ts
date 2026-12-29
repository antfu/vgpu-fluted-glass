// @env browser
import type { GlassControlValues, InteractionState, ResizeHandle, Vec2 } from './types'
import { DEFAULT_PANE_CENTER, DEFAULT_PANE_HALF_SIZE, DEFAULT_SPLIT_POS } from './constants'
import { clamp, clampPaneBounds, cursorForHandle, hitTestGlass } from './physics'

export interface InteractionBindings {
  canvas: HTMLCanvasElement
  dropOverlay: HTMLElement
  state: InteractionState
  getControls: () => GlassControlValues
  /** When true (DOM / Webpage modes), clicks outside the glass pass through to real HTML underneath. */
  isPassthroughMode: () => boolean
  onPaneResizeCommit: (width: number, height: number) => void
  onInteractionCommit?: () => void
  onMediaFile: (file: File) => void
}

function getCanvasUv(canvas: HTMLCanvasElement, clientX: number, clientY: number): Vec2 {
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0)
    return [0.5, 0.5]
  return [
    (clientX - rect.left) / rect.width,
    (clientY - rect.top) / rect.height,
  ]
}

function getCanvasAspect(canvas: HTMLCanvasElement): number {
  const rect = canvas.getBoundingClientRect()
  if (rect.height <= 0)
    return 1
  return rect.width / rect.height
}

function setDraggingUserSelect(dragging: boolean): void {
  document.documentElement.classList.toggle('is-dragging-glass', dragging)
  if (dragging)
    window.getSelection()?.removeAllRanges()
}

export function attachCanvasInteraction(bindings: InteractionBindings): () => void {
  const {
    canvas,
    dropOverlay,
    state,
    getControls,
    isPassthroughMode,
    onPaneResizeCommit,
    onInteractionCommit,
    onMediaFile,
  } = bindings

  let activePointerId: number | null = null
  let dragOffset: Vec2 = [0, 0]
  let splitStartOffset = 0
  let phaseStartUvX = 0
  let phaseStartValue = 0
  let dragDepth = 0

  function setCanvasPassthrough(passThrough: boolean): void {
    canvas.style.pointerEvents = passThrough ? 'none' : 'auto'
  }

  function updatePassthroughAt(clientX: number, clientY: number): void {
    if (state.isDragging) {
      setCanvasPassthrough(false)
      return
    }
    if (!isPassthroughMode()) {
      setCanvasPassthrough(false)
      return
    }
    const rect = canvas.getBoundingClientRect()
    if (
      clientX < rect.left
      || clientX > rect.right
      || clientY < rect.top
      || clientY > rect.bottom
    ) {
      setCanvasPassthrough(true)
      return
    }
    const uv = getCanvasUv(canvas, clientX, clientY)
    const controls = getControls()
    const hit = hitTestGlass(uv, controls.mode, state, getCanvasAspect(canvas))
    setCanvasPassthrough(hit === null)
    if (hit !== null)
      canvas.style.cursor = cursorForHandle(hit, controls.mode, false)
  }

  function onWindowPointerMove(event: PointerEvent): void {
    updatePassthroughAt(event.clientX, event.clientY)
  }

  function onPointerDown(event: PointerEvent): void {
    if (event.button !== 0)
      return
    const uv = getCanvasUv(canvas, event.clientX, event.clientY)
    const controls = getControls()
    const aspect = getCanvasAspect(canvas)
    const hit = hitTestGlass(uv, controls.mode, state, aspect)

    if (hit === null) {
      if (isPassthroughMode())
        return
      if (controls.mode === 'pane') {
        const clamped = clampPaneBounds(uv, state.targetPaneHalfSize)
        state.targetPaneCenter = clamped.center
        onInteractionCommit?.()
        return
      }
      if (controls.mode === 'split-h') {
        state.targetSplitPos = clamp(uv[1], 0.05, 0.95)
        onInteractionCommit?.()
        return
      }
      if (controls.mode === 'split-v') {
        state.targetSplitPos = clamp(uv[0], 0.05, 0.95)
        onInteractionCommit?.()
        return
      }
      return
    }

    // Prevent browser text selection anywhere on the page while dragging or resizing glass.
    event.preventDefault()
    setDraggingUserSelect(true)

    activePointerId = event.pointerId
    canvas.setPointerCapture(event.pointerId)
    state.activeHandle = hit
    state.isDragging = true
    state.targetPointerUv = uv

    if (hit === 'move') {
      dragOffset = [state.targetPaneCenter[0] - uv[0], state.targetPaneCenter[1] - uv[1]]
    }
    else if (hit === 'split') {
      const coord = controls.mode === 'split-h'
        ? uv[1]
        : uv[0]
      splitStartOffset = state.targetSplitPos - coord
    }
    else if (hit === 'phase') {
      phaseStartUvX = uv[0]
      phaseStartValue = state.targetPhaseOffset
    }

    canvas.style.cursor = cursorForHandle(hit, controls.mode, true)
  }

  function applyResizeHandle(handle: ResizeHandle, uv: Vec2): void {
    let left = state.targetPaneCenter[0] - state.targetPaneHalfSize[0]
    let right = state.targetPaneCenter[0] + state.targetPaneHalfSize[0]
    let top = state.targetPaneCenter[1] - state.targetPaneHalfSize[1]
    let bottom = state.targetPaneCenter[1] + state.targetPaneHalfSize[1]

    if (handle.includes('w'))
      left = Math.min(uv[0], right - 0.12)
    if (handle.includes('e'))
      right = Math.max(uv[0], left + 0.12)
    if (handle.includes('n'))
      top = Math.min(uv[1], bottom - 0.12)
    if (handle.includes('s'))
      bottom = Math.max(uv[1], top + 0.12)

    const clamped = clampPaneBounds(
      [(left + right) * 0.5, (top + bottom) * 0.5],
      [(right - left) * 0.5, (bottom - top) * 0.5],
    )
    state.targetPaneCenter = clamped.center
    state.targetPaneHalfSize = clamped.halfSize
  }

  function onPointerMove(event: PointerEvent): void {
    const uv = getCanvasUv(canvas, event.clientX, event.clientY)
    const controls = getControls()
    state.targetPointerUv = uv

    if (activePointerId !== event.pointerId || !state.activeHandle) {
      const hit = hitTestGlass(uv, controls.mode, state, getCanvasAspect(canvas))
      canvas.style.cursor = cursorForHandle(hit, controls.mode, false)
      return
    }

    const handle = state.activeHandle
    if (handle === 'phase') {
      state.targetPhaseOffset = phaseStartValue + (uv[0] - phaseStartUvX) * 18
      return
    }

    if (handle === 'split') {
      const coord = controls.mode === 'split-h'
        ? uv[1]
        : uv[0]
      state.targetSplitPos = clamp(coord + splitStartOffset, 0.05, 0.95)
      return
    }

    if (handle === 'move') {
      const clamped = clampPaneBounds(
        [uv[0] + dragOffset[0], uv[1] + dragOffset[1]],
        state.targetPaneHalfSize,
      )
      state.targetPaneCenter = clamped.center
      return
    }

    applyResizeHandle(handle, uv)
  }

  function endDrag(event: PointerEvent): void {
    if (activePointerId !== event.pointerId)
      return
    const handle = state.activeHandle
    const wasResize = handle !== null
      && handle !== 'move'
      && handle !== 'split'
      && handle !== 'phase'

    if (canvas.hasPointerCapture(event.pointerId))
      canvas.releasePointerCapture(event.pointerId)

    activePointerId = null
    state.activeHandle = null
    state.isDragging = false
    setDraggingUserSelect(false)

    if (wasResize) {
      const rect = canvas.getBoundingClientRect()
      const pxW = Math.round(state.targetPaneHalfSize[0] * 2 * Math.max(1, rect.width))
      const pxH = Math.round(state.targetPaneHalfSize[1] * 2 * Math.max(1, rect.height))
      onPaneResizeCommit(pxW, pxH)
    }

    onInteractionCommit?.()
    updatePassthroughAt(event.clientX, event.clientY)
  }

  function onWheel(event: WheelEvent): void {
    if (getControls().mode !== 'pane')
      return
    const uv = getCanvasUv(canvas, event.clientX, event.clientY)
    if (isPassthroughMode()) {
      const hit = hitTestGlass(uv, 'pane', state, getCanvasAspect(canvas))
      if (hit === null)
        return
    }
    event.preventDefault()
    const scale = Math.exp(-event.deltaY * 0.0012)
    const clamped = clampPaneBounds(state.targetPaneCenter, [
      state.targetPaneHalfSize[0] * scale,
      state.targetPaneHalfSize[1] * scale,
    ])
    state.targetPaneCenter = clamped.center
    state.targetPaneHalfSize = clamped.halfSize
    const rect = canvas.getBoundingClientRect()
    onPaneResizeCommit(
      Math.round(clamped.halfSize[0] * 2 * Math.max(1, rect.width)),
      Math.round(clamped.halfSize[1] * 2 * Math.max(1, rect.height)),
    )
    onInteractionCommit?.()
  }

  function onDoubleClick(): void {
    state.targetPaneCenter = [...DEFAULT_PANE_CENTER]
    state.targetPaneHalfSize = [...DEFAULT_PANE_HALF_SIZE]
    state.targetSplitPos = DEFAULT_SPLIT_POS
    state.targetPhaseOffset = 0
    onInteractionCommit?.()
  }

  function onDragEnter(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files'))
      return
    event.preventDefault()
    dragDepth += 1
    dropOverlay.classList.add('is-visible')
  }

  function onDragOver(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files'))
      return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
  }

  function onDragLeave(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files'))
      return
    event.preventDefault()
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0)
      dropOverlay.classList.remove('is-visible')
  }

  function onDrop(event: DragEvent): void {
    event.preventDefault()
    dragDepth = 0
    dropOverlay.classList.remove('is-visible')
    const file = event.dataTransfer?.files?.[0]
    if (file && (file.type.startsWith('image/') || file.type.startsWith('video/')))
      onMediaFile(file)
  }

  function onPaste(event: ClipboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target?.isContentEditable || target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA')
      return
    const items = event.clipboardData?.items
    if (!items)
      return
    for (const item of items) {
      if (item.type.startsWith('image/') || item.type.startsWith('video/')) {
        const file = item.getAsFile()
        if (file) {
          onMediaFile(file)
          break
        }
      }
    }
  }

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', endDrag)
  canvas.addEventListener('pointercancel', endDrag)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  canvas.addEventListener('dblclick', onDoubleClick)
  window.addEventListener('pointermove', onWindowPointerMove, true)
  window.addEventListener('dragenter', onDragEnter)
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
  window.addEventListener('paste', onPaste)

  return () => {
    setDraggingUserSelect(false)
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', endDrag)
    canvas.removeEventListener('pointercancel', endDrag)
    canvas.removeEventListener('wheel', onWheel)
    canvas.removeEventListener('dblclick', onDoubleClick)
    window.removeEventListener('pointermove', onWindowPointerMove, true)
    window.removeEventListener('dragenter', onDragEnter)
    window.removeEventListener('dragover', onDragOver)
    window.removeEventListener('dragleave', onDragLeave)
    window.removeEventListener('drop', onDrop)
    window.removeEventListener('paste', onPaste)
  }
}
