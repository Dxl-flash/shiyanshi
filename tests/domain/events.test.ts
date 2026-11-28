import { describe, expect, it } from 'vitest'
import { createEventBus, eventsForAction } from '../../src/domain/events'
import type { Action } from '../../src/domain/types'

const addAction: Action = {
  id: 'act-1',
  note: '',
  deleted: false,
  matchedRuleIds: [],
  type: 'ADD_LIQUID',
  targetUid: 'obj-1',
  payload: {
    sourceKind: 'stock',
    reagentId: 'lb-broth',
    volumeUl: 1000,
    toolId: 'legacy-panel',
    freshTool: false,
  },
}

describe('事件总线骨架（S2-09）', () => {
  it('动作事件引用动作 id，而不是步骤序号', () => {
    const events = eventsForAction(addAction)
    expect(events[0].actionId).toBe('act-1')
    expect(events[0].type).toBe('liquidAdded')
    expect(events[0].data?.volumeUl).toBe(1000)
  })

  it('订阅、取消订阅与发送', () => {
    const bus = createEventBus()
    const received: string[] = []
    const unsubscribe = bus.subscribe((event) => received.push(event.actionId))
    bus.emit({ type: 'liquidAdded', actionId: 'a1' })
    bus.emit({ type: 'liquidAdded', actionId: 'a2' })
    unsubscribe()
    bus.emit({ type: 'liquidAdded', actionId: 'a3' })
    expect(received).toEqual(['a1', 'a2'])
  })

  it('排入弃去区的事件类型不同', () => {
    const events = eventsForAction({
      ...addAction,
      payload: { ...addAction.payload, toWaste: true },
    })
    expect(events[0].type).toBe('liquidWasted')
  })
})

describe('7 种可触发操作都发出事件（S6-01）', () => {
  const base = {
    id: 'act-x',
    note: '',
    deleted: false,
    matchedRuleIds: [] as string[],
  }

  const cases: Array<{ label: string; action: Action; type: string }> = [
    { label: 'addLiquid', action: { ...base, type: 'ADD_LIQUID', targetUid: 't1', payload: { sourceKind: 'stock' as const, reagentId: 'lb-broth', volumeUl: 100, toolId: 'legacy-panel', freshTool: false } }, type: 'liquidAdded' },
    { label: 'pour', action: { ...base, type: 'POUR', targetUid: 't1', payload: { sourceUid: 's1', volumeUl: 100 } }, type: 'poured' },
    { label: 'open', action: { ...base, type: 'OPEN', targetUid: 't1', payload: {} }, type: 'opened' },
    { label: 'close', action: { ...base, type: 'CLOSE', targetUid: 't1', payload: { sealId: 'screw-cap' } }, type: 'closed' },
    { label: 'loadDevice', action: { ...base, type: 'LOAD_DEVICE', targetUid: 'dev1', payload: { containerUid: 'c1', slotId: 'slot-0' } }, type: 'deviceLoaded' },
    { label: 'startDevice', action: { ...base, type: 'START_DEVICE', targetUid: 'dev1', payload: {} }, type: 'deviceStarted' },
    { label: 'discard', action: { ...base, type: 'DISCARD', targetUid: 't1', payload: {} }, type: 'discarded' },
  ]

  for (const { label, action, type } of cases) {
    it(`${label} → ${type}，引用动作 id`, () => {
      const events = eventsForAction(action)
      expect(events).toHaveLength(1)
      expect(events[0].type).toBe(type)
      expect(events[0].actionId).toBe('act-x')
    })
  }
})
