// @env browser
import type { FlutedGlassRenderer } from './renderer'
import type { MountedScene } from './scenes'
import type { DomGlassSource } from './sources'
import type { GlassControlValues, GlassMode, OverlayStyle, PresetId, SamplePhoto, SourceKind, Vec2 } from './types'
import { DEFAULT_PANE_CENTER, DEFAULT_PANE_HALF_SIZE, DEFAULT_SPLIT_POS } from './constants'
import { createPlaygroundControls } from './controls'
import { DEFAULT_GLASS_PANE_SETTINGS, parseHashState, readLocationQueryString, serializeHashState } from './hash-state'
import { attachCanvasInteraction } from './interaction'
import { createGlassOverlayController } from './overlay'
import { clampPaneBounds, createInitialInteractionState } from './physics'
import { GLASS_PRESETS, isPresetId } from './presets'
import { createFlutedGlassRenderer } from './renderer'
import { SAMPLE_PHOTOS } from './samples'
import { mountInteractiveDomScene } from './scenes'
import {
  createDomSource,
  createImageSourceFromBlob,
  createKineticCanvasDemo,
  createVideoSourceFromFile,
  createWebpageSource,
} from './sources'
import './style.css'

const canvas = document.querySelector<HTMLCanvasElement>('#glass-canvas')!
const overlayEl = document.querySelector<HTMLElement>('#glass-overlay')!
const photoBackdropCanvas = document.querySelector<HTMLCanvasElement>('#photo-backdrop-canvas')!
const underneathCanvas = document.querySelector<HTMLCanvasElement>('#underneath-canvas')!
const domSceneHost = document.querySelector<HTMLElement>('#dom-scene-host')!
const webpageGlassPortal = document.querySelector<HTMLElement>('#webpage-glass-portal')!
const stageFrame = document.querySelector<HTMLElement>('#stage-frame')!
const topbarEl = document.querySelector<HTMLElement>('#topbar')!
const hudEl = document.querySelector<HTMLElement>('#hud')!
const dropOverlay = document.querySelector<HTMLElement>('#drop-overlay')!
const errorBanner = document.querySelector<HTMLElement>('#error-banner')!
const errorMessage = document.querySelector<HTMLElement>('#error-message')!
const uploadBtn = document.querySelector<HTMLButtonElement>('#upload-btn')!
const overlayBtn = document.querySelector<HTMLButtonElement>('#overlay-btn')!
const fileInput = document.querySelector<HTMLInputElement>('#file-input')!
const presetSelect = document.querySelector<HTMLSelectElement>('#preset-select')!
const photoCredit = document.querySelector<HTMLElement>('#photo-credit')!
const docsBtn = document.querySelector<HTMLButtonElement>('#docs-btn')!
const docsModal = document.querySelector<HTMLElement>('#docs-modal')!
const docsClose = document.querySelector<HTMLButtonElement>('#docs-close')!
const docsPresetsEl = document.querySelector<HTMLElement>('#docs-presets')!
const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'))
const sourceButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-source]'))

const interaction = createInitialInteractionState()
const overlayController = createGlassOverlayController(overlayEl)

let renderer: FlutedGlassRenderer | null = null
let activeSourceKind: SourceKind = 'photo'
let activePhotoSize: Vec2 = [900, 1180]
let lastPhotoUrl = SAMPLE_PHOTOS[0]!.url
let lastPhotoCredit: SamplePhoto | null = SAMPLE_PHOTOS[0]!
let mountedDomScene: MountedScene | null = null
let activeDomSource: DomGlassSource | null = null
let resizeRafId: number | null = null

interface SafeBounds {
  left: number
  top: number
  width: number
  height: number
}

function measureDialKitInset(): number {
  const panel = document.querySelector<HTMLElement>('.dialkit-panel-inner')
  if (!panel)
    return 16
  const rect = panel.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0)
    return 16
  return Math.max(16, window.innerWidth - rect.left + 16)
}

