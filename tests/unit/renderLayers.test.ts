import { describe, expect, it } from 'vitest'
import type { LabState, ItemInstance } from '../../src/types'
import { renderLab, type DrawLayer } from '../../src/canvas/render'

/** TC-RENDER-001：固定场景的绘制顺序 台面→设备→容器→液体→高光→标签→提示。 */

function makeInstance(partial: Partial<ItemInstance> & { uid: string; itemId: string }): ItemInstance {
  return {
    x: 100, y: 100, volumeUl: 0, contents: [], capped: false,
    params: {}, hostId: null, ...partial,
  }
}

function makeState(instances: ItemInstance[]): LabState {
  return { instances, actions: [], cursor: 0 }
}

/** 记录层序的假 canvas：renderLab 只用到少量 2D 方法。 */
function fakeCtx(): CanvasRenderingContext2D {
  const noop = () => {}
  const gradient = { addColorStop: noop }
  return {
    clearRect: noop, fillRect: noop, strokeRect: noop,
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop,
    quadraticCurveTo: noop, ellipse: noop, arc: noop,
    fill: noop, stroke: noop, clip: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, setLineDash: noop,
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: noop,
    set font(_v: string) {}, get font() { return '' },
    set fillStyle(_v: string) {}, get fillStyle() { return '' },
    set strokeStyle(_v: string) {}, get strokeStyle() { return '' },
    set lineWidth(_v: number) {}, get lineWidth() { return 1 },
    set globalAlpha(_v: number) {}, get globalAlpha() { return 1 },
    set textAlign(_v: string) {}, get textAlign() { return 'left' },
    set shadowColor(_v: string) {}, get shadowColor() { return '' },
    set shadowBlur(_v: number) {}, get shadowBlur() { return 0 },
    set shadowOffsetX(_v: number) {}, get shadowOffsetX() { return 0 },
    set shadowOffsetY(_v: number) {}, get shadowOffsetY() { return 0 },
  } as unknown as CanvasRenderingContext2D
}

function collectLayers(state: LabState): DrawLayer[] {
  const layers: DrawLayer[] = []
  renderLab({
    ctx: fakeCtx(),
    state,
    selectedUid: null,
    hoverUid: null,
    time: 0,
    width: 1200,
    height: 700,
    onLayer: (layer) => layers.push(layer),
  })
  return layers
}

/** 每个层第一次出现的顺序应符合 visual-style §4。 */
function firstOccurrenceOrder(layers: DrawLayer[]): DrawLayer[] {
  const seen = new Set<DrawLayer>()
  const order: DrawLayer[] = []
  for (const layer of layers) {
    if (!seen.has(layer)) {
      seen.add(layer)
      order.push(layer)
    }
  }
  return order
}

describe('TC-RENDER-001 绘制顺序', () => {
  it('台面→设备→容器→液体→高光→标签→提示', () => {
    const state = makeState([
      makeInstance({ uid: 'shaker-1', itemId: 'shaker', x: 300, y: 200 }),
      makeInstance({
        uid: 'flask-1', itemId: 'flask-250', x: 150, y: 150,
        volumeUl: 125_000, contents: [{ reagentId: 'lb-broth', volumeUl: 125_000 }],
        label: '实验组 1',
      }),
    ])
    const order = firstOccurrenceOrder(collectLayers(state))

    const expectPrefix: DrawLayer[] = ['background', 'equipment', 'container', 'liquid', 'highlight', 'label', 'hint']
    // 按期望序列过滤实际出现的层（hint之前的必须全部按序出现）
    const filtered = order.filter((l) => expectPrefix.includes(l))
    expect(filtered).toEqual(expectPrefix)
  })

  it('设备画在容器之前（同层内设备优先）', () => {
    const state = makeState([
      makeInstance({ uid: 'flask-1', itemId: 'flask-250', x: 150, y: 150, volumeUl: 1000, contents: [{ reagentId: 'lb-broth', volumeUl: 1000 }] }),
      makeInstance({ uid: 'shaker-1', itemId: 'shaker', x: 400, y: 300 }),
    ])
    const layers = collectLayers(state)
    expect(layers.indexOf('equipment')).toBeLessThan(layers.indexOf('container'))
    expect(layers.indexOf('equipment')).toBeLessThan(layers.indexOf('liquid'))
  })

  it('标签画在容器与液体之后、提示之前', () => {
    const state = makeState([
      makeInstance({
        uid: 'flask-1', itemId: 'flask-250', x: 150, y: 150,
        volumeUl: 5000, contents: [{ reagentId: 'lb-broth', volumeUl: 5000 }],
        label: 'A1',
      }),
    ])
    const layers = collectLayers(state)
    expect(layers.indexOf('label')).toBeGreaterThan(layers.indexOf('liquid'))
    expect(layers.indexOf('label')).toBeGreaterThan(layers.indexOf('highlight'))
    expect(layers.indexOf('label')).toBeLessThan(layers.indexOf('hint'))
  })
})
