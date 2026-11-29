import { describe, expect, it } from 'vitest'
import type { Action } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { replay } from '../../src/domain/replay'

/** TC-PERF-002：1000 步动作跳到末尾 ≤1 s。 */
describe('性能 TC-PERF-002', () => {
  it('1000 步回放 ≤1 s', () => {
    const actions: Action[] = []
    for (let i = 0; i < 1000; i += 1) {
      actions.push({
        id: `act-${i}`,
        note: '',
        deleted: false,
        matchedRuleIds: [],
        type: 'PLACE',
        targetUid: `obj-${i}`,
        payload: {
          itemId: i % 3 === 0 ? 'flask-250' : i % 3 === 1 ? 'tube-15' : 'dish-90',
          x: 20 + (i % 20) * 70,
          y: 40 + Math.floor(i / 20) * 50,
          sealState: 'open',
        },
      } as Action)
    }
    const t0 = performance.now()
    const result = replay(actions, actions.length, index, DEFAULT_CONFIG)
    const ms = performance.now() - t0
    console.log(`TC-PERF-002 replay 1000 steps = ${ms.toFixed(1)}ms`)
    expect(result.invalidActionIds).toEqual([])
    expect(result.state.instances.length).toBe(1000)
    expect(ms).toBeLessThan(1000)
  })
})