function computeSafeStageBounds(): SafeBounds {
  const topRect = topbarEl.getBoundingClientRect()
  const hudRect = hudEl.getBoundingClientRect()
  const rightInset = measureDialKitInset()
  const leftInset = 16
  const topInset = Math.max(16, Math.ceil(topRect.bottom) + 10)
  const bottomInset = Math.max(64, Math.ceil(window.innerHeight - hudRect.top) + 12)
  return {
    left: leftInset,
    top: topInset,
    width: Math.max(240, window.innerWidth - leftInset - rightInset),
    height: Math.max(200, window.innerHeight - topInset - bottomInset),
  }
}

function paintPhotoBackdrop(drawable: CanvasImageSource, size: Vec2): void {
  const [w, h] = size
  if (w <= 0 || h <= 0)
    return
  activePhotoSize = [w, h]
  if (photoBackdropCanvas.width !== w || photoBackdropCanvas.height !== h) {
    photoBackdropCanvas.width = w
    photoBackdropCanvas.height = h
  }
  const ctx = photoBackdropCanvas.getContext('2d')
  if (ctx) {
    ctx.clearRect(0, 0, w, h)
    ctx.drawImage(drawable, 0, 0, w, h)
  }
  fitStageToSize(activePhotoSize)
}

async function fetchImageBlob(url: string): Promise<Blob> {
  const response = await fetch(url, { mode: 'cors' })
  if (!response.ok)
    throw new Error(`Failed to fetch image (${response.status})`)
  return response.blob()
}

function fitStageToSize(size: Vec2): void {
  const aspect = Math.max(0.45, Math.min(2.4, size[0] / Math.max(1, size[1])))
  const safe = computeSafeStageBounds()

  let width = safe.width
  let height = width / aspect
  if (height > safe.height) {
    height = safe.height
    width = height * aspect
  }

  const roundedW = Math.max(220, Math.round(width))
  const roundedH = Math.max(200, Math.round(height))
  const left = Math.round(safe.left + (safe.width - roundedW) * 0.5)
  const top = Math.round(safe.top + (safe.height - roundedH) * 0.5)

  stageFrame.style.left = `${left}px`
  stageFrame.style.top = `${top}px`
  stageFrame.style.width = `${roundedW}px`
  stageFrame.style.height = `${roundedH}px`
}

function scheduleLayoutUpdate(): void {
  if (resizeRafId !== null)
    return
  resizeRafId = requestAnimationFrame(() => {
    resizeRafId = null
    fitStageToSize(activePhotoSize)
    if (activeSourceKind === 'webpage')
      void activeDomSource?.refresh()
  })
}

function syncStagePortal(isWebpage: boolean): void {
  document.body.classList.toggle('is-webpage-glass', isWebpage)
  const targetParent = isWebpage ? webpageGlassPortal : stageFrame
  if (canvas.parentElement !== targetParent)
    targetParent.appendChild(canvas)
  if (overlayEl.parentElement !== targetParent)
    targetParent.appendChild(overlayEl)
}

function setCreditHtml(photo: SamplePhoto | null, fallbackLabel?: string): void {
  if (photo) {
    photoCredit.innerHTML = `Photo via <a href="${photo.unsplashUrl}" target="_blank" rel="noopener noreferrer">${photo.photographer} / Unsplash</a>`
    return
  }
  photoCredit.textContent = fallbackLabel ?? ''
}

let lastHudMode: GlassMode | null = null
let lastHudSource: SourceKind | null = null
let lastHudOverlay: OverlayStyle | null = null

function syncHudMode(mode: GlassMode): void {
  if (mode === lastHudMode)
    return
  lastHudMode = mode
  for (const btn of modeButtons)
    btn.classList.toggle('is-active', btn.dataset.mode === mode)
  webpageGlassPortal.classList.toggle('is-behind-ui', mode !== 'pane')
}

function syncHudSource(source: SourceKind): void {
  if (source === lastHudSource)
    return
  lastHudSource = source
  for (const btn of sourceButtons)
    btn.classList.toggle('is-active', btn.dataset.source === source)
}

