// @env browser
import type { GlassMode, GlassOverlaySettings, InteractionState } from './types'

export interface OverlayController {
  sync: (
    overlay: GlassOverlaySettings,
    mode: GlassMode,
    interaction: InteractionState,
    cornerRadius: number,
  ) => void
}

interface OverlayBox {
  left: number
  top: number
  width: number
  height: number
  radiusPx: number
}

const REF_HEIGHT_PX = 760

function computeOverlayBox(
  overlay: GlassOverlaySettings,
  mode: GlassMode,
  interaction: InteractionState,
  cornerRadius: number,
  stageW: number,
  stageH: number,
  displayHeightPx = stageH,
): OverlayBox {
  if (!overlay.clipToGlass || mode === 'full') {
    return {
      left: 0,
      top: 0,
      width: stageW,
      height: stageH,
      radiusPx: 0,
    }
  }

  if (mode === 'split-h') {
    const top = interaction.splitPos * stageH
    return {
      left: 0,
      top,
      width: stageW,
      height: Math.max(0, stageH - top),
      radiusPx: 0,
    }
  }

  if (mode === 'split-v') {
    const left = interaction.splitPos * stageW
    return {
      left,
      top: 0,
      width: Math.max(0, stageW - left),
      height: stageH,
      radiusPx: 0,
    }
  }

  // Draggable pane mode: anchor overlay directly onto the glass sheet with matching physical corner radius.
  const [cx, cy] = interaction.paneCenter
  const [hw, hh] = interaction.paneHalfSize
  const boxW = hw * 2 * stageW
  const boxH = hh * 2 * stageH
  const exportScale = displayHeightPx > 0
    ? stageH / displayHeightPx
    : 1
  const radiusPx = Math.min(cornerRadius * REF_HEIGHT_PX * exportScale, Math.min(boxW, boxH) * 0.5)
  return {
    left: (cx - hw) * stageW,
    top: (cy - hh) * stageH,
    width: boxW,
    height: boxH,
    radiusPx,
  }
}

export function createGlassOverlayController(container: HTMLElement): OverlayController {
  const titleEl = document.createElement('div')
  titleEl.className = 'glass-overlay-title'

  const subtitleEl = document.createElement('div')
  subtitleEl.className = 'glass-overlay-subtitle'

  const ruleEl = document.createElement('div')
  ruleEl.className = 'glass-overlay-rule'

  const metaEl = document.createElement('div')
  metaEl.className = 'glass-overlay-meta'

  const footerEl = document.createElement('div')
  footerEl.className = 'glass-overlay-footer'

  const stackEl = document.createElement('div')
  stackEl.className = 'glass-overlay-stack'
  stackEl.append(titleEl, subtitleEl, ruleEl, metaEl, footerEl)
  container.append(stackEl)

  let lastSignature = ''
  let lastBoxKey = ''
  let lastStyleKey = ''
  let cachedParent: HTMLElement | null = null
  let cachedStageW = 0
  let cachedStageH = 0

  const parentResizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0]
    if (!entry)
      return
    cachedStageW = entry.contentRect.width
    cachedStageH = entry.contentRect.height
  })

  function ensureParentObserved(parent: HTMLElement | null): void {
    if (parent === cachedParent)
      return
    parentResizeObserver.disconnect()
    cachedParent = parent
    if (parent) {
      cachedStageW = parent.clientWidth
      cachedStageH = parent.clientHeight
      parentResizeObserver.observe(parent)
    }
  }

  function sync(
    overlay: GlassOverlaySettings,
    mode: GlassMode,
    interaction: InteractionState,
    cornerRadius: number,
  ): void {
    if (overlay.style === 'none' || overlay.opacity <= 0.005) {
      if (!container.hidden)
        container.hidden = true
      return
    }

    if (container.hidden)
      container.hidden = false

    const parent = container.parentElement
    ensureParentObserved(parent)
    const stageW = cachedStageW
    const stageH = cachedStageH
    if (stageW <= 0 || stageH <= 0)
      return

    const box = computeOverlayBox(overlay, mode, interaction, cornerRadius, stageW, stageH)
    const leftStr = box.left.toFixed(1)
    const topStr = box.top.toFixed(1)
    const widthStr = box.width.toFixed(1)
    const heightStr = box.height.toFixed(1)
    const radiusStr = box.radiusPx.toFixed(1)
    const boxKey = `${leftStr}|${topStr}|${widthStr}|${heightStr}|${radiusStr}`
    if (boxKey !== lastBoxKey) {
      lastBoxKey = boxKey
      container.style.left = '0px'
      container.style.top = '0px'
      container.style.transform = `translate3d(${leftStr}px, ${topStr}px, 0)`
      container.style.width = `${widthStr}px`
      container.style.height = `${heightStr}px`
      container.style.borderRadius = `${radiusStr}px`
    }

    const styleKey = `${overlay.color}|${overlay.opacity}|${overlay.style}`
    if (styleKey !== lastStyleKey) {
      lastStyleKey = styleKey
      container.style.color = overlay.color
      container.style.opacity = String(overlay.opacity)
      container.dataset.style = overlay.style
    }

    const sig = `${overlay.style}|${overlay.title}|${overlay.subtitle}|${overlay.meta}|${overlay.footer}`
    if (sig !== lastSignature) {
      lastSignature = sig
      titleEl.textContent = overlay.title
      subtitleEl.textContent = overlay.subtitle
      metaEl.textContent = overlay.meta
      footerEl.textContent = overlay.footer
      titleEl.hidden = !overlay.title.trim()
      subtitleEl.hidden = !overlay.subtitle.trim()
      metaEl.hidden = !overlay.meta.trim()
      footerEl.hidden = !overlay.footer.trim()
      ruleEl.hidden = !overlay.meta.trim() && !overlay.subtitle.trim()
    }
  }

  return { sync }
}

function drawMultilineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  lineHeight: number,
  maxWidth: number,
): number {
  const words = text.trim().split(/\s+/)
  let line = ''
  let cursorY = y

  for (const word of words) {
    const candidate = line
      ? `${line} ${word}`
      : word
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY)
      line = word
      cursorY += lineHeight
    }
    else {
      line = candidate
    }
  }
  if (line) {
    ctx.fillText(line, x, cursorY)
    cursorY += lineHeight
  }
  return cursorY
}

function drawMinimalOverlay(ctx: CanvasRenderingContext2D, box: OverlayBox, overlay: GlassOverlaySettings, scale: number): void {
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const cx = box.left + box.width * 0.5
  const cy = box.top + box.height * 0.5
  ctx.font = `300 ${Math.round(58 * scale)}px Georgia, "Times New Roman", serif`
  ctx.fillText(overlay.title, cx, cy - 12 * scale)
  if (overlay.subtitle) {
    ctx.font = `500 ${Math.round(13 * scale)}px -apple-system, BlinkMacSystemFont, sans-serif`
    ctx.fillText(overlay.subtitle.toUpperCase(), cx, cy + 32 * scale)
  }
}

function drawEditorialOverlay(ctx: CanvasRenderingContext2D, box: OverlayBox, overlay: GlassOverlaySettings, scale: number): void {
  const padX = Math.max(24, box.width * 0.065)
  const padY = Math.max(24, box.height * 0.09)
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const x = box.left + padX
  let y = box.top + padY
  const maxW = Math.min(box.width * 0.56, 360 * scale)

  if (overlay.title) {
    const titleSize = Math.round((overlay.style === 'badge'
      ? 32
      : 62) * scale)
    ctx.font = `400 ${titleSize}px Georgia, "Times New Roman", serif`
    y = drawMultilineText(ctx, overlay.title, x, y, titleSize * 1.02, maxW) + 16 * scale
  }
  if (overlay.subtitle) {
    const subSize = Math.round(13 * scale)
    ctx.font = `500 ${subSize}px -apple-system, BlinkMacSystemFont, sans-serif`
    y = drawMultilineText(ctx, overlay.subtitle.toUpperCase(), x, y, subSize * 1.45, maxW) + 10 * scale
  }
  if (overlay.meta) {
    ctx.lineWidth = Math.max(1, 1.5 * scale)
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 28 * scale, y)
    ctx.stroke()
    y += 14 * scale
    const metaSize = Math.round(12 * scale)
    ctx.font = `500 ${metaSize}px -apple-system, BlinkMacSystemFont, sans-serif`
    y = drawMultilineText(ctx, overlay.meta, x, y, metaSize * 1.4, maxW) + 16 * scale
  }
  if (overlay.footer) {
    const footSize = Math.round(12 * scale)
    ctx.font = `500 ${footSize}px -apple-system, BlinkMacSystemFont, sans-serif`
    drawMultilineText(ctx, overlay.footer.toUpperCase(), x, Math.min(y, box.top + box.height - padY - footSize * 3), footSize * 1.4, maxW)
  }
}

/**
 * Composites the glass text/design overlay onto an exported full-resolution PNG canvas.
 */
export function drawOverlayToExportCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  overlay: GlassOverlaySettings,
  mode: GlassMode,
  interaction: InteractionState,
  cornerRadius: number,
  displayHeightPx = height,
): void {
  if (overlay.style === 'none' || overlay.opacity <= 0.005)
    return

  const box = computeOverlayBox(overlay, mode, interaction, cornerRadius, width, height, displayHeightPx)
  const scale = Math.min(box.width, box.height) / 560

  ctx.save()
  ctx.beginPath()
  ctx.roundRect(box.left, box.top, box.width, box.height, box.radiusPx)
  ctx.clip()

  ctx.globalAlpha = overlay.opacity
  ctx.fillStyle = overlay.color
  ctx.strokeStyle = overlay.color
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)'
  ctx.shadowBlur = 18 * scale

  if (overlay.style === 'minimal')
    drawMinimalOverlay(ctx, box, overlay, scale)
  else
    drawEditorialOverlay(ctx, box, overlay, scale)

  ctx.restore()
}
