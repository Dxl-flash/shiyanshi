import { describe, expect, it } from 'vitest'
import type { Action } from '../../src/domain/types'
import {
  DEFAULT_DWELL_MS,
  buildTimeline,
  defaultCaption,
  effectiveCaption,
  summarize,
} from '../../src/recorder/recorder'

function act(partial: Partial<Action> & { id: string; type: Action['type'] }): Action {
  return {
    note: '',
    deleted: false,
    matchedRuleIds: [],
    ...partial,
  } as Action
}

function place(id: string, deleted = false): Action {
  return act({
    id,
    type: 'PLACE',
    deleted,
    targetUid: 'u1',
    payload: { itemId: 'flask-250', x: 0, y: 0, sealState: 'open' },
  })
}

function add(id: string, deleted = false): Action {
  return act({
    id,
    type: 'ADD_LIQUID',
    deleted,
    targetUid: 'u1',
    payload: {
      sourceKind: 'stock', reagentId: 'lb-broth', volumeUl: 1000,
      toolId: 'legacy-panel', freshTool: false,
    },
  })
}

describe('视频时间轴（TC-VIDEO-001～003）', () => {
  it('TC-VIDEO-001 已删除步骤不录；步骤数与时间线一致', () => {
    const actions = [place('p1'), add('a2'), place('p3', true), add('a4'), place('p5')]
    const { events } = buildTimeline(actions)
    expect(events).toHaveLength(4)
    expect(events.map((e) => e.action.id)).toEqual(['p1', 'a2', 'a4', 'p5'])
    expect(events.map((e) => e.step)).toEqual([1, 2, 4, 5])
  })

  it('TC-VIDEO-002 字幕覆盖优先；空串回退默认；不改动作本身', () => {
    const actions = [place('p1'), add('a2')]
    const overrides = { a2: '加入转染试剂' }
    const { events } = buildTimeline(actions, { captionOverrides: overrides })
    expect(events[0].label).toBe(defaultCaption(actions[0]))
    expect(events[1].label).toBe('加入转染试剂')
    // 时间线记录不变（动作对象未被改写）
    expect(actions[1].note).toBe('')
    expect(effectiveCaption(actions[1], { a2: '  ' })).toBe(defaultCaption(actions[1]))
  })

  it('TC-VIDEO-003 默认停留 2 s；表现 durationSec 拉长该步', () => {
    const actions = [place('p1'), add('a2')]
    const plain = buildTimeline(actions)
    expect(DEFAULT_DWELL_MS).toBe(2000)
    expect(plain.events[0].holdMs).toBe(2000)
    expect(plain.duration).toBe(2000 * 2 + 1800)

    const withEffect = buildTimeline(actions, {
      effectDurationsByStep: new Map([[1, 4]]),
    })
    expect(withEffect.events[0].holdMs).toBe(2000)
    expect(withEffect.events[1].holdMs).toBe(4000)
    expect(withEffect.duration).toBe(2000 + 4000 + 1800)
  })

  it('自定义停留时间生效', () => {
    const { events } = buildTimeline([place('p1')], { dwellMs: 500 })
    expect(events[0].holdMs).toBe(500)
  })

  it('TC-V11-REC-002 起点步：只录 startStep 及之后（US-59）', () => {
    const actions = [place('p1'), add('a2'), place('p3'), add('a4')]
    const { events } = buildTimeline(actions, { startStep: 3 })
    expect(events.map((e) => e.step)).toEqual([3, 4])
    expect(events.map((e) => e.action.id)).toEqual(['p3', 'a4'])
  })

  it('TC-V11-REC-001 排除步：跳过 excludeSteps，不改 actions（BR-23）', () => {
    const actions = [place('p1'), add('a2'), place('p3'), add('a4')]
    const { events } = buildTimeline(actions, { excludeSteps: [2, 4] })
    expect(events.map((e) => e.step)).toEqual([1, 3])
    // 时间线本身不变
    expect(actions).toHaveLength(4)
    expect(actions.every((a) => !a.deleted)).toBe(true)
  })

  it('起点与排除组合', () => {
    const actions = [place('p1'), add('a2'), place('p3'), add('a4'), place('p5')]
    const { events } = buildTimeline(actions, { startStep: 2, excludeSteps: [3] })
    expect(events.map((e) => e.step)).toEqual([2, 4, 5])
  })

  it('摘要含 LABEL/WAIT/OBSERVE 关键字', () => {
    expect(summarize(act({
      id: 'x', type: 'LABEL', targetUid: 'u',
      payload: { text: '实验组 1' },
    }))).toContain('实验组 1')
    expect(summarize(act({
      id: 'w', type: 'WAIT_NOTE',
      payload: { durationSec: 60, text: '等待' },
    }))).toContain('60')
  })
})
