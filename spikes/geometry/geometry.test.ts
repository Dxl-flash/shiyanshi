import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import raw from '../content/content-pack.json'
import { loadContentPack } from '../content/loadContentPack'
import type { ContainerDef } from '../content/types'
import {
  buildCalibratedTable,
  buildVolumeTable,
  heightAtVolumeMm,
  integrateVolumeUl,
  volumeAtHeightUl,
} from './geometry'

const loaded = loadContentPack(raw)
if (!loaded.pack) throw new Error(`测试内容包不合法: ${loaded.errors.join('; ')}`)
const pack = loaded.pack
const flasks = pack.containers.filter((item) => item.kind === 'flask')

describe('几何积分（TC-UNIT-GEO-001～004）', () => {
  it('圆柱体积等于 πr²h', () => {
    const volume = integrateVolumeUl([
      { heightMm: 0, innerDiameterMm: 20 },
      { heightMm: 100, innerDiameterMm: 20 },
    ])
    expect(volume).toBeCloseTo(Math.PI * 10 * 10 * 100, 6)
  })

  describe.each(flasks.map((flask) => [flask.id, flask] as const))('%s', (_id, flask: ContainerDef) => {
    const calibration = buildCalibratedTable(flask.geometry.segments, flask.capacityUl)
    const maxHeight = flask.geometry.mouth.heightMm

    it('校准后积分容量误差 <1%', () => {
      expect(calibration.errorRatio).toBeLessThan(0.01)
    })

    it('体积随高度严格递增', () => {
      for (let index = 1; index < calibration.table.volumesUl.length; index += 1) {
        expect(calibration.table.volumesUl[index]).toBeGreaterThan(calibration.table.volumesUl[index - 1])
      }
    })

    it('任意体积反查液面高度，回代误差 <1% 容量', () => {
      for (const ratio of [0, 0.1, 0.5, 0.9, 1]) {
        const volume = flask.capacityUl * ratio
        const height = heightAtVolumeMm(calibration.table, volume)
        expect(height).toBeGreaterThanOrEqual(0)
        expect(height).toBeLessThanOrEqual(maxHeight + 1e-9)
        if (ratio > 0 && ratio < 1) {
          const back = volumeAtHeightUl(calibration.segments, height)
          expect(Math.abs(back - volume)).toBeLessThan(flask.capacityUl * 0.01)
        }
      }
    })
  })
})

describe('几何属性（TC-PROP-GEO-001～003）', () => {
  const flask = flasks.find((item) => item.id === 'flask-250')!
  const calibration = buildCalibratedTable(flask.geometry.segments, flask.capacityUl)
  const capacity = flask.capacityUl

  it('任意体积的液面高度单调不减', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: capacity }), fc.integer({ min: 0, max: capacity }), (a, b) => {
        const low = Math.min(a, b)
        const high = Math.max(a, b)
        expect(heightAtVolumeMm(calibration.table, low)).toBeLessThanOrEqual(
          heightAtVolumeMm(calibration.table, high) + 1e-9,
        )
      }),
    )
  })

  it('任意体积反查误差在 1% 容量内', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: capacity }), (volume) => {
        const height = heightAtVolumeMm(calibration.table, volume)
        const back = volumeAtHeightUl(calibration.segments, height)
        expect(Math.abs(back - volume)).toBeLessThanOrEqual(capacity * 0.01)
      }),
    )
  })

  it('采样表的体积单调不减', () => {
    const table = buildVolumeTable(calibration.segments, 2)
    for (let index = 1; index < table.volumesUl.length; index += 1) {
      expect(table.volumesUl[index]).toBeGreaterThanOrEqual(table.volumesUl[index - 1])
    }
  })
})
