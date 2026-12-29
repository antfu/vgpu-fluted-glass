// @env browser
import type { GlassSource, GlassSourceDrawable, Vec2 } from './types'

export interface DomSourceOptions {
  /** Logical CSS width in pixels. Defaults to element's bounding width. */
  width?: number
  /** Logical CSS height in pixels. Defaults to element's bounding height. */
  height?: number
  /** Raster scale factor (defaults to min(devicePixelRatio, 1.5)). */
  scale?: number
  /** Additional CSS injected inside the SVG `<foreignObject>`. */
  cssText?: string
  /** Include all readable same-origin document stylesheets (default: true). */
  includeDocumentStyles?: boolean
  /** CSS selector for elements excluded from rasterization (e.g. glass overlay). */
  ignoreSelector?: string
  /** Background CSS applied behind the root `<foreignObject>` container. */
  backgroundCss?: string
  /** Source label for debugging/exports. */
  label?: string
}

export interface DomGlassSource extends GlassSource {
  refresh: () => Promise<void>
}

const imageDataUrlCache = new Map<string, string>()
let cachedStylesSheetCount = -1
let cachedSameOriginStyles = ''

function collectSameOriginStyles(): string {
  const sheetCount = document.styleSheets.length
  if (sheetCount === cachedStylesSheetCount && cachedSameOriginStyles)
    return cachedSameOriginStyles

  const chunks: string[] = []
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules
      if (!rules)
        continue
      for (const rule of Array.from(rules)) {
        const text = rule.cssText
        if (text.startsWith('@import'))
          continue
        chunks.push(text)
      }
    }
    catch {
      // Skip cross-origin stylesheets safely.
    }
  }
  cachedStylesSheetCount = sheetCount
  cachedSameOriginStyles = chunks.join('\n')
  return cachedSameOriginStyles
}

function inlineLoadedImage(srcImg: HTMLImageElement, dstImg: HTMLImageElement): void {
  const src = srcImg.currentSrc || srcImg.src
  if (!src || src.startsWith('data:'))
    return
  const cached = imageDataUrlCache.get(src)
  if (cached) {
    dstImg.setAttribute('src', cached)
    dstImg.removeAttribute('srcset')
    return
  }
  if (!srcImg.complete || srcImg.naturalWidth <= 0 || srcImg.naturalHeight <= 0)
    return
  try {
    const tmp = document.createElement('canvas')
    const maxDim = 640
    const ratio = Math.min(1, maxDim / Math.max(srcImg.naturalWidth, srcImg.naturalHeight))
    tmp.width = Math.max(1, Math.round(srcImg.naturalWidth * ratio))
    tmp.height = Math.max(1, Math.round(srcImg.naturalHeight * ratio))
    const ctx = tmp.getContext('2d')
    if (!ctx)
      return
    ctx.drawImage(srcImg, 0, 0, tmp.width, tmp.height)
    const dataUrl = tmp.toDataURL('image/jpeg', 0.85)
    imageDataUrlCache.set(src, dataUrl)
    dstImg.setAttribute('src', dataUrl)
    dstImg.removeAttribute('srcset')
  }
  catch {
    // Tainted cross-origin image: leave src untouched.
  }
}

function syncSelectElement(src: HTMLSelectElement, dst: HTMLSelectElement): void {
  const srcOpts = Array.from(src.options)
  const dstOpts = Array.from(dst.options)
  for (let j = 0; j < srcOpts.length && j < dstOpts.length; j++) {
    if (srcOpts[j]!.selected)
      dstOpts[j]!.setAttribute('selected', 'selected')
    else
      dstOpts[j]!.removeAttribute('selected')
  }
}

function syncInputElement(src: Element, dst: Element): void {
  if (src instanceof HTMLInputElement && dst instanceof HTMLInputElement) {
    if (src.type === 'checkbox' || src.type === 'radio')
      dst.toggleAttribute('checked', src.checked)
    else
      dst.setAttribute('value', src.value)
    return
  }
  if (src instanceof HTMLTextAreaElement && dst instanceof HTMLTextAreaElement) {
    dst.textContent = src.value
    return
  }
  if (src instanceof HTMLSelectElement && dst instanceof HTMLSelectElement)
    syncSelectElement(src, dst)
}

