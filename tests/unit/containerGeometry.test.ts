import { describe, expect, it } from 'vitest'
import { flaskSizePx, innerDiameterMm, itemSizePx, liquidHeightPx, SCALE } from '../../src/canvas/geometry'
import { FLASK_DIMS } from '../../src/domain/dimensions'

describe('TC-RENDER-002 液面高度按几何上升', () => {
  it('250 mL 摇瓶 25→50 mL 液面升高，且不是线性比例', () => {
    const h25 = liquidHeightPx(250_000, 25_000)
    const h50 = liquidHeightPx(250_000, 50_000)
    expect(h50).toBeGreaterThan(h25)
    expect(h25).toBeGreaterThan(0)
    // 三角瓶下粗上细：底部宽，前 25 mL 液面上升比圆柱慢 → h25/h50 < 0.5（圆柱恰为 0.5）
    // 这正是「按几何而非线性」的证据
    expect(h25 / h50).toBeLessThan(0.5)
    expect(h25 / h50).toBeGreaterThan(0.3)
  })

  it('同体积在不同规格中液面高度不同（125 细高、5000 粗矮）', () => {
    const h125 = liquidHeightPx(125_000, 25_000)
    const h5000 = liquidHeightPx(5_000_000, 25_000)
    expect(h125).toBeGreaterThan(h5000)
  })

  it('空液为 0，满液不超高', () => {
    expect(liquidHeightPx(250_000, 0)).toBe(0)
    const full = liquidHeightPx(250_000, 250_000)
    const dims = FLASK_DIMS.find((d) => d.capacityUl === 250_000)!
    expect(full).toBeGreaterThan(0)
    expect(full).toBeLessThanOrEqual(dims.innerHeightMm * SCALE + 1)
  })
})

describe('TC-VIS-004 真实比例（125 : 5000 = 1 : 2.23，误差 <2%）', () => {
  it('高度比接近 1:2.23', () => {
    const h125 = flaskSizePx(125_000).h
    const h5000 = flaskSizePx(5_000_000).h
    const ratio = h5000 / h125
    // 253.2 / 113.5 = 2.2308…
    expect(Math.abs(ratio - 2.23) / 2.23).toBeLessThan(0.02)
  })

  it('六种规格尺寸随容量单调不减', () => {
    let prevH = 0
    let prevW = 0
    for (const dims of FLASK_DIMS) {
      const { w, h } = flaskSizePx(dims.capacityUl)
      expect(h).toBeGreaterThanOrEqual(prevH)
      expect(w).toBeGreaterThanOrEqual(prevW)
      prevH = h
      prevW = w
    }
  })

  it('绘制尺寸与命中尺寸一致（itemBounds 同源）', () => {
    for (const id of ['flask-125', 'flask-250', 'flask-500', 'flask-1000', 'flask-3000', 'flask-5000']) {
      const size = itemSizePx(id)
      expect(size.w).toBeGreaterThan(0)
      expect(size.h).toBeGreaterThan(0)
    }
    expect(itemSizePx('flask-5000')).toEqual(flaskSizePx(5_000_000))
  })
})

describe('几何库辅助函数', () => {
  it('内径在肩部高度处连续', () => {
    const dims = FLASK_DIMS.find((d) => d.capacityUl === 250_000)!
    const below = innerDiameterMm(250_000, dims.shoulderHeightMm - 0.5)
    const above = innerDiameterMm(250_000, dims.shoulderHeightMm + 0.5)
    expect(Math.abs(below - above)).toBeLessThan(2)
  })

  it('库存瓶按 GL45 规格取尺寸', () => {
    expect(itemSizePx('lb-broth').h).toBeGreaterThan(itemSizePx('ampicillin').h)
  })
})
