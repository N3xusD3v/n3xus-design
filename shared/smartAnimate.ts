/**
 * Smart animate: the prototype transition that moves the layers two screens
 * share from where they are on the screen being left to where they are on
 * the screen arriving, as Figma's Smart Animate does. Spec:
 * .context/specs/prototyping.md ("Smart animate").
 *
 * The screens are two sandboxed documents, so the browser's View Transitions
 * cannot pair their elements. Each screen's runtime lists its layers instead
 * (`SmartLayer`, src/frame-runtime/smart.ts), keyed as Figma matches layers:
 * by name, else by place in the hierarchy below the nearest named layer. The
 * player carries each list into the other screen's coordinates, and each
 * runtime plays its half with the Web Animations API: the arriving screen's
 * layers start where their pair was and settle where they are, the leaving
 * screen's layers travel to where their pair is, and the player fades the
 * leaving screen out on top. Matched layers therefore move and morph as one,
 * layers only one screen has cross-fade, and the arriving screen ends exactly
 * as designed.
 *
 * Pure: shared by the player and the frame runtime, tested on its own.
 */

/** A rect in a screen's design px. */
export interface SmartRect {
  x: number
  y: number
  width: number
  height: number
}

/** The look of a layer that smart animate blends between its two screens. */
export interface SmartStyle {
  opacity: string
  backgroundColor: string
  color: string
  borderRadius: string
}

/** One layer of a screen, as its runtime reports it. */
export interface SmartLayer {
  /** the layer's name, or its place below the nearest named layer */
  key: string
  /** the key of the nearest layer around it; '' at the top */
  parent: string
  rect: SmartRect
  /** false where a translate and scale cannot apply (an inline box, a
   *  layer that sets its own `translate` or `scale`): it rides along with
   *  the layers around it and only its look is blended */
  movable: boolean
  style: SmartStyle
}

/** Which half of the transition a screen plays. */
export type SmartDirection = 'in' | 'out'

/** One layer's animation, as two keyframes. */
export interface SmartTrack {
  key: string
  keyframes: [Keyframe, Keyframe]
}

/** more layers than this and a screen is listed no further */
export const MAX_SMART_LAYERS = 1500
const MAX_KEY = 512
const MAX_STYLE = 200
/** a move or resize smaller than this (px, or a scale this close to 1) is none */
const STILL_PX = 0.5
const STILL_SCALE = 0.002
/** a box thinner than this cannot be scaled to its pair */
const MIN_SIDE = 0.5
const MAX_SCALE = 100

/** x' = sx·x + bx, y' = sy·y + by: what a translate plus a scale does to a point */
interface Mapping {
  sx: number
  sy: number
  bx: number
  by: number
}

const IDENTITY: Mapping = { sx: 1, sy: 1, bx: 0, by: 0 }

/** The mapping that carries rect `from` onto rect `to`. */
function rectMapping(from: SmartRect, to: SmartRect): Mapping | null {
  if (from.width < MIN_SIDE || from.height < MIN_SIDE || to.width < MIN_SIDE || to.height < MIN_SIDE) {
    const bx = to.x - from.x
    const by = to.y - from.y
    return { sx: 1, sy: 1, bx, by }
  }
  const sx = to.width / from.width
  const sy = to.height / from.height
  if (sx > MAX_SCALE || sy > MAX_SCALE || sx < 1 / MAX_SCALE || sy < 1 / MAX_SCALE) return null
  return { sx, sy, bx: to.x - sx * from.x, by: to.y - sy * from.y }
}

/** outer∘inner: apply inner, then outer */
function compose(outer: Mapping, inner: Mapping): Mapping {
  return {
    sx: outer.sx * inner.sx,
    sy: outer.sy * inner.sy,
    bx: outer.sx * inner.bx + outer.bx,
    by: outer.sy * inner.by + outer.by,
  }
}

function invert(m: Mapping): Mapping {
  return { sx: 1 / m.sx, sy: 1 / m.sy, bx: -m.bx / m.sx, by: -m.by / m.sy }
}

function isStill(m: Mapping): boolean {
  return (
    Math.abs(m.sx - 1) < STILL_SCALE &&
    Math.abs(m.sy - 1) < STILL_SCALE &&
    Math.abs(m.bx) < STILL_PX &&
    Math.abs(m.by) < STILL_PX
  )
}

const round = (n: number, places: number) => {
  const f = 10 ** places
  return Math.round(n * f) / f
}

/** The CSS `translate` and `scale` that make `m`, scaling about the centre
 *  of `rect` (a layer's transform-origin by default). */
