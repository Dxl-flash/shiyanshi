import { describe, expect, it } from 'vitest'
import { liquidColor, mixHexColors } from '../../src/domain/color'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { liquidColor as paletteLiquidColor } from '../../src/canvas/palette'
import { applyCatalog } from '../../src/data/catalog'
import type { ItemInstance } from '../../src/types'

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

describe('颜色混合（TC-UNIT-COLOR-001～005）', () => {
  it('黄色与蓝色 1:1 混合偏绿', () => {
    const mixed = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 1 },
    ])
    const [r, g, b] = hexToRgb(mixed)
    expect(g).toBeGreaterThan(r * 0.7)
    expect(g).toBeGreaterThan(b * 0.7)
    expect(mixed).not.toBe('#ffd400')
    expect(mixed).not.toBe('#0044ff')
  })

  it('比例不同结果不同', () => {
    const mostlyBlue = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 9 },
    ])
    const mostlyYellow = mixHexColors([
      { color: '#ffd400', weight: 9 },
      { color: '#0044ff', weight: 1 },
    ])
    expect(mostlyBlue).not.toBe(mostlyYellow)
  })

  it('按体积加权，不因体积为 0 而除零', () => {
    expect(() => mixHexColors([{ color: '#ffffff', weight: 0 }])).not.toThrow()
    expect(liquidColor([], index)).toBe('#cfe6f2')
  })

  it('OKLab 混合与 RGB 直接平均不同', () => {
    const oklab = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 1 },
    ])
    const rgbAverage = '#808069'
    expect(oklab).not.toBe(rgbAverage)
  })

  it('0 体积组分不参与混色（倒空残留不染色）', () => {
    const pure = liquidColor([{ reagentId: 'lb-broth', volumeUl: 10_000 }], index)
    const withZero = liquidColor([
      { reagentId: 'lb-broth', volumeUl: 10_000 },
      { reagentId: 'phenol-red', volumeUl: 0 },
    ], index)
    expect(withZero).toBe(pure)
  })

  it('LB + 另一色试剂 → 混合色（领域 + 绘制层一致）', () => {
    applyCatalog(index.pack)
    let state = replay([], 0, index, { ...DEFAULT_CONFIG }).state
    const place = executeCommand(state, { type: 'PLACE', itemId: 'flask-250', x: 40, y: 40 }, index)
    if (!place.ok || place.action?.type !== 'PLACE') throw new Error('place fail')
    state = place.state
    const uid = place.action.targetUid
    const add1 = executeCommand(state, {
      type: 'ADD_LIQUID', targetUid: uid, sourceKind: 'stock', reagentId: 'lb-broth',
      volumeUl: 10_000, toolId: 'legacy-panel', freshTool: false,
    }, index)
    if (!add1.ok) throw new Error(add1.rejection?.message)
    state = add1.state
    const add2 = executeCommand(state, {
      type: 'ADD_LIQUID', targetUid: uid, sourceKind: 'stock', reagentId: 'phenol-red',
      volumeUl: 10_000, toolId: 'legacy-panel', freshTool: false,
    }, index)
    if (!add2.ok) throw new Error(add2.rejection?.message)
    state = add2.state

    const inst = state.instances.find((item) => item.uid === uid)!
    expect(inst.contents).toHaveLength(2)
    const lbOnly = liquidColor([{ reagentId: 'lb-broth', volumeUl: 10_000 }], index)
    const mixed = liquidColor(inst.contents, index)
    expect(mixed).not.toBe(lbOnly)
    expect(mixed).not.toBe(liquidColor([{ reagentId: 'phenol-red', volumeUl: 10_000 }], index))

    const view = {
      ...inst, itemId: 'flask-250', capped: false, params: {}, hostId: null,
    } as ItemInstance
    expect(paletteLiquidColor(view)).toBe(mixed)
  })
})
