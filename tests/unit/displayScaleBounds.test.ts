import { describe, expect, it } from 'vitest'
import type { ItemInstance, LabState } from '../../src/types'
import { hitTest } from '../../src/canvas/render'
import { itemBounds } from '../../src/canvas/drawItems'

function inst(partial: Partial<ItemInstance> & { uid: string; itemId: string }): ItemInstance {
  return {
    x: 0, y: 0, volumeUl: 0, contents: [], capped: false,
    params: {}, hostId: null, ...partial,
  }
}

describe('displayScale 绘制/命中同源（TC-V11-VIS-004）', () => {
  it('scale=2 时 itemBounds 等比放大', () => {
    const a = itemBounds(inst({ uid: 'a', itemId: 'flask-250' }))
    const b = itemBounds(inst({ uid: 'b', itemId: 'flask-250', displayScale: 2 }))
    expect(b.w).toBeCloseTo(a.w * 2)
    expect(b.h).toBeCloseTo(a.h * 2)
  })

  it('hitTest 使用放大后的框：外扩区可点中，原框外更远点不中', () => {
    const one = inst({ uid: 's1', itemId: 'flask-250', x: 200, y: 200, displayScale: 1 })
    const two = inst({ uid: 's2', itemId: 'flask-250', x: 400, y: 200, displayScale: 2 })
    const base = itemBounds(one)
    const state: LabState = { instances: [one, two], actions: [], cursor: 0 }

    // s2 右缘外 8px：scale=2 框应盖住，scale=1 框盖不住
    const probeX = two.x + base.w + 8
    const probeY = two.y + base.h / 2
    expect(hitTest(state, probeX, probeY)).toBe('s2')

    // s1 同相对位置：scale=1 不含外扩 8px（框宽 = base.w）
    expect(hitTest(state, one.x + base.w + 8, probeY)).toBeNull()
    expect(hitTest(state, one.x + base.w - 2, probeY)).toBe('s1')
  })

  it('缺省 displayScale 与显式 1 行为一致', () => {
    const omitted = itemBounds(inst({ uid: 'd', itemId: 'flask-250' }))
    const explicit = itemBounds(inst({ uid: 'e', itemId: 'flask-250', displayScale: 1 }))
    expect(omitted).toEqual(explicit)
  })
})