interface DirectCanvasBlit {
  canvas: HTMLCanvasElement
  left: number
  top: number
  width: number
  height: number
  radius: number
}

function collectVisibleCanvasBlits(root: HTMLElement, ignoreSelector?: string): DirectCanvasBlit[] {
  const rootRect = root === document.body
    ? { left: 0, top: 0 }
    : root.getBoundingClientRect()
  const blits: DirectCanvasBlit[] = []
  for (const src of Array.from(root.querySelectorAll('canvas'))) {
    if (ignoreSelector && src.closest(ignoreSelector))
      continue
    const computed = window.getComputedStyle(src)
    const rect = src.getBoundingClientRect()
    if (
      computed.display === 'none'
      || computed.visibility === 'hidden'
      || Number.parseFloat(computed.opacity) <= 0
      || rect.width <= 0
      || rect.height <= 0
    ) {
      continue
    }
    const radius = Number.parseFloat(computed.borderTopLeftRadius)
      || Number.parseFloat(window.getComputedStyle(src.parentElement ?? src).borderTopLeftRadius)
      || 0
    blits.push({
      canvas: src,
      left: rect.left - rootRect.left,
      top: rect.top - rootRect.top,
      width: rect.width,
      height: rect.height,
      radius,
    })
  }
  return blits
}

function drawRoundedCanvasBlit(ctx: CanvasRenderingContext2D, blit: DirectCanvasBlit): void {
  ctx.save()
  if (blit.radius > 0.5) {
    const r = Math.min(blit.radius, blit.width * 0.5, blit.height * 0.5)
    ctx.beginPath()
    ctx.roundRect(blit.left, blit.top, blit.width, blit.height, r)
    ctx.clip()
  }
  ctx.drawImage(blit.canvas, blit.left, blit.top, blit.width, blit.height)
  ctx.restore()
}

function syncCanvasElement(_src: HTMLCanvasElement, dst: HTMLCanvasElement): void {
  // Visible canvases are composited directly via hardware-accelerated ctx.drawImage()
  // instead of synchronously JPEG-encoding them into the SVG <foreignObject> XML string.
  dst.style.visibility = 'hidden'
}

/**
 * Copy live form values, inlined images, and `<canvas>` snapshots into the cloned DOM
 * before XML serialization so `<foreignObject>` reflects every interactive state.
 */
function syncFormAndCanvasState(original: HTMLElement, clone: HTMLElement): void {
  const origInputs = original.querySelectorAll('input, textarea, select')
  const cloneInputs = clone.querySelectorAll('input, textarea, select')
  for (let i = 0; i < origInputs.length && i < cloneInputs.length; i++)
    syncInputElement(origInputs[i]!, cloneInputs[i]!)

  const origImages = original.querySelectorAll('img')
  const cloneImages = clone.querySelectorAll('img')
  for (let i = 0; i < origImages.length && i < cloneImages.length; i++)
    inlineLoadedImage(origImages[i]!, cloneImages[i]!)

  const origCanvases = original.querySelectorAll('canvas')
  const cloneCanvases = clone.querySelectorAll('canvas')
  for (let i = 0; i < origCanvases.length && i < cloneCanvases.length; i++)
    syncCanvasElement(origCanvases[i]!, cloneCanvases[i]!)
}

function cloneDomForSvg(element: HTMLElement, ignoreSelector?: string): HTMLElement {
  const clone = element.cloneNode(true) as HTMLElement
  syncFormAndCanvasState(element, clone)

  // Always strip script/noscript tags inside serialized SVG.
  for (const node of Array.from(clone.querySelectorAll('script, noscript')))
    node.remove()

  if (ignoreSelector) {
    for (const node of Array.from(clone.querySelectorAll(ignoreSelector)))
      node.remove()
  }

  // If cloning `document.body`, normalize it into a sized `<div>` so XHTML serialization stays valid.
  if (clone.tagName.toLowerCase() === 'body') {
    const wrapper = document.createElement('div')
    wrapper.className = clone.className
    wrapper.setAttribute('style', `${clone.getAttribute('style') ?? ''};width:100%;height:100%;position:relative;margin:0;padding:0;`)
    while (clone.firstChild)
      wrapper.appendChild(clone.firstChild)
    return wrapper
  }

  return clone
}