function syncHudPreset(preset: PresetId): void {
  if (presetSelect.value !== preset)
    presetSelect.value = preset
}

function syncHudOverlay(style: OverlayStyle): void {
  if (style === lastHudOverlay)
    return
  lastHudOverlay = style
  overlayBtn.classList.toggle('is-active', style !== 'none')
}

function populatePresetControls(onPick: (presetId: PresetId) => void): void {
  presetSelect.innerHTML = GLASS_PRESETS
    .map(p => `<option value="${p.id}">${p.label}</option>`)
    .join('')

  docsPresetsEl.innerHTML = GLASS_PRESETS
    .map(p => `<button type="button" class="docs-preset-card" data-doc-preset="${p.id}"><div class="docs-preset-name">${p.label}</div><div class="docs-preset-desc">${p.description}</div></button>`)
    .join('')

  docsPresetsEl.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-doc-preset]')
    const id = target?.dataset.docPreset
    if (id && isPresetId(id)) {
      onPick(id)
      docsModal.hidden = true
    }
  })
}

function findSamplePhotoByUrl(url: string): SamplePhoto | null {
  return SAMPLE_PHOTOS.find(s => s.url === url) ?? null
}

function teardownLiveScenes(): void {
  underneathCanvas.classList.remove('is-active')
  domSceneHost.classList.remove('is-active')
  mountedDomScene?.destroy()
  mountedDomScene = null
  activeDomSource = null
}

async function loadPhotoBlob(
  blob: Blob,
  label: string,
  credit: SamplePhoto | null,
  fallbackCredit: string,
): Promise<void> {
  if (!renderer)
    return

  // Paint the crisp backdrop canvas once (retains its own pixel buffer for Webpage mode).
  const backdropBitmap = await createImageBitmap(blob)
  paintPhotoBackdrop(backdropBitmap, [backdropBitmap.width, backdropBitmap.height])
  backdropBitmap.close()

  if (activeSourceKind === 'webpage') {
    setCreditHtml(credit, `Whole webpage · ${fallbackCredit}`)
    await activeDomSource?.refresh()
    return
  }

  const source = await createImageSourceFromBlob(blob, label)
  teardownLiveScenes()
  syncStagePortal(false)
  activeSourceKind = 'photo'
  syncHudSource('photo')
  renderer.setSource(source)
  setCreditHtml(credit, fallbackCredit)
}

async function loadPhotoUrl(url: string): Promise<void> {
  if (!renderer || !url)
    return
  try {
    const blob = await fetchImageBlob(url)
    lastPhotoUrl = url
    lastPhotoCredit = findSamplePhotoByUrl(url)
    await loadPhotoBlob(blob, 'photo-url', lastPhotoCredit, 'Custom photo')
  }
  catch (err) {
    console.error('[vgpu-fluted-glass] Failed to load photo:', err)
  }
}

async function loadMediaFile(file: File): Promise<void> {
  if (!renderer)
    return
  try {
    if (file.type.startsWith('video/')) {
      teardownLiveScenes()
      syncStagePortal(false)
      activeSourceKind = 'photo'
      syncHudSource('photo')
      const source = await createVideoSourceFromFile(file)
      renderer.setSource(source)
      activePhotoSize = source.getSize()
      fitStageToSize(activePhotoSize)
      setCreditHtml(null, `Live video · ${file.name}`)
      return
    }
    lastPhotoCredit = null
    await loadPhotoBlob(file, file.name, null, `Local photo · ${file.name}`)
  }
  catch (err) {
    console.error('[vgpu-fluted-glass] Failed to load media file:', err)
  }
}

let bootstrapped = false

