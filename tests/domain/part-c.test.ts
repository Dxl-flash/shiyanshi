import { describe, expect, it } from 'vitest'
import type { Command, ContentPackIndex, DomainState } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'

const index: ContentPackIndex = TRANSITIONAL_INDEX

function empty(): DomainState {
  return replay([], 0, index, { ...DEFAULT_CONFIG }).state
}

function run(state: DomainState, command: Command): DomainState {
  const result = executeCommand(state, command, index)
  if (!result.ok) throw new Error(`命令被拒绝：${result.rejection?.message}`)
  return result.state
}

function runResult(state: DomainState, command: Command) {
  return executeCommand(state, command, index)
}

function place(state: DomainState, itemId: string, x = 40, y = 40): { state: DomainState; uid: string } {
  const result = executeCommand(state, { type: 'PLACE', itemId, x, y }, index)
  if (!result.ok) throw new Error(result.rejection?.message)
  const action = result.action
  if (!action || action.type !== 'PLACE') throw new Error('没有生成 PLACE 动作')
  return { state: result.state, uid: action.targetUid }
}

function addStock(
  state: DomainState,
  targetUid: string,
  reagentId: string,
  volumeUl: number,
  options: Partial<Extract<Command, { type: 'ADD_LIQUID' }>> = {},
): DomainState {
  return run(state, {
    type: 'ADD_LIQUID',
    targetUid,
    sourceKind: 'stock',
    reagentId,
    volumeUl,
    toolId: 'legacy-panel',
    freshTool: false,
    ...options,
  })
}

