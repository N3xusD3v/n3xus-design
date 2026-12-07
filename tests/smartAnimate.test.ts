import { describe, expect, it } from 'vitest'
import {
  carryLayers,
  sanitizeLayers,
  smartTracks,
  type SmartLayer,
  type SmartRect,
  type SmartStyle,
} from '../shared/smartAnimate'

const STYLE: SmartStyle = { opacity: '1', backgroundColor: 'rgb(0, 0, 0)', color: 'rgb(0, 0, 0)', borderRadius: '0px' }

function layer(key: string, rect: SmartRect, extra: Partial<SmartLayer> = {}): SmartLayer {
  return { key, parent: '', rect, movable: true, style: STYLE, ...extra }
}

/* where a translate + scale about the box's centre draws a point of that box */
function place(frame: Keyframe, box: SmartRect, p: { x: number; y: number }) {
  const [dx = 0, dy = 0] = String(frame.translate ?? '0px 0px')
    .split(' ')
    .map((v) => parseFloat(v))
  const [sx = 1, sy = sx] = String(frame.scale ?? '1 1')
    .split(' ')
    .map(Number)
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  return { x: cx + sx * (p.x - cx) + dx, y: cy + sy * (p.y - cy) + dy }
}

/* a box drawn through the frames, innermost first: each frame with the layout box it belongs to */
function drawn(rect: SmartRect, chain: { frame: Keyframe; box: SmartRect }[]): SmartRect {
  let a = { x: rect.x, y: rect.y }
  let b = { x: rect.x + rect.width, y: rect.y + rect.height }
  for (const { frame, box } of chain) {
    a = place(frame, box, a)
    b = place(frame, box, b)
  }
  return { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y }
}

function expectRect(actual: SmartRect, expected: SmartRect) {
  for (const k of ['x', 'y', 'width', 'height'] as const) expect(actual[k]).toBeCloseTo(expected[k], 1)
}

describe('smart animate', () => {
  it('starts an arriving layer where its pair was and ends it where it is', () => {
    const own = layer('#card', { x: 20, y: 300, width: 335, height: 400 })
    const pair = layer('#card', { x: 20, y: 120, width: 160, height: 120 })
    const [track] = smartTracks([own], [pair], 'in')
    expect(track!.key).toBe('#card')
    expectRect(drawn(own.rect, [{ frame: track!.keyframes[0], box: own.rect }]), pair.rect)
    expect(track!.keyframes[1]).toEqual({ translate: '0px 0px', scale: '1 1' })
  })

  it('plays the leaving half the other way round', () => {
    const own = layer('#dot', { x: 0, y: 0, width: 10, height: 10 })
    const pair = layer('#dot', { x: 90, y: 0, width: 10, height: 10 })
    const [track] = smartTracks([own], [pair], 'out')
    expect(track!.keyframes[0]).toEqual({ translate: '0px 0px', scale: '1 1' })
    expect(track!.keyframes[1]).toEqual({ translate: '90px 0px', scale: '1 1' })
  })

  it('gives a layer inside a moving one only the part of the move it does not already get', () => {
    const parentOwn = layer('#panel', { x: 0, y: 400, width: 400, height: 200 })
    const childOwn = layer('#panel/button:0', { x: 20, y: 540, width: 100, height: 40 }, { parent: '#panel' })
    const parentPair = layer('#panel', { x: 0, y: 100, width: 400, height: 400 })
    const childPair = layer('#panel/button:0', { x: 260, y: 440, width: 120, height: 40 }, { parent: '#panel' })
    const tracks = smartTracks([parentOwn, childOwn], [parentPair, childPair], 'in')
    const parent = tracks.find((t) => t.key === '#panel')!
    const child = tracks.find((t) => t.key === '#panel/button:0')!
    expectRect(drawn(parentOwn.rect, [{ frame: parent.keyframes[0], box: parentOwn.rect }]), parentPair.rect)
    expectRect(
      drawn(childOwn.rect, [
        { frame: child.keyframes[0], box: childOwn.rect },
        { frame: parent.keyframes[0], box: parentOwn.rect },
      ]),
      childPair.rect,
    )
  })

  it('leaves a layer alone when its parent already carries it to its pair', () => {
    const parentOwn = layer('#row', { x: 0, y: 0, width: 300, height: 50 })
    const childOwn = layer('#row/span:0', { x: 10, y: 10, width: 50, height: 30 }, { parent: '#row' })
    const tracks = smartTracks(
      [parentOwn, childOwn],
      [
        layer('#row', { x: 0, y: 200, width: 300, height: 50 }),
        layer('#row/span:0', { x: 10, y: 210, width: 50, height: 30 }, { parent: '#row' }),
      ],
      'in',
    )
    expect(tracks.map((t) => t.key)).toEqual(['#row'])
  })

  it('blends the look, and only what changed', () => {
    const own = layer(
      '#toggle',
      { x: 0, y: 0, width: 40, height: 20 },
      {
        style: { ...STYLE, backgroundColor: 'rgb(0, 200, 0)', borderRadius: '10px' },
      },
    )
    const pair = layer('#toggle', { x: 0, y: 0, width: 40, height: 20 }, { style: { ...STYLE, borderRadius: '10px' } })
    const [track] = smartTracks([own], [pair], 'in')
    expect(track!.keyframes).toEqual([{ backgroundColor: 'rgb(0, 0, 0)' }, { backgroundColor: 'rgb(0, 200, 0)' }])
  })

  it('never moves a layer it cannot transform, nor one without a pair or a change', () => {
    const tracks = smartTracks(
      [
        layer('#label', { x: 0, y: 0, width: 40, height: 20 }, { movable: false }),
        layer('#only-here', { x: 0, y: 0, width: 40, height: 20 }),
        layer('#same', { x: 5, y: 5, width: 10, height: 10 }),
      ],
      [layer('#label', { x: 100, y: 0, width: 40, height: 20 }), layer('#same', { x: 5, y: 5, width: 10, height: 10 })],
      'in',
    )
    expect(tracks).toEqual([])
  })

  it('carries layers between two screens drawn at different places and scales', () => {
    const [moved] = carryLayers(
      [layer('#a', { x: 10, y: 20, width: 100, height: 50 })],
      { left: 100, top: 0, scale: 0.5 },
      { left: 50, top: 10, scale: 1 },
    )
    expect(moved!.rect).toEqual({ x: 55, y: 0, width: 50, height: 25 })
  })

  it('keeps only well-formed layers from a frame', () => {
    const good = layer('#a', { x: 1, y: 2, width: 3, height: 4 })
    expect(sanitizeLayers([good, { ...good, rect: { x: NaN } }, { ...good, key: '' }, 'x', null])).toEqual([good])
    expect(sanitizeLayers('nope')).toEqual([])
  })
})
