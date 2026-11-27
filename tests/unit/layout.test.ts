import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { containerBox, containerPositionInSlot, nearestSlot, slotLayouts } from '../../src/domain/layout'

const shaker = index.equipment.get('shaker')!
const flask = index.containers.get('flask-250')!

describe('设备槽位布局（TC-INT-005～007）', () => {
  it('摇床 4 个真实槽位都在摇板区内且互不重叠（不侵入底部主机条）', () => {
    const device = { x: 100, y: 80 }
    const layouts = slotLayouts(device, shaker)
    expect(layouts).toHaveLength(4)
    for (const { rect } of layouts) {
      expect(rect.x).toBeGreaterThanOrEqual(device.x)
      expect(rect.y).toBeGreaterThanOrEqual(device.y)
      // 真实外形 540×720 mm × 0.75 = 405×540 px（第 5 步落地）
      expect(rect.x + rect.w).toBeLessThanOrEqual(device.x + 405)
      // 摇板区 450 px（槽位 y 120..590 mm → 90..442.5 px）；主机条 90 px 不被侵入
      expect(rect.y + rect.h).toBeLessThanOrEqual(device.y + 450)
      expect(rect.y + rect.h).toBeLessThanOrEqual(device.y + 540)
      // 真实槽位 230 mm × 0.75 = 172.5 px
      expect(rect.w).toBeCloseTo(172.5)
      expect(rect.h).toBeCloseTo(172.5)
    }
    for (let i = 0; i < layouts.length; i += 1) {
      for (let j = i + 1; j < layouts.length; j += 1) {
        const a = layouts[i].rect
        const b = layouts[j].rect
        const overlap = a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
        expect(overlap).toBe(false)
      }
    }
  })

  it('容器在槽位中居中', () => {
    const layout = slotLayouts({ x: 0, y: 0 }, shaker)[0]
    const size = containerBox(flask)
    const position = containerPositionInSlot(layout, flask)
    expect(position.x).toBeCloseTo(layout.rect.x + (layout.rect.w - size.w) / 2)
    expect(position.y).toBeCloseTo(layout.rect.y + (layout.rect.h - size.h) / 2)
  })

  it('设备范围内取最近槽位，范围外返回空', () => {
    const device = { x: 100, y: 80 }
    const inside = nearestSlot(device, shaker, 120, 100)
    expect(inside).not.toBeNull()
    expect(inside!.slot.id).toBe('1')
    expect(nearestSlot(device, shaker, 1000, 1000)).toBeNull()
  })
})
