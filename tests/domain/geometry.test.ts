import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_PACK } from '../../src/domain/transitionalPack'
import {
  buildCalibratedTable,
  heightAtVolumeMm,
  tableForContainer,
  volumeAtHeightUl,
} from '../../src/domain/geometry'

const containers = TRANSITIONAL_PACK.containers.filter((item) => !item.stock)

describe('几何与液面（TC-UNIT-GEO-001～004、TC-PROP-GEO）', () => {
  it('所有容器的圆柱几何与标称容量误差 <1%', () => {
    for (const container of TRANSITIONAL_PACK.containers) {
      const calibration = buildCalibratedTable(container.geometry.segments, container.capacityUl)
      expect(calibration.errorRatio).toBeLessThan(0.01)
    }
  })

  it('体积对高度单调不减', () => {
    for (const container of containers) {
      const table = tableForContainer(container)
      for (let index = 1; index < table.volumesUl.length; index += 1) {
        expect(table.volumesUl[index]).toBeGreaterThanOrEqual(table.volumesUl[index - 1])
      }
    }
  })

  it('250 mL 摇瓶 25 mL 与 50 mL 的液面高度不同且递增', () => {
    const flask = TRANSITIONAL_PACK.containers.find((item) => item.id === 'flask-250')!
    const table = tableForContainer(flask)
    const h25 = heightAtVolumeMm(table, 25_000)
    const h50 = heightAtVolumeMm(table, 50_000)
    expect(h50).toBeGreaterThan(h25)
  })

  it('属性测试：任意体积反查误差在 1% 容量内', () => {
    const flask = TRANSITIONAL_PACK.containers.find((item) => item.id === 'flask-250')!
    const calibration = buildCalibratedTable(flask.geometry.segments, flask.capacityUl)
    fc.assert(
      fc.property(fc.integer({ min: 0, max: flask.capacityUl }), (volume) => {
        const height = heightAtVolumeMm(calibration.table, volume)
        const back = volumeAtHeightUl(calibration.segments, height)
        expect(Math.abs(back - volume)).toBeLessThanOrEqual(flask.capacityUl * 0.01)
      }),
    )
  })
})