const FOREIGN_OBJECT_COMPAT_CSS = [
  '*, *::before, *::after { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
  '.dialkit-panel-inner { transform: none !important; background: #202021 !important; }',
].join('\n')

function buildForeignObjectSvg(
  element: HTMLElement,
  logicalW: number,
  logicalH: number,
  cssText: string,
  ignoreSelector?: string,
  backgroundCss?: string,
): string {
  const clone = cloneDomForSvg(element, ignoreSelector)
  const serialized = new XMLSerializer().serializeToString(clone)
  const mergedCss = [cssText, FOREIGN_OBJECT_COMPAT_CSS].filter(Boolean).join('\n')
  const safeCss = mergedCss.replaceAll(']]>', ']]]]><![CDATA[>')
  const styleBlock = safeCss
    ? `<style><![CDATA[${safeCss}]]></style>`
    : ''
  const bgStyle = backgroundCss
    ? `background:${backgroundCss};`
    : ''

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${logicalW}" height="${logicalH}" viewBox="0 0 ${logicalW} ${logicalH}">`,
    `<foreignObject width="100%" height="100%">`,
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${logicalW}px;height:${logicalH}px;margin:0;padding:0;overflow:hidden;position:relative;${bgStyle}">`,
    styleBlock,
    serialized,
    `</div>`,
    `</foreignObject>`,
    `</svg>`,
  ].join('')
}