function mapStagePaneToViewport(): void {
  const stageRect = stageFrame.getBoundingClientRect()
  const vw = Math.max(1, window.innerWidth)
  const vh = Math.max(1, window.innerHeight)
  if (stageRect.width <= 0 || stageRect.height <= 0)
    return
  const cx = (stageRect.left + interaction.paneCenter[0] * stageRect.width) / vw
  const cy = (stageRect.top + interaction.paneCenter[1] * stageRect.height) / vh
  const hw = (interaction.paneHalfSize[0] * stageRect.width) / vw
  const hh = (interaction.paneHalfSize[1] * stageRect.height) / vh
  const clamped = clampPaneBounds([cx, cy], [hw, hh])
  interaction.paneCenter = [...clamped.center]
  interaction.targetPaneCenter = [...clamped.center]
  interaction.paneHalfSize = [...clamped.halfSize]
  interaction.targetPaneHalfSize = [...clamped.halfSize]
}

function mapViewportPaneToStage(): void {
  const stageRect = stageFrame.getBoundingClientRect()
  const vw = Math.max(1, window.innerWidth)
  const vh = Math.max(1, window.innerHeight)
  if (stageRect.width <= 0 || stageRect.height <= 0)
    return
  const cx = (interaction.paneCenter[0] * vw - stageRect.left) / stageRect.width
  const cy = (interaction.paneCenter[1] * vh - stageRect.top) / stageRect.height
  const hw = (interaction.paneHalfSize[0] * vw) / stageRect.width
  const hh = (interaction.paneHalfSize[1] * vh) / stageRect.height
  const clamped = clampPaneBounds([cx, cy], [hw, hh])
  interaction.paneCenter = [...clamped.center]
  interaction.targetPaneCenter = [...clamped.center]
  interaction.paneHalfSize = [...clamped.halfSize]
  interaction.targetPaneHalfSize = [...clamped.halfSize]
}

function transitionPaneForSource(
  prevKind: SourceKind,
  nextKind: SourceKind,
  initialPaneOverride: boolean,
): void {
  if (prevKind === 'webpage' && nextKind !== 'webpage' && bootstrapped) {
    mapViewportPaneToStage()
    return
  }
  if (prevKind !== 'webpage' && nextKind === 'webpage' && !initialPaneOverride) {
    fitStageToSize(activePhotoSize)
    mapStagePaneToViewport()
  }
}

async function activateSource(kind: SourceKind, initialPaneOverride = false): Promise<void> {
  if (!renderer)
    return
  const prevKind = activeSourceKind
  activeSourceKind = kind
  syncHudSource(kind)

  if (kind !== 'webpage')
    transitionPaneForSource(prevKind, kind, initialPaneOverride)

  if (kind === 'photo') {
    teardownLiveScenes()
    syncStagePortal(false)
    await loadPhotoUrl(lastPhotoUrl)
    return
  }

  if (kind === 'canvas') {
    teardownLiveScenes()
    syncStagePortal(false)
    underneathCanvas.classList.add('is-active')
    const source = createKineticCanvasDemo(underneathCanvas)
    renderer.setSource(source)
    activePhotoSize = source.getSize()
    fitStageToSize(activePhotoSize)
    setCreditHtml(null, 'Live 2D <canvas> underneath · 60fps')
    return
  }

  if (kind === 'dom') {
    teardownLiveScenes()
    syncStagePortal(false)
    domSceneHost.classList.add('is-active')
    activePhotoSize = [760, 980]
    fitStageToSize(activePhotoSize)
    mountedDomScene = mountInteractiveDomScene(domSceneHost, () => {
      void activeDomSource?.refresh()
    })
    const domSource = createDomSource(mountedDomScene.element, { label: 'interactive-dom' })
    activeDomSource = domSource
    renderer.setSource(domSource)
    await domSource.refresh()
    setCreditHtml(null, 'Interactive DOM-in-Canvas · click outside glass to edit')
    return
  }

  // Whole Webpage mode: keep the real photo + topbar + HUD + DialKit visible underneath,
  // and float the WebGPU fluted glass ABOVE DialKit across the full viewport.
  teardownLiveScenes()
  fitStageToSize(activePhotoSize)
  transitionPaneForSource(prevKind, 'webpage', initialPaneOverride)
  syncStagePortal(true)

  const webpageSource = createWebpageSource(document.body, {
    label: 'whole-webpage',
  })
  activeDomSource = webpageSource
  renderer.setSource(webpageSource)
  await webpageSource.refresh()
  setCreditHtml(lastPhotoCredit, 'Whole webpage · drag glass over the photo, HUD & DialKit')
}

