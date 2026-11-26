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
