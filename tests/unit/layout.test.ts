import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import {
  containerPositionInSlot,
  containerSizePx,
  fitInSlot,
  nearestSlot,
  slotLayouts,
} from '../../src/domain/layout'
import { SHAKER_SCALE } from '../../src/domain/dimensions'

const shaker = index.equipment.get('shaker')!
const flask = index.containers.get('flask-250')!

describe('设备槽位布局（TC-INT-005～007）', () => {
  it('摇床 4 个真实槽位都在摇板区内且互不重叠（不侵入底部主机条）', () => {
    const device = { x: 100, y: 80 }
    const layouts = slotLayouts(device, shaker)
    expect(layouts).toHaveLength(4)
    const boxW = 540 * SHAKER_SCALE // 297 px
    const boxH = 720 * SHAKER_SCALE // 396 px
    const slotAreaH = 600 * SHAKER_SCALE // 330 px
    const slotSize = 230 * SHAKER_SCALE // 126.5 px
    for (const { rect } of layouts) {
      expect(rect.x).toBeGreaterThanOrEqual(device.x)
      expect(rect.y).toBeGreaterThanOrEqual(device.y)
      // 真实外形 540×720 mm × 0.55（显示缩小，真实毫米不变）
      expect(rect.x + rect.w).toBeLessThanOrEqual(device.x + boxW)
      // 摇板区 330 px；主机条 66 px 不被侵入
      expect(rect.y + rect.h).toBeLessThanOrEqual(device.y + slotAreaH)
      expect(rect.y + rect.h).toBeLessThanOrEqual(device.y + boxH)
      // 真实槽位 230 mm × 0.55 = 126.5 px
      expect(rect.w).toBeCloseTo(slotSize)
      expect(rect.h).toBeCloseTo(slotSize)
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

  it('容器在槽位中按真实绘制尺寸居中', () => {
    const layout = slotLayouts({ x: 0, y: 0 }, shaker)[0]
    const size = containerSizePx(flask)
    const position = containerPositionInSlot(layout, flask)
    expect(position.x).toBeCloseTo(layout.rect.x + (layout.rect.w - size.w) / 2)
    expect(position.y).toBeCloseTo(layout.rect.y + (layout.rect.h - size.h) / 2)
  })

  it('大摇瓶（3000 mL）放不下时等比缩小并居中，不超出槽位', () => {
    const layout = slotLayouts({ x: 0, y: 0 }, shaker)[0]
    const big = index.containers.get('flask-3000')!
    const natural = containerSizePx(big)
    // 自然尺寸确实超过槽位（错位修复的前提场景）
    expect(natural.h).toBeGreaterThan(layout.rect.h)
    const fit = fitInSlot(layout.rect, natural)
    expect(fit.scale).toBeLessThan(1)
    // 缩放后正好贴合短边
    expect(natural.h * fit.scale).toBeCloseTo(layout.rect.h)
    // 落点 = 缩放后居中，四边都在槽内
    const w = natural.w * fit.scale
    const h = natural.h * fit.scale
    expect(fit.x).toBeCloseTo(layout.rect.x + (layout.rect.w - w) / 2)
    expect(fit.y).toBeCloseTo(layout.rect.y + (layout.rect.h - h) / 2)
    expect(fit.x).toBeGreaterThanOrEqual(layout.rect.x)
    expect(fit.y).toBeGreaterThanOrEqual(layout.rect.y)
    expect(fit.x + w).toBeLessThanOrEqual(layout.rect.x + layout.rect.w + 1e-9)
    expect(fit.y + h).toBeLessThanOrEqual(layout.rect.y + layout.rect.h + 1e-9)
    // containerPositionInSlot 与 fitInSlot 同源
    const position = containerPositionInSlot(layout, big)
    expect(position.x).toBeCloseTo(fit.x)
    expect(position.y).toBeCloseTo(fit.y)
  })

  it('设备范围内取最近槽位，范围外返回空', () => {
    const device = { x: 100, y: 80 }
    const inside = nearestSlot(device, shaker, 120, 100)
    expect(inside).not.toBeNull()
    expect(inside!.slot.id).toBe('1')
    expect(nearestSlot(device, shaker, 1000, 1000)).toBeNull()
  })
})