let hashSyncTimer: number | null = null
let suppressHashWrite = false

function flushHashStateWith(values: GlassControlValues): void {
  if (!bootstrapped || suppressHashWrite)
    return
  const serialized = serializeHashState(values, interaction, SAMPLE_PHOTOS)
  const targetHash = serialized
    ? `#${serialized}`
    : ''
  if (window.location.hash === targetHash)
    return
  const baseUrl = `${window.location.pathname}${window.location.search}`
  window.history.replaceState(null, '', targetHash
    ? `${baseUrl}${targetHash}`
    : baseUrl)
}

function getActiveCanvasCssSize(): Vec2 {
  if (activeSourceKind === 'webpage') {
    return [
      Math.max(1, window.innerWidth),
      Math.max(1, window.innerHeight),
    ]
  }
  const rect = stageFrame.getBoundingClientRect()
  if (rect.width > 0 && rect.height > 0)
    return [rect.width, rect.height]
  const cRect = canvas.getBoundingClientRect()
  return [
    Math.max(1, cRect.width || window.innerWidth),
    Math.max(1, cRect.height || window.innerHeight),
  ]
}

function applyPanePixelSize(widthPx: number, heightPx: number, immediate = false): void {
  const [cw, ch] = getActiveCanvasCssSize()
  const clamped = clampPaneBounds(interaction.targetPaneCenter, [
    (widthPx / cw) * 0.5,
    (heightPx / ch) * 0.5,
  ])
  interaction.targetPaneCenter = clamped.center
  interaction.targetPaneHalfSize = clamped.halfSize
  if (immediate) {
    interaction.paneCenter = [...clamped.center]
    interaction.paneHalfSize = [...clamped.halfSize]
  }
}