describe('Part C 特征测试（第 2 步修正后的行为）', () => {
  it('TC-CHAR-001 放置后初始体积/内容物/封口正确', () => {
    const { state, uid } = place(empty(), 'flask-250')
    const instance = state.instances.find((item) => item.uid === uid)!
    expect(instance.volumeUl).toBe(0)
    expect(instance.contents).toEqual([])
    expect(instance.sealState).toBe('open')
    expect(instance.hostId).toBeNull()
    expect(state.actions).toHaveLength(1)
  })

  it('TC-CHAR-002 重复 uid 的 PLACE 只保留一个实例', () => {
    const first = place(empty(), 'flask-250')
    const second = executeCommand(first.state, {
      type: 'PLACE',
      itemId: 'flask-250',
      x: 200,
      y: 200,
      uid: first.uid,
    }, index)
    expect(second.ok).toBe(true)
    expect(second.state.instances.filter((item) => item.uid === first.uid)).toHaveLength(1)
  })

  it('TC-CHAR-003 MOVE 只改位置，不改其他字段', () => {
    const { state, uid } = place(empty(), 'flask-250')
    const withLiquid = addStock(state, uid, 'lb-broth', 10_000)
    const moved = run(withLiquid, { type: 'MOVE', uid, x: 300, y: 260 })
    const before = withLiquid.instances.find((item) => item.uid === uid)!
    const after = moved.instances.find((item) => item.uid === uid)!
    expect(after.x).toBe(300)
    expect(after.y).toBe(260)
    expect(after.volumeUl).toBe(before.volumeUl)
    expect(after.contents).toEqual(before.contents)
  })

  it('TC-CHAR-004 弃去设备时，槽内容器回到台面（BR-07）', () => {
    let state = empty()
    const device = place(state, 'shaker')
    state = device.state
    const container = place(state, 'flask-250', 200, 40)
    state = container.state
    state = run(state, {
      type: 'LOAD_DEVICE',
      deviceUid: device.uid,
      containerUid: container.uid,
      slotId: '1',
    })
    const discarded = run(state, { type: 'DISCARD', uid: device.uid })
    const survivor = discarded.instances.find((item) => item.uid === container.uid)
    expect(survivor).toBeDefined()
    expect(survivor!.hostId).toBeNull()
  })

  it('TC-CHAR-005 同一试剂合并；超容量默认只转可容纳部分', () => {
    let state = empty()
    const { state: afterPlace, uid } = place(state, 'flask-250')
    state = addStock(afterPlace, uid, 'lb-broth', 10_000)
    state = addStock(state, uid, 'lb-broth', 10_000)
    const merged = state.instances.find((item) => item.uid === uid)!
    expect(merged.contents).toHaveLength(1)
    expect(merged.contents[0].volumeUl).toBe(20_000)

    state = addStock(state, uid, 'lb-broth', 240_000)
    const full = state.instances.find((item) => item.uid === uid)!
    expect(full.volumeUl).toBe(250_000)

    const result = runResult(state, {
      type: 'ADD_LIQUID',
      targetUid: uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 10_000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('已满')
    expect(result.state.instances.find((item) => item.uid === uid)!.volumeUl).toBe(250_000)
  })

  it('TC-CHAR-006 96 孔板按 μL 容量校验', () => {
    let state = empty()
    const p = place(state, 'wellplate-96')
    state = addStock(p.state, p.uid, 'pbs', 300)
    const instance = state.instances.find((item) => item.uid === p.uid)!
    expect(instance.volumeUl).toBe(200)
  })

  it('TC-CHAR-007/008 非容器加液被拒绝', () => {
    const p = place(empty(), 'shaker')
    const result = runResult(p.state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('目标不是容器')
  })

  it('TC-CHAR-009 0 或负数体积被拒绝', () => {
    const p = place(empty(), 'flask-250')
    const result = runResult(p.state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 0,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(result.ok).toBe(false)
  })

  it('TC-CHAR-010 参数超出范围被拒绝', () => {
    const p = place(empty(), 'shaker')
    const result = runResult(p.state, { type: 'SET_PARAM', uid: p.uid, key: 'rpm', value: 9999 })
    expect(result.ok).toBe(false)
  })

  it('TC-CHAR-011 封口状态在开口/已封口之间切换', () => {
    const p = place(empty(), 'flask-250')
    const closed = run(p.state, { type: 'TOGGLE_SEAL', uid: p.uid })
    expect(closed.instances[0].sealState).toBe('closed')
    const opened = run(closed, { type: 'TOGGLE_SEAL', uid: p.uid })
    expect(opened.instances[0].sealState).toBe('open')
  })

  it('TC-CHAR-013 等待说明和观察不改实例', () => {
    const p = place(empty(), 'flask-250')
    const waited = run(p.state, { type: 'WAIT_NOTE', durationSec: 5, text: '等待' })
    const observed = run(waited, { type: 'OBSERVE', text: '观察' })
    expect(observed.instances).toEqual(p.state.instances)
    expect(observed.actions).toHaveLength(3)
  })

  it('TC-CHAR-014 重放到第 n 步只包含前 n 步状态', () => {
    const p = place(empty(), 'flask-250')
    const state = addStock(p.state, p.uid, 'lb-broth', 10_000)
    const replayed = replay(state.actions, 1, index, { ...DEFAULT_CONFIG })
    expect(replayed.state.instances[0].volumeUl).toBe(0)
    expect(replayed.state.cursor).toBe(1)
  })

  it('容器到容器转移守恒（BR-01）', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'flask-250', 200, 40)
    state = b.state
    state = addStock(state, a.uid, 'lb-broth', 20_000)
    state = run(state, {
      type: 'ADD_LIQUID',
      targetUid: b.uid,
      sourceKind: 'container',
      sourceUid: a.uid,
      volumeUl: 10_000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(state.instances.find((item) => item.uid === a.uid)!.volumeUl).toBe(10_000)
    expect(state.instances.find((item) => item.uid === b.uid)!.volumeUl).toBe(10_000)
  })

  it('封口容器不能加液（BR-04）', () => {
    const p = place(empty(), 'flask-250')
    const closed = run(p.state, { type: 'TOGGLE_SEAL', uid: p.uid })
    const result = runResult(closed, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('开盖')
  })

  it('设备运行中锁定槽内容器（BR-05）', () => {
    let state = empty()
    const device = place(state, 'shaker')
    state = device.state
    const container = place(state, 'flask-250', 200, 40)
    state = container.state
    state = run(state, {
      type: 'LOAD_DEVICE',
      deviceUid: device.uid,
      containerUid: container.uid,
      slotId: '1',
    })
    state = run(state, { type: 'START_DEVICE', deviceUid: device.uid })
    const move = runResult(state, { type: 'MOVE', uid: container.uid, x: 500, y: 300 })
    expect(move.ok).toBe(false)
    expect(move.rejection?.message).toContain('运行中')
    const add = runResult(state, {
      type: 'ADD_LIQUID',
      targetUid: container.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(add.ok).toBe(false)
    const stopped = run(state, { type: 'STOP_DEVICE', deviceUid: device.uid })
    expect(stopped.instances.find((item) => item.uid === container.uid)!.running).toBe(false)
  })

  it('一次使用工具：用过的移液管不能再次使用（BR-13）', () => {
    let state = empty()
    const p = place(state, 'flask-250')
    state = p.state
    state = run(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'serological-pipette',
      freshTool: true,
    })
    const reused = runResult(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'serological-pipette',
      freshTool: false,
    })
    expect(reused.ok).toBe(false)
    expect(reused.rejection?.message).toContain('已使用')
  })

  it('删除放置步骤后，后续步骤失效但不崩溃（BR-15）', () => {
    const p = place(empty(), 'flask-250')
    const state = addStock(p.state, p.uid, 'lb-broth', 10_000)
    const deleted = state.actions.map((action) => action.type === 'PLACE' ? { ...action, deleted: true } : action)
    const replays = replay(deleted, deleted.length, index, { ...DEFAULT_CONFIG })
    expect(replays.state.instances).toHaveLength(0)
    expect(replays.invalidActionIds.length).toBeGreaterThan(0)
  })
})