async function decodeSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`
  const img = new Image()
  img.decoding = 'async'
  img.src = dataUrl
  await new Promise<void>((resolve, reject) => {
    function cleanup(): void {
      img.removeEventListener('load', onLoad)
      img.removeEventListener('error', onError)
    }
    function onLoad(): void {
      cleanup()
      resolve()
    }
    function onError(): void {
      cleanup()
      reject(new Error('SVG DOM rasterization failed'))
    }
    img.addEventListener('load', onLoad)
    img.addEventListener('error', onError)
  })
  return img
}

function isIgnoredMutation(mutation: MutationRecord, ignoreSelector?: string): boolean {
  if (!ignoreSelector)
    return false
  const target = mutation.target
  const el = target instanceof Element
    ? target
    : target.parentElement
  return Boolean(el?.closest(ignoreSelector))
}

/**
 * DOM-in-Canvas source: rasterizes a live HTML/CSS element into an offscreen 2D canvas
 * via SVG `<foreignObject>`. Automatically tracks mutations, form inputs, clicks,
 * and resizes so interactive HTML elements underneath the glass stay in sync.
 */
export function createDomSource(
  element: HTMLElement,
  options: DomSourceOptions = {},
): DomGlassSource {
  const includeDocStyles = options.includeDocumentStyles ?? true
  const scale = options.scale ?? Math.min(window.devicePixelRatio || 1, 1.5)
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')!
  let dirty = true
  let disposed = false
  let debounceTimer: number | null = null
  let pendingRender = false
  let rendering = false

  function resolveLogicalSize(): Vec2 {
    if (options.width && options.height)
      return [options.width, options.height]
    if (element === document.body) {
      return [
        Math.max(320, window.innerWidth),
        Math.max(240, window.innerHeight),
      ]
    }
    const rect = element.getBoundingClientRect()
    return [
      Math.max(240, Math.round(rect.width || element.offsetWidth || 900)),
      Math.max(240, Math.round(rect.height || element.offsetHeight || 1100)),
    ]
  }

  function syncCanvasSize(logicalW: number, logicalH: number): void {
    const targetW = Math.max(2, Math.round(logicalW * scale))
    const targetH = Math.max(2, Math.round(logicalH * scale))
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW
      canvas.height = targetH
    }
  }

  const [initW, initH] = resolveLogicalSize()
  syncCanvasSize(initW, initH)
  ctx.fillStyle = '#09090b'
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  async function refresh(): Promise<void> {
    if (disposed)
      return
    if (rendering) {
      pendingRender = true
      return
    }
    rendering = true
    try {
      const [logicalW, logicalH] = resolveLogicalSize()
      syncCanvasSize(logicalW, logicalH)
      const canvasBlits = collectVisibleCanvasBlits(element, options.ignoreSelector)
      const docCss = includeDocStyles
        ? collectSameOriginStyles()
        : ''
      const combinedCss = [docCss, options.cssText ?? ''].filter(Boolean).join('\n')
      // When direct canvas blits are present, keep <foreignObject> background transparent so
      // the crisp hardware-blitted photo canvas underneath shows cleanly behind UI panels.
      const foBackground = canvasBlits.length > 0
        ? 'transparent'
        : options.backgroundCss
      const dataUrl = buildForeignObjectSvg(
        element,
        logicalW,
        logicalH,
        combinedCss,
        options.ignoreSelector,
        foBackground,
      )
      const img = await decodeSvgImage(dataUrl)
      if (disposed)
        return
      ctx.save()
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.fillStyle = '#09090b'
      ctx.fillRect(0, 0, logicalW, logicalH)
      for (const blit of canvasBlits)
        drawRoundedCanvasBlit(ctx, blit)
      ctx.drawImage(img, 0, 0, logicalW, logicalH)
      ctx.restore()
      dirty = true
    }
    catch (err) {
      console.error('[vgpu-fluted-glass] DOM rasterization failed:', err)
    }
    finally {
      rendering = false
      if (pendingRender && !disposed) {
        pendingRender = false
        scheduleRefresh(160)
      }
    }
  }

  function scheduleRefresh(delayMs = 160): void {
    if (disposed)
      return
    // Never stall the main thread with DOM rasterization while actively dragging the glass sheet.
    if (document.documentElement.classList.contains('is-dragging-glass'))
      return
    if (debounceTimer !== null)
      window.clearTimeout(debounceTimer)
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null
      if (!disposed && !document.documentElement.classList.contains('is-dragging-glass'))
        void refresh()
    }, delayMs)
  }

  const observer = new MutationObserver((mutations) => {
    const relevant = mutations.some(m => !isIgnoredMutation(m, options.ignoreSelector))
    if (relevant)
      scheduleRefresh(180)
  })
  observer.observe(element, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
  })

  function onDomInteraction(event: Event): void {
    if (options.ignoreSelector && event.target instanceof Element && event.target.closest(options.ignoreSelector))
      return
    scheduleRefresh(120)
  }

  function onResize(): void {
    scheduleRefresh(120)
  }

  element.addEventListener('input', onDomInteraction, true)
  element.addEventListener('change', onDomInteraction, true)
  element.addEventListener('scroll', onDomInteraction, true)
  window.addEventListener('resize', onResize)

  const resizeObserver = new ResizeObserver(onResize)
  resizeObserver.observe(element)

  void refresh()

  return {
    kind: 'live',
    label: options.label ?? 'dom-in-canvas',
    getSize: () => [canvas.width, canvas.height],
    getFrame: (): GlassSourceDrawable | null => {
      if (!dirty)
        return null
      dirty = false
      return canvas
    },
    refresh,
    dispose: () => {
      disposed = true
      if (debounceTimer !== null)
        window.clearTimeout(debounceTimer)
      observer.disconnect()
      resizeObserver.disconnect()
      element.removeEventListener('input', onDomInteraction, true)
      element.removeEventListener('change', onDomInteraction, true)
      element.removeEventListener('scroll', onDomInteraction, true)
      window.removeEventListener('resize', onResize)
    },
  }
}

/**
 * Full-webpage source: targets an entire live page or dashboard root (`document.body`
 * or an app shell), automatically ignoring `[data-fluted-ignore]` glass overlay elements.
 */
export function createWebpageSource(
  root: HTMLElement = document.body,
  options: Omit<DomSourceOptions, 'ignoreSelector'> & { ignoreSelector?: string } = {},
): DomGlassSource {
  const ignore = options.ignoreSelector
    ? `${options.ignoreSelector}, [data-fluted-ignore]`
    : '[data-fluted-ignore]'
  return createDomSource(root, {
    scale: options.scale ?? 1,
    ...options,
    includeDocumentStyles: true,
    ignoreSelector: ignore,
    backgroundCss: options.backgroundCss ?? 'radial-gradient(circle at 50% 35%, #16161c 0%, #09090b 70%)',
    label: options.label ?? 'webpage',
  })
}
