// @env browser
import type { FlutedGlassRenderer } from './renderer'
import type { GlassMode, Vec2 } from './types'
import { DEFAULT_PANE_CENTER, DEFAULT_PANE_HALF_SIZE, DEFAULT_SPLIT_POS } from './constants'
import { createPlaygroundControls } from './controls'
import { attachCanvasInteraction } from './interaction'
import { clampPaneBounds, createInitialInteractionState } from './physics'
import { createFlutedGlassRenderer } from './renderer'
import { createSamplePhotos } from './samples'
import './style.css'

function requireElement<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector)
  if (!el)
    throw new Error(`Missing required DOM element: ${selector}`)
  return el
}

function fitCanvasToPhoto(frameEl: HTMLElement, [width, height]: Vec2): void {
  frameEl.style.aspectRatio = `${width} / ${height}`
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string'
      ? reader.result
      : '')
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'))
    reader.readAsDataURL(file)
  })
}

async function bootstrap(): Promise<void> {
  const canvas = requireElement<HTMLCanvasElement>('#glass-canvas')
  const frameEl = requireElement<HTMLElement>('#stage-frame')
  const dropOverlay = requireElement<HTMLElement>('#drop-overlay')
  const fileInput = requireElement<HTMLInputElement>('#photo-input')
  const uploadBtn = requireElement<HTMLButtonElement>('#upload-btn')
  const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'))
  const fallbackEl = requireElement<HTMLElement>('#webgpu-fallback')
  const fallbackMsg = requireElement<HTMLElement>('#fallback-message')

  const samples = createSamplePhotos()
  const interaction = createInitialInteractionState()

  let renderer: FlutedGlassRenderer | null = null
  let activeObjectUrl: string | null = null

  function highlightModeButtons(mode: GlassMode): void {
    for (const btn of modeButtons)
      btn.dataset.active = String(btn.dataset.mode === mode)
  }

  async function loadPhotoUrl(url: string): Promise<void> {
    if (!renderer || !url)
      return
    try {
      const size = await renderer.setPhotoFromUrl(url)
      fitCanvasToPhoto(frameEl, size)
    }
    catch (error) {
      console.error('Failed to load photo URL:', error)
    }
  }

  const controls = createPlaygroundControls(samples, {
    onPhotoChange: (url) => {
      void loadPhotoUrl(url)
    },
    onPaneSizeChange: (width, height) => {
      const clamped = clampPaneBounds(interaction.targetPaneCenter, [width * 0.5, height * 0.5])
      interaction.targetPaneCenter = clamped.center
      interaction.targetPaneHalfSize = clamped.halfSize
    },
    onAction: (action) => {
      if (action === 'uploadPhoto') {
        fileInput.click()
      }
      else if (action === 'resetGlass') {
        interaction.targetPaneCenter = [...DEFAULT_PANE_CENTER]
        interaction.targetPaneHalfSize = [...DEFAULT_PANE_HALF_SIZE]
        interaction.targetSplitPos = DEFAULT_SPLIT_POS
        interaction.targetPhaseOffset = 0
        controls.syncPaneSize(DEFAULT_PANE_HALF_SIZE[0] * 2, DEFAULT_PANE_HALF_SIZE[1] * 2)
      }
      else if (action === 'exportPng' && renderer) {
        void renderer.exportPng().then((blob) => {
          triggerDownload(blob, `fluted-glass-${Date.now()}.png`)
        }).catch((error) => {
          console.error('Failed to export PNG:', error)
        })
      }
    },
  })

  async function loadPhotoFile(file: File): Promise<void> {
    if (!renderer)
      return
    try {
      const size = await renderer.setPhotoFromBlob(file)
      fitCanvasToPhoto(frameEl, size)

      // Update DialKit's image control preview cleanly.
      if (file.size <= 8 * 1024 * 1024) {
        const dataUrl = await fileToDataUrl(file)
        if (dataUrl)
          controls.setPhotoValue(dataUrl)
      }
      else {
        if (activeObjectUrl)
          URL.revokeObjectURL(activeObjectUrl)
        activeObjectUrl = URL.createObjectURL(file)
        controls.setPhotoValue(activeObjectUrl)
      }
    }
    catch (error) {
      console.error('Failed to load dropped photo:', error)
    }
  }

  // Sync initial pane size from persisted DialKit state if present.
  const initial = controls.getValues()
  const initialClamped = clampPaneBounds(
    interaction.targetPaneCenter,
    [initial.glassPane.width * 0.5, initial.glassPane.height * 0.5],
  )
  interaction.paneCenter = [...initialClamped.center]
  interaction.targetPaneCenter = [...initialClamped.center]
  interaction.paneHalfSize = [...initialClamped.halfSize]
  interaction.targetPaneHalfSize = [...initialClamped.halfSize]
  highlightModeButtons(initial.mode)

  try {
    renderer = await createFlutedGlassRenderer(
      canvas,
      () => {
        const vals = controls.getValues()
        highlightModeButtons(vals.mode)
        return vals
      },
      interaction,
      size => fitCanvasToPhoto(frameEl, size),
    )
  }
  catch (error) {
    fallbackEl.hidden = false
    fallbackMsg.textContent = error instanceof Error
      ? error.message
      : 'WebGPU is unavailable in this browser.'
    return
  }

  await loadPhotoUrl(initial.photo)

  const detachInteraction = attachCanvasInteraction({
    canvas,
    dropOverlay,
    state: interaction,
    getControls: () => controls.getValues(),
    getPhotoSize: () => renderer
      ? renderer.getPhotoSize()
      : [1080, 1350],
    onPaneResizeCommit: (width, height) => controls.syncPaneSize(width, height),
    onImageFile: (file) => {
      void loadPhotoFile(file)
    },
  })

  uploadBtn.addEventListener('click', () => fileInput.click())
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0]
    if (file)
      void loadPhotoFile(file)
    fileInput.value = ''
  })

  for (const btn of modeButtons) {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.mode as GlassMode | undefined
      if (mode)
        controls.setMode(mode)
    })
  }

  window.addEventListener('beforeunload', () => {
    detachInteraction()
    renderer?.dispose()
    controls.destroy()
    if (activeObjectUrl)
      URL.revokeObjectURL(activeObjectUrl)
  })
}

void bootstrap()
