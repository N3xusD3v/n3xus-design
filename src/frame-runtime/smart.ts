import { DOOP_ATTR } from '../../shared/doopAttrs'
import { MAX_SMART_LAYERS, smartTracks, type SmartDirection, type SmartLayer } from '../../shared/smartAnimate'
import { designRect } from './geometry'

/* Smart animate's half inside a screen (shared/smartAnimate.ts has the
   model). The player asks each of the two screens for its layers
   (`doop:smart-scan`), carries each list into the other screen's
   coordinates, and tells each to play (`doop:smart-play`): this screen's
   layers move between where they are and where their pair is. A newer
   navigation finishes them at once (`doop:smart-stop`). */

/** never layers: what draws nothing or is not the design's */
const SKIPPED = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TEMPLATE', 'NOSCRIPT', 'TITLE', 'HEAD', 'BASE'])
/** layers whose inside is not walked: their parts are not boxes of the page */
const OPAQUE = new Set(['svg', 'SVG', 'IFRAME', 'CANVAS', 'VIDEO', 'PICTURE', 'SELECT', 'OBJECT', 'EMBED'])

let running: Animation[] = []

/* The name Figma would match a layer by: the one it was given in the Layers
   panel, else its id, else the id Doop stamped on it. */
function layerName(el: Element): string {
  return el.getAttribute(DOOP_ATTR.name) || el.id || el.getAttribute(DOOP_ATTR.id) || ''
}

/**
 * Every layer of the document in tree order (parents before children), with
 * the element each key names. A named layer is keyed by its name; any other
 * by its place below the nearest named one (tag and index among siblings of
 * that tag), as a duplicated screen's unchanged layers share. A key two
 * layers share pairs neither.
 */
function readLayers(): { layers: SmartLayer[]; elements: Map<string, Element> } {
  const layers: SmartLayer[] = []
  const elements = new Map<string, Element>()
  const shared = new Set<string>()
  const walk = (parent: Element, parentKey: string) => {
    const seen = new Map<string, number>()
    for (const el of parent.children) {
      if (layers.length >= MAX_SMART_LAYERS) return
      if (SKIPPED.has(el.tagName)) continue
      const cs = getComputedStyle(el)
      if (cs.display === 'none') continue
      const tag = el.tagName.toLowerCase()
      const index = seen.get(tag) ?? 0
      seen.set(tag, index + 1)
      const name = layerName(el)
      const key = name ? `#${name}` : `${parentKey}/${tag}:${index}`
      if (elements.has(key)) shared.add(key)
      elements.set(key, el)
      layers.push({
        key,
        parent: parentKey,
        rect: designRect(el),
        movable:
          cs.display !== 'inline' &&
          cs.display !== 'contents' &&
          cs.translate === 'none' &&
          cs.scale === 'none' &&
          !(el instanceof SVGElement && tag !== 'svg'),
        style: {
          opacity: cs.opacity,
          backgroundColor: cs.backgroundColor,
          color: cs.color,
          borderRadius: cs.borderRadius,
        },
      })
      if (!OPAQUE.has(el.tagName)) walk(el, key)
    }
  }
  if (document.body) walk(document.body, '')
  if (!shared.size) return { layers, elements }
  for (const key of shared) elements.delete(key)
  return { layers: layers.filter((l) => !shared.has(l.key)), elements }
}

export function smartScan(): SmartLayer[] {
  return readLayers().layers
}

/** Finish what is running: each layer ends where its design puts it. */
export function smartStop(): void {
  const done = running
  running = []
  for (const a of done) a.cancel()
}

/** Play this screen's half: `others` are the other screen's layers, in this
 *  screen's design px. */
export function smartPlay(others: SmartLayer[], direction: SmartDirection, duration: number, easing: string): void {
  smartStop()
  if (!Number.isFinite(duration) || duration <= 0) return
  const { layers, elements } = readLayers()
  /* the screen arriving ends as designed; the one leaving holds its end
     until the player takes it away */
  const fill: FillMode = direction === 'in' ? 'backwards' : 'forwards'
  for (const track of smartTracks(layers, others, direction)) {
    const el = elements.get(track.key)
    if (!el) continue
    try {
      running.push(el.animate(track.keyframes, { duration, easing, fill }))
    } catch {
      /* a value this engine cannot animate: that layer simply cross-fades */
    }
  }
  const mine = running
  void Promise.all(mine.map((a) => a.finished.catch(() => undefined))).then(() => {
    if (running !== mine || direction === 'out') return
    running = []
  })
}