async function triggerExportPng(): Promise<void> {
  if (!renderer)
    return
  const blob = await renderer.exportPng()
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `fluted-glass-${Date.now()}.png`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

let pendingSync: (() => void) | null = null
let pendingReset: (() => void) | null = null

const controls = createPlaygroundControls(SAMPLE_PHOTOS, {
  onPhotoChange: url => void loadPhotoUrl(url),
  onSourceChange: kind => void activateSource(kind),
  onPresetChange: preset => syncHudPreset(preset),
  onPaneSizeChange: (widthPx, heightPx) => {
    applyPanePixelSize(widthPx, heightPx, false)
  },
  onChange: () => pendingSync?.(),
  onAction: (action) => {
    if (action === 'uploadMedia') {
      fileInput.click()
    }
    else if (action === 'exportPng') {
      void triggerExportPng()
    }
    else if (action === 'resetGlass') {
      pendingReset?.()
      pendingSync?.()
    }
  },
})

function resetGlassPosition(): void {
  interaction.paneCenter = [...DEFAULT_PANE_CENTER]
  interaction.targetPaneCenter = [...DEFAULT_PANE_CENTER]
  interaction.paneHalfSize = [...DEFAULT_PANE_HALF_SIZE]
  interaction.targetPaneHalfSize = [...DEFAULT_PANE_HALF_SIZE]
  if (activeSourceKind === 'webpage') {
    fitStageToSize(activePhotoSize)
    mapStagePaneToViewport()
  }
  controls.syncPaneSize(DEFAULT_GLASS_PANE_SETTINGS.width, DEFAULT_GLASS_PANE_SETTINGS.height)
  applyPanePixelSize(DEFAULT_GLASS_PANE_SETTINGS.width, DEFAULT_GLASS_PANE_SETTINGS.height, true)
  interaction.targetSplitPos = DEFAULT_SPLIT_POS
  interaction.targetPhaseOffset = 0
}

pendingReset = resetGlassPosition

function flushHashState(): void {
  flushHashStateWith(controls.getValues())
}

function scheduleHashSync(): void {
  if (!bootstrapped || suppressHashWrite)
    return
  if (hashSyncTimer !== null)
    window.clearTimeout(hashSyncTimer)
  hashSyncTimer = window.setTimeout(() => {
    hashSyncTimer = null
    flushHashState()
  }, 120)
}

pendingSync = scheduleHashSync

populatePresetControls(presetId => controls.applyPreset(presetId))

function syncInitialFromControls(): void {
  const values = controls.getValues()
  syncHudMode(values.mode)
  syncHudSource(values.source)
  syncHudPreset(values.preset)
  syncHudOverlay(values.overlay.style)
}

function applyParsedInteraction(parsed: ReturnType<typeof parseHashState>): boolean {
  let hasPaneOverride = false
  if (parsed.paneCenter) {
    interaction.paneCenter = [...parsed.paneCenter]
    interaction.targetPaneCenter = [...parsed.paneCenter]
    hasPaneOverride = true
  }
  if (parsed.paneHalfSize) {
    interaction.paneHalfSize = [...parsed.paneHalfSize]
    interaction.targetPaneHalfSize = [...parsed.paneHalfSize]
    hasPaneOverride = true
  }
  else if (parsed.glassPane?.width !== undefined || parsed.glassPane?.height !== undefined) {
    const vals = controls.getValues().glassPane
    applyPanePixelSize(vals.width, vals.height, true)
    hasPaneOverride = true
  }
  if (parsed.splitPos !== undefined) {
    interaction.splitPos = parsed.splitPos
    interaction.targetSplitPos = parsed.splitPos
  }
  if (parsed.phaseOffset !== undefined) {
    interaction.phaseOffset = parsed.phaseOffset
    interaction.targetPhaseOffset = parsed.phaseOffset
  }
  return hasPaneOverride
}

function applyUrlQueryOverrides(): { source: SourceKind, photoUrl: string, hasPaneOverride: boolean } {
  const rawQuery = readLocationQueryString()
  const parsed = parseHashState(rawQuery, SAMPLE_PHOTOS)
  controls.applyHashState(parsed)

  const values = controls.getValues()
  syncHudMode(values.mode)
  syncHudSource(values.source)
  syncHudPreset(values.preset)
  syncHudOverlay(values.overlay.style)

  const hasPaneOverride = applyParsedInteraction(parsed)
  if (parsed.docs)
    docsModal.hidden = false

  return {
    source: values.source,
    photoUrl: values.photo,
    hasPaneOverride,
  }
}

async function applyLiveHashChange(): Promise<void> {
  const parsed = parseHashState(readLocationQueryString(), SAMPLE_PHOTOS)
  suppressHashWrite = true
  try {
    const prevSource = activeSourceKind
    const prevPhoto = lastPhotoUrl
    controls.applyHashState(parsed)
    applyParsedInteraction(parsed)
    const values = controls.getValues()
    syncHudMode(values.mode)
    syncHudSource(values.source)
    syncHudPreset(values.preset)
    syncHudOverlay(values.overlay.style)

    if (values.photo && values.photo !== prevPhoto)
      await loadPhotoUrl(values.photo)
    if (values.source !== prevSource)
      await activateSource(values.source, Boolean(parsed.paneCenter || parsed.paneHalfSize))
    if (parsed.docs !== undefined)
      docsModal.hidden = !parsed.docs
  }
  finally {
    suppressHashWrite = false
  }
}

uploadBtn.addEventListener('click', () => fileInput.click())
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0]
  if (file)
    void loadMediaFile(file)
  fileInput.value = ''
})

for (const btn of modeButtons) {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.mode as GlassMode | undefined
    if (mode) {
      controls.setMode(mode)
      syncHudMode(mode)
    }
  })
}

for (const btn of sourceButtons) {
  btn.addEventListener('click', () => {
    const source = btn.dataset.source as SourceKind | undefined
    if (source)
      controls.setSourceKind(source)
  })
}

presetSelect.addEventListener('change', () => {
  if (isPresetId(presetSelect.value))
    controls.applyPreset(presetSelect.value)
})

