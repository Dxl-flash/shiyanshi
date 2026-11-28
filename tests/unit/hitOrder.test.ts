import { describe, expect, it } from 'vitest'
import type { ItemInstance, LabState } from '../../src/types'
import { hitTest } from '../../src/canvas/render'

function inst(partial: Partial<ItemInstance> & { uid: string; itemId: string }): ItemInstance {
  return {
    x: 0, y: 0, volumeUl: 0, contents: [], capped: false,
    params: {}, hostId: null, ...partial,
  }
}

describe('命中顺序与绘制层序一致', () => {
  it('先放的容器在后放的设备之上时，点容器应命中容器而不是设备', () => {
    // 复现：先放摇瓶1（槽位区），再放摇床 → 数组序 [flask1, shaker]
    // 绘制：设备先画、容器后画（瓶子在上）；命中也必须瓶子优先
    const flask = inst({ uid: 'f1', itemId: 'flask-250', x: 150, y: 150 })
    const shaker = inst({ uid: 's1', itemId: 'shaker', x: 100, y: 100 })
    const state: LabState = { instances: [flask, shaker], actions: [], cursor: 0 }
    // 点在瓶子上（也在摇床包围盒内）
    expect(hitTest(state, 160, 160)).toBe('f1')
  })
})
