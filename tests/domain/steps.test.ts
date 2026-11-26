import { describe, expect, it } from 'vitest'
import type { Command, DomainState } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { deleteAction, restoreAction, truncateAfter } from '../../src/domain/steps'

function empty(): DomainState {
  return replay([], 0, index, { ...DEFAULT_CONFIG }).state
}

function run(state: DomainState, command: Command): DomainState {
  const result = executeCommand(state, command, index)
  if (!result.ok) throw new Error(result.rejection?.message)
  return result.state
}

describe('步骤删除与恢复（TC-UNIT-DEL-001～010）', () => {
  function fiveSteps(): { state: DomainState; ids: string[]; flask: string } {
    let state = empty()
    const placeResult = executeCommand(state, { type: 'PLACE', itemId: 'flask-250', x: 40, y: 40 }, index)
    state = placeResult.state
    const flask = (placeResult.action as { targetUid: string }).targetUid
    state = run(state, {
      type: 'ADD_LIQUID', targetUid: flask, sourceKind: 'stock', reagentId: 'lb-broth',
      volumeUl: 10_000, toolId: 'legacy-panel', freshTool: false,
    })
    state = run(state, {
      type: 'ADD_LIQUID', targetUid: flask, sourceKind: 'stock', reagentId: 'lb-broth',
      volumeUl: 10_000, toolId: 'legacy-panel', freshTool: false,
    })
    state = run(state, { type: 'MOVE', uid: flask, x: 200, y: 200 })
    state = run(state, { type: 'TOGGLE_SEAL', uid: flask })
    return { state, ids: state.actions.map((action) => action.id), flask }
  }

  it('删除中间一步后重新演算，后续步骤仍有效', () => {
    const { state, ids, flask } = fiveSteps()
    const deleted = deleteAction(state.actions, ids[2])
    const replayed = replay(deleted, deleted.length, index, { ...DEFAULT_CONFIG })
    expect(replayed.invalidActionIds).toEqual([])
    expect(replayed.state.instances.find((item) => item.uid === flask)!.volumeUl).toBe(10_000)
  })

  it('恢复被删除的步骤后状态回到未删除时', () => {
    const { state, ids, flask } = fiveSteps()
    const restored = restoreAction(deleteAction(state.actions, ids[2]), ids[2])
    const replayed = replay(restored, restored.length, index, { ...DEFAULT_CONFIG })
    expect(replayed.state.instances.find((item) => item.uid === flask)!.volumeUl).toBe(20_000)
  })

  it('删除放置步骤后，后续针对该容器的步骤失效但不崩溃', () => {
    const { state, ids } = fiveSteps()
    const deleted = deleteAction(state.actions, ids[0])
    const replayed = replay(deleted, deleted.length, index, { ...DEFAULT_CONFIG })
    expect(replayed.state.instances).toHaveLength(0)
    expect(replayed.invalidActionIds.length).toBeGreaterThan(0)
  })

  it('删除最后一步后画面回到上一步之后', () => {
    const { state, ids, flask } = fiveSteps()
    const deleted = deleteAction(state.actions, ids[ids.length - 1])
    const replayed = replay(deleted, deleted.length, index, { ...DEFAULT_CONFIG })
    expect(replayed.state.instances.find((item) => item.uid === flask)!.sealState).toBe('open')
  })

  it('从这里继续：移除该步之后的步骤（纯函数）', () => {
    const { state, ids } = fiveSteps()
    const truncated = truncateAfter(state.actions, ids[2])
    expect(truncated).toHaveLength(3)
    expect(truncated.map((action) => action.id)).toEqual(ids.slice(0, 3))
  })
})