overlayBtn.addEventListener('click', () => {
  const next: OverlayStyle = controls.getValues().overlay.style === 'none'
    ? 'editorial'
    : 'none'
  controls.setOverlayStyle(next)
  syncHudOverlay(next)
})

docsBtn.addEventListener('click', () => {
  docsModal.hidden = false
})
docsClose.addEventListener('click', () => {
  docsModal.hidden = true
})
docsModal.addEventListener('click', (event) => {
  if (event.target === docsModal)
    docsModal.hidden = true
})
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !docsModal.hidden)
    docsModal.hidden = true
})

async function bootstrap(): Promise<void> {
  syncInitialFromControls()
  const { source, photoUrl, hasPaneOverride } = applyUrlQueryOverrides()
  lastPhotoUrl = photoUrl

  try {
    renderer = await createFlutedGlassRenderer(
      canvas,
      () => controls.getValues(),
      interaction,
      {
        onAfterFrame: (values, state) => {
          syncHudMode(values.mode)
          syncHudSource(activeSourceKind)
          syncHudOverlay(values.overlay.style)
          overlayController.sync(values.overlay, values.mode, state, values.glassPane.cornerRadius)
        },
      },
    )

    // Preload the active photo first so Webpage mode also has the crisp photo backdrop ready.
    if (source === 'webpage') {
      const preloadBlob = await fetchImageBlob(photoUrl)
      const preloadBitmap = await createImageBitmap(preloadBlob)
      lastPhotoCredit = findSamplePhotoByUrl(photoUrl)
      paintPhotoBackdrop(preloadBitmap, [preloadBitmap.width, preloadBitmap.height])
      preloadBitmap.close()
    }

    await activateSource(source, hasPaneOverride)
    if (!hasPaneOverride) {
      const vals = controls.getValues().glassPane
      applyPanePixelSize(vals.width, vals.height, true)
    }
    else {
      const [cw, ch] = getActiveCanvasCssSize()
      const parsed = parseHashState(readLocationQueryString(), SAMPLE_PHOTOS)
      if (parsed.glassPane?.width !== undefined || parsed.glassPane?.height !== undefined) {
        const vals = controls.getValues().glassPane
        applyPanePixelSize(vals.width, vals.height, true)
      }
      else {
        controls.syncPaneSize(interaction.paneHalfSize[0] * 2 * cw, interaction.paneHalfSize[1] * 2 * ch)
      }
    }
    bootstrapped = true
    if (readLocationQueryString())
      flushHashState()

    attachCanvasInteraction({
      canvas,
      dropOverlay,
      state: interaction,
      getControls: () => controls.getValues(),
      isPassthroughMode: () => activeSourceKind === 'dom' || activeSourceKind === 'webpage',
      onPaneResizeCommit: (width, height) => controls.syncPaneSize(width, height),
      onInteractionCommit: () => scheduleHashSync(),
      onMediaFile: file => void loadMediaFile(file),
    })

    window.addEventListener('hashchange', () => {
      void applyLiveHashChange()
    })

    const resizeObserver = new ResizeObserver(() => {
      scheduleLayoutUpdate()
      if (bootstrapped) {
        const vals = controls.getValues().glassPane
        applyPanePixelSize(vals.width, vals.height, true)
      }
    })
    resizeObserver.observe(document.body)
    resizeObserver.observe(topbarEl)
    resizeObserver.observe(hudEl)
    const dialRoot = controls.getRootElement()
    resizeObserver.observe(dialRoot)
    window.addEventListener('resize', () => {
      scheduleLayoutUpdate()
      const vals = controls.getValues().glassPane
      applyPanePixelSize(vals.width, vals.height, true)
    })
    scheduleLayoutUpdate()
  }
  catch (err) {
    const message = err instanceof Error
      ? err.message
      : String(err)
    errorMessage.textContent = `${message}. Please open in Chrome, Edge, or Safari with WebGPU enabled.`
    errorBanner.hidden = false
  }
}

void bootstrap()