function cssOf(m: Mapping, rect: SmartRect): Keyframe {
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  const dx = m.bx - (1 - m.sx) * cx
  const dy = m.by - (1 - m.sy) * cy
  return { translate: `${round(dx, 2)}px ${round(dy, 2)}px`, scale: `${round(m.sx, 4)} ${round(m.sy, 4)}` }
}

const AT_REST: Keyframe = { translate: '0px 0px', scale: '1 1' }

const STYLE_PROPERTIES: (keyof SmartStyle)[] = ['opacity', 'backgroundColor', 'color', 'borderRadius']

/**
 * What a screen plays: one track for each of its layers that has a pair in
 * `others` (the other screen's layers, already in this screen's design px)
 * and moves, resizes or changes its look. `in` starts each layer at its
 * pair and ends where it is; `out` starts where it is and ends at its pair.
 *
 * A layer's translate and scale ride on those of the layers around it, so a
 * layer inside a moving layer gets only the part of its move the outer one
 * does not already give it: both ends land exactly where they should.
 */
export function smartTracks(own: SmartLayer[], others: SmartLayer[], direction: SmartDirection): SmartTrack[] {
  const pairs = new Map(others.map((l) => [l.key, l]))
  /* what each listed layer's box already undergoes at the displaced end,
     from the layers around it; parents come before their children */
  const carried = new Map<string, Mapping>()
  const tracks: SmartTrack[] = []
  for (const layer of own) {
    const outer = carried.get(layer.parent) ?? IDENTITY
    const pair = pairs.get(layer.key)
    const whole = pair ? rectMapping(layer.rect, pair.rect) : null
    let step: Mapping | null = null
    if (layer.movable && whole) {
      step = compose(invert(outer), whole)
      if (isStill(step)) step = null
    }
    carried.set(layer.key, step ? compose(outer, step) : outer)
    if (!pair) continue
    const displaced: Keyframe = step ? cssOf(step, layer.rect) : {}
    const rest: Keyframe = step ? { ...AT_REST } : {}
    for (const p of STYLE_PROPERTIES) {
      if (layer.style[p] === pair.style[p]) continue
      displaced[p] = pair.style[p]
      rest[p] = layer.style[p]
    }
    if (!Object.keys(displaced).length) continue
    tracks.push({ key: layer.key, keyframes: direction === 'in' ? [displaced, rest] : [rest, displaced] })
  }
  return tracks
}

/** A screen's box on the player's stage and the scale it is drawn at. */
export interface SmartScreen {
  left: number
  top: number
  scale: number
}

/** `layers` of screen `from`, in the design px of screen `to`. */
export function carryLayers(layers: SmartLayer[], from: SmartScreen, to: SmartScreen): SmartLayer[] {
  const k = from.scale / to.scale
  return layers.map((l) => ({
    ...l,
    rect: {
      x: (from.left + l.rect.x * from.scale - to.left) / to.scale,
      y: (from.top + l.rect.y * from.scale - to.top) / to.scale,
      width: l.rect.width * k,
      height: l.rect.height * k,
    },
  }))
}

/** Layers that crossed the sandbox: a frame's script can post anything, so
 *  only well-formed entries pass, the first `MAX_SMART_LAYERS` of them. */
export function sanitizeLayers(raw: unknown): SmartLayer[] {
  if (!Array.isArray(raw)) return []
  const out: SmartLayer[] = []
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e6
  const text = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)
  for (const item of raw.slice(0, MAX_SMART_LAYERS)) {
    if (!item || typeof item !== 'object') continue
    const l = item as Record<string, unknown>
    const key = text(l.key, MAX_KEY)
    const parent = text(l.parent, MAX_KEY)
    const r = (l.rect ?? {}) as Record<string, unknown>
    const s = (l.style ?? {}) as Record<string, unknown>
    if (key === null || !key || parent === null) continue
    if (![r.x, r.y, r.width, r.height].every(finite)) continue
    const style = {
      opacity: text(s.opacity, MAX_STYLE),
      backgroundColor: text(s.backgroundColor, MAX_STYLE),
      color: text(s.color, MAX_STYLE),
      borderRadius: text(s.borderRadius, MAX_STYLE),
    }
    if (Object.values(style).some((v) => v === null)) continue
    out.push({
      key,
      parent,
      rect: { x: r.x as number, y: r.y as number, width: r.width as number, height: r.height as number },
      movable: l.movable === true,
      style: style as SmartStyle,
    })
  }
  return out
}
