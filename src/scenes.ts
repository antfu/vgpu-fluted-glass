// @env browser

export interface MountedScene {
  element: HTMLElement
  destroy: () => void
}

const DOM_PALETTES: ReadonlyArray<{ name: string, bg: string, orb: string, accent: string }> = [
  {
    name: 'Botanical',
    bg: 'radial-gradient(circle at 22% 18%, #6d7c49 0%, transparent 48%), radial-gradient(circle at 78% 36%, #be5b64 0%, transparent 46%), radial-gradient(circle at 26% 78%, #3fa888 0%, transparent 46%), radial-gradient(circle at 78% 82%, #295978 0%, transparent 52%), #11151a',
    orb: 'linear-gradient(135deg, #fde68a 0%, #fb7185 52%, #38bdf8 100%)',
    accent: '#6ee7b7',
  },
  {
    name: 'Sunset',
    bg: 'radial-gradient(circle at 24% 20%, #d97706 0%, transparent 48%), radial-gradient(circle at 80% 34%, #db2777 0%, transparent 46%), radial-gradient(circle at 28% 82%, #7c3aed 0%, transparent 48%), radial-gradient(circle at 78% 84%, #1d4ed8 0%, transparent 50%), #120f1c',
    orb: 'linear-gradient(135deg, #fef08a 0%, #f97316 50%, #ec4899 100%)',
    accent: '#fbbf24',
  },
  {
    name: 'Cobalt',
    bg: 'radial-gradient(circle at 25% 18%, #0284c7 0%, transparent 48%), radial-gradient(circle at 76% 42%, #4f46e5 0%, transparent 48%), radial-gradient(circle at 30% 80%, #14b8a6 0%, transparent 46%), radial-gradient(circle at 82% 84%, #0f172a 0%, transparent 54%), #080d18',
    orb: 'linear-gradient(135deg, #bae6fd 0%, #38bdf8 50%, #818cf8 100%)',
    accent: '#38bdf8',
  },
  {
    name: 'Editorial',
    bg: 'radial-gradient(circle at 24% 20%, #d6b692 0%, transparent 48%), radial-gradient(circle at 78% 36%, #b4533c 0%, transparent 46%), radial-gradient(circle at 28% 78%, #657b66 0%, transparent 48%), radial-gradient(circle at 82% 84%, #3c3a47 0%, transparent 54%), #191716',
    orb: 'linear-gradient(135deg, #fef3c7 0%, #f59e0b 52%, #e11d48 100%)',
    accent: '#fed7aa',
  },
]

/**
 * Mounts an interactive editorial HTML/CSS poster directly inside the stage
 * so users can edit text, switch color palettes, toggle chips, and adjust the
 * accent orb right underneath the live WebGPU fluted glass pane.
 */
export function mountInteractiveDomScene(
  container: HTMLElement,
  onMutate: () => void,
): MountedScene {
  let paletteIndex = 0
  let issueNumber = 8
  const root = document.createElement('div')
  root.className = 'dom-poster'
  root.style.background = DOM_PALETTES[0]!.bg

  root.innerHTML = [
    '<div class="dom-poster-top">',
    '  <div class="dom-issue-ctl">',
    '    <button type="button" class="dom-mini-btn" data-issue="-1" title="Previous issue">-</button>',
    '    <span class="dom-issue-label">NO. 08 · INTERACTIVE DOM</span>',
    '    <button type="button" class="dom-mini-btn" data-issue="1" title="Next issue">+</button>',
    '  </div>',
    '  <div class="dom-palette-row" role="group" aria-label="Color palette">',
    '    <button type="button" class="dom-swatch is-active" data-palette="0" style="background:#3fa888" title="Botanical"></button>',
    '    <button type="button" class="dom-swatch" data-palette="1" style="background:#f97316" title="Sunset"></button>',
    '    <button type="button" class="dom-swatch" data-palette="2" style="background:#38bdf8" title="Cobalt"></button>',
    '    <button type="button" class="dom-swatch" data-palette="3" style="background:#d6b692" title="Editorial"></button>',
    '  </div>',
    '</div>',
    '<div class="dom-poster-hero">',
    '  <h1 class="dom-poster-title" contenteditable="true" spellcheck="false">Summer<br />Light</h1>',
    '  <p class="dom-poster-sub" contenteditable="true" spellcheck="false">Click outside the glass to edit this headline, switch palettes, or toggle tags live.</p>',
    '</div>',
    '<div class="dom-poster-widget">',
    '  <div class="dom-widget-row">',
    '    <div class="dom-chip-row">',
    '      <button type="button" class="dom-chip is-on" data-chip>WebGPU</button>',
    '      <button type="button" class="dom-chip is-on" data-chip>WGSL Optics</button>',
    '      <button type="button" class="dom-chip" data-chip>DialKit</button>',
    '    </div>',
    '    <div class="dom-orb" aria-hidden="true"></div>',
    '  </div>',
    '  <label class="dom-slider-row">',
    '    <span>Orb Glow</span>',
    '    <input type="range" class="dom-orb-slider" min="60" max="150" value="108" />',
    '  </label>',
    '</div>',
    '<div class="dom-poster-footer">',
    '  <span>THE SAME SUNSHINE · A BRIGHTER SEASON</span>',
    '  <span>DOM-IN-CANVAS</span>',
    '</div>',
  ].join('')

  const issueLabel = root.querySelector<HTMLElement>('.dom-issue-label')!
  const orbEl = root.querySelector<HTMLElement>('.dom-orb')!
  const orbSlider = root.querySelector<HTMLInputElement>('.dom-orb-slider')!
  const swatches = Array.from(root.querySelectorAll<HTMLButtonElement>('.dom-swatch'))

  function applyPalette(idx: number): void {
    paletteIndex = ((idx % DOM_PALETTES.length) + DOM_PALETTES.length) % DOM_PALETTES.length
    const p = DOM_PALETTES[paletteIndex]!
    root.style.background = p.bg
    orbEl.style.background = p.orb
    swatches.forEach((btn, i) => btn.classList.toggle('is-active', i === paletteIndex))
    onMutate()
  }

  function onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null
    if (!target)
      return
    const swatch = target.closest<HTMLButtonElement>('[data-palette]')
    if (swatch) {
      applyPalette(Number(swatch.dataset.palette ?? 0))
      return
    }
    const issueBtn = target.closest<HTMLButtonElement>('[data-issue]')
    if (issueBtn) {
      issueNumber = Math.max(1, Math.min(99, issueNumber + Number(issueBtn.dataset.issue ?? 0)))
      issueLabel.textContent = `NO. ${String(issueNumber).padStart(2, '0')} · INTERACTIVE DOM`
      onMutate()
      return
    }
    const chip = target.closest<HTMLButtonElement>('[data-chip]')
    if (chip) {
      chip.classList.toggle('is-on')
      onMutate()
    }
  }

  function onOrbInput(): void {
    const size = Number(orbSlider.value)
    orbEl.style.width = `${size}px`
    orbEl.style.height = `${size}px`
    onMutate()
  }

  root.addEventListener('click', onClick)
  root.addEventListener('input', onMutate)
  orbSlider.addEventListener('input', onOrbInput)

  container.replaceChildren(root)
  applyPalette(0)

  return {
    element: root,
    destroy: () => {
      root.removeEventListener('click', onClick)
      root.removeEventListener('input', onMutate)
      orbSlider.removeEventListener('input', onOrbInput)
      root.remove()
    },
  }
}
