import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_PACK as pack } from '../../src/domain/transitionalPack'

describe('通用枪头（D-70）', () => {
  it('只有一种枪头定义和一个枪头盒', () => {
    const tips = pack.consumables.filter((item) => item.kind === 'pipetteTip')
    expect(tips).toHaveLength(1)
    expect(tips[0].id).toBe('tip-universal')
    const boxes = pack.consumableBoxes.filter((box) => box.providesId === 'tip-universal')
    expect(boxes).toHaveLength(1)
  })

  it('3 支移液枪共用同一种枪头', () => {
    const pipettes = pack.tools.filter((tool) => tool.kind === 'pipette')
    expect(pipettes).toHaveLength(3)
    for (const pipette of pipettes) {
      expect(pipette.requiresTipId).toBe('tip-universal')
    }
  })
})
