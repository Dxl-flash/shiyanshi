import fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { approxEqual, mlToUl, ulToMl } from '../../spikes/units/units'

describe('体积属性（TC-PROP-001）', () => {
  it('mL → μL → mL 往返在容差内相等', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 10000 }), (ml) => {
        expect(approxEqual(ulToMl(mlToUl(ml)), ml)).toBe(true)
      }),
    )
  })
})
