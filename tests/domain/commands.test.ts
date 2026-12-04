import { describe, expect, it } from 'vitest'
import type { Action, Command, DomainState, RuntimeConfig } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { EMPTY_RULE_SET } from '../../src/domain/rules'

function empty(config: RuntimeConfig = { ...DEFAULT_CONFIG }): DomainState {
  return replay([], 0, index, config).state
}

function run(state: DomainState, command: Command): DomainState {
  const result = executeCommand(state, command, index)
  if (!result.ok) throw new Error(result.rejection?.message)
  return result.state
}

function place(state: DomainState, itemId: string, x = 40, y = 40): { state: DomainState; uid: string } {
  const result = executeCommand(state, { type: 'PLACE', itemId, x, y }, index)
  if (!result.ok || result.action?.type !== 'PLACE') throw new Error('放置失败')
  return { state: result.state, uid: result.action.targetUid }
}

function add(
  state: DomainState,
  targetUid: string,
  volumeUl: number,
  options: Partial<Extract<Command, { type: 'ADD_LIQUID' }>> = {},
): DomainState {
  return run(state, {
    type: 'ADD_LIQUID',
    targetUid,
    sourceKind: 'stock',
    reagentId: 'lb-broth',
    volumeUl,
    toolId: 'legacy-panel',
    freshTool: false,
    ...options,
  })
}

describe('倾倒与守恒（TC-UNIT-CONS-002）', () => {
  it('A 有 20 mL，倒入 B 10 mL：A 10、B 10', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'flask-250', 200, 40)
    state = b.state
    state = add(state, a.uid, 20_000)
    state = run(state, { type: 'POUR', targetUid: b.uid, sourceUid: a.uid, volumeUl: 10_000 })
    expect(state.instances.find((item) => item.uid === a.uid)!.volumeUl).toBe(10_000)
    expect(state.instances.find((item) => item.uid === b.uid)!.volumeUl).toBe(10_000)
    expect(state.instances.find((item) => item.uid === b.uid)!.contents).toHaveLength(1)
  })

  it('源不足时按剩余量倾倒并提示', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'flask-250', 200, 40)
    state = b.state
    state = add(state, a.uid, 5_000)
    const result = executeCommand(state, { type: 'POUR', targetUid: b.uid, sourceUid: a.uid, volumeUl: 10_000 }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(5_000)
    expect(result.warnings.some((message) => message.includes('源液不足'))).toBe(true)
    expect(result.state.instances.find((item) => item.uid === b.uid)!.volumeUl).toBe(5_000)
  })

  it('目标容量不足时按默认策略只倒入可容纳部分', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'beaker-250', 200, 40)
    state = b.state
    state = add(state, a.uid, 20_000)
    state = add(state, b.uid, 245_000)
    const result = executeCommand(state, { type: 'POUR', targetUid: b.uid, sourceUid: a.uid, volumeUl: 10_000 }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(5_000)
    expect(result.remainingUl).toBe(5_000)
    expect(result.state.instances.find((item) => item.uid === b.uid)!.volumeUl).toBe(250_000)
  })

  it('试剂库存瓶 → 摇瓶可倒，源不减量（BR-01/BR-14）', () => {
    let state = empty()
    const bottle = place(state, 'bottle-lb-broth')
    state = bottle.state
    // 库存瓶默认已盖（D-49）：先开盖
    const opened = executeCommand(state, { type: 'TOGGLE_SEAL', uid: bottle.uid }, index)
    expect(opened.ok).toBe(true)
    state = opened.state
    const flask = place(state, 'flask-250', 200, 40)
    state = flask.state

    const result = executeCommand(state, {
      type: 'POUR', sourceUid: bottle.uid, targetUid: flask.uid, volumeUl: 5_000,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(5_000)
    const src = result.state.instances.find((item) => item.uid === bottle.uid)!
    const dst = result.state.instances.find((item) => item.uid === flask.uid)!
    expect(src.volumeUl).toBe(0) // 库存不减量
    expect(dst.volumeUl).toBe(5_000)
    expect(dst.contents).toEqual([{ reagentId: 'lb-broth', volumeUl: 5_000 }])
  })

  it('不能倒入库存瓶', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    state = add(state, a.uid, 10_000)
    const bottle = place(state, 'bottle-pbs', 200, 40)
    state = bottle.state
    const opened = executeCommand(state, { type: 'TOGGLE_SEAL', uid: bottle.uid }, index)
    state = opened.state
    const result = executeCommand(state, {
      type: 'POUR', sourceUid: a.uid, targetUid: bottle.uid, volumeUl: 1_000,
    }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('库存瓶')
  })

  it('倒空后源无液体色数据：volumeUl=0 且 contents 空', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'flask-250', 200, 40)
    state = b.state
    state = add(state, a.uid, 8_000)
    state = run(state, { type: 'POUR', sourceUid: a.uid, targetUid: b.uid, volumeUl: 8_000 })
    const src = state.instances.find((item) => item.uid === a.uid)!
    expect(src.volumeUl).toBe(0)
    expect(src.contents).toHaveLength(0)
  })
})

describe('弃去与余液（TC-UNIT-CONS-007）', () => {
  it('把液体排入弃去区：源减量，不生成对象', () => {
    let state = empty()
    const a = place(state, 'flask-250')
    state = a.state
    state = add(state, a.uid, 10_000)
    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      sourceKind: 'container',
      sourceUid: a.uid,
      volumeUl: 4_000,
      toolId: 'pipette-p1000',
      freshTool: true,
      toWaste: true,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.state.instances).toHaveLength(1)
    expect(result.state.instances[0].volumeUl).toBe(6_000)
  })

  it('弃去容器后实例消失', () => {
    const p = place(empty(), 'flask-250')
    const state = run(p.state, { type: 'DISCARD', uid: p.uid })
    expect(state.instances).toHaveLength(0)
  })
})

describe('设备状态机（TC-UNIT-STATE-001～006）', () => {
  function loaded(): { state: DomainState; device: string; container: string } {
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
    return { state, device: device.uid, container: container.uid }
  }

  it('启动/停止改变运行状态', () => {
    const { state, device } = loaded()
    const started = run(state, { type: 'START_DEVICE', deviceUid: device })
    expect(started.instances.find((item) => item.uid === device)!.running).toBe(true)
    const stopped = run(started, { type: 'STOP_DEVICE', deviceUid: device })
    expect(stopped.instances.find((item) => item.uid === device)!.running).toBe(false)
  })

  it('空设备不能启动', () => {
    const device = place(empty(), 'shaker')
    const result = executeCommand(device.state, { type: 'START_DEVICE', deviceUid: device.uid }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('装入')
  })

  it('运行中不能开盖/移动/取出', () => {
    const { state, device, container } = loaded()
    const started = run(state, { type: 'START_DEVICE', deviceUid: device })
    for (const command of [
      { type: 'MOVE', uid: container, x: 500, y: 300 } as const,
      { type: 'TOGGLE_SEAL', uid: container } as const,
      { type: 'UNLOAD_DEVICE', deviceUid: device, containerUid: container, slotId: '1' } as const,
    ]) {
      const result = executeCommand(started, command, index)
      expect(result.ok).toBe(false)
      expect(result.rejection?.message).toContain('运行中')
    }
  })

  it('取出后容器回到台面', () => {
    const { state, device, container } = loaded()
    const unloaded = run(state, {
      type: 'UNLOAD_DEVICE',
      deviceUid: device,
      containerUid: container,
      slotId: '1',
    })
    const instance = unloaded.instances.find((item) => item.uid === container)!
    expect(instance.hostId).toBeNull()
    expect(instance.slotId).toBeNull()
  })
})

describe('一次性工具与滤器（TC-UNIT-SINGLE-007）', () => {
  it('注射器+滤器用过一次后不能再用', () => {
    let state = empty()
    const p = place(state, 'flask-250')
    state = p.state
    state = run(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'syringe',
      freshTool: true,
      filterId: 'filter-025',
      freshFilter: true,
    })
    const reused = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'syringe',
      freshTool: false,
      filterId: 'filter-025',
      freshFilter: false,
    }, index)
    expect(reused.ok).toBe(false)
    expect(reused.rejection?.message).toContain('已使用')
  })
})

describe('配置与提示', () => {
  it('overflowPolicy=block 直接拒绝', () => {
    let state = empty({ ...DEFAULT_CONFIG, overflowPolicy: 'block' })
    const p = place(state, 'beaker-250')
    state = p.state
    state = add(state, p.uid, 245_000)
    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 10_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('容量不足')
  })

  it('倾倒时允许溢出：源按请求量减量，目标停在满，差值记为溢出', () => {
    let state = empty({ ...DEFAULT_CONFIG, overflowPolicy: 'overflow' })
    const a = place(state, 'flask-250')
    state = a.state
    const b = place(state, 'beaker-250', 200, 40)
    state = b.state
    state = add(state, a.uid, 20_000)
    state = add(state, b.uid, 245_000)
    const result = executeCommand(state, { type: 'POUR', targetUid: b.uid, sourceUid: a.uid, volumeUl: 10_000 }, index)
    expect(result.ok).toBe(true)
    expect(result.state.instances.find((item) => item.uid === a.uid)!.volumeUl).toBe(10_000)
    expect(result.state.instances.find((item) => item.uid === b.uid)!.volumeUl).toBe(250_000)
    expect(result.warnings.some((message) => message.includes('溢出'))).toBe(true)
    expect(result.action?.note).toContain('溢出')
  })

  it('overflowPolicy=overflow 允许溢出并停在满', () => {
    let state = empty({ ...DEFAULT_CONFIG, overflowPolicy: 'overflow' })
    const p = place(state, 'beaker-250')
    state = p.state
    state = add(state, p.uid, 245_000)
    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 10_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.state.instances.find((item) => item.uid === p.uid)!.volumeUl).toBe(250_000)
    expect(result.warnings.some((message) => message.includes('溢出'))).toBe(true)
  })

  it('超过推荐装液量给非阻断提示（BR-09）', () => {
    let state = empty()
    const p = place(state, 'flask-250')
    state = p.state
    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 60_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.warnings.some((message) => message.includes('推荐装液量'))).toBe(true)
  })
})

describe('摇瓶 40% 装载上限（BR-24、D-85）', () => {
  it('面板加液超过 40% 时只加入可容纳部分并提示', () => {
    const p = place(empty(), 'flask-250')
    const result = executeCommand(p.state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 150_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(100_000)
    expect(result.remainingUl).toBe(50_000)
    expect(result.state.instances.find((item) => item.uid === p.uid)!.volumeUl).toBe(100_000)
    expect(result.warnings.some((message) => message.includes('40%'))).toBe(true)
  })

  it('倾倒目标为摇瓶超过 40% 时钳制，余量留在源里（守恒）', () => {
    let state = empty()
    const src = place(state, 'beaker-250')
    state = src.state
    const dst = place(state, 'flask-250', 200, 40)
    state = dst.state
    state = add(state, src.uid, 150_000)
    const result = executeCommand(state, {
      type: 'POUR', sourceUid: src.uid, targetUid: dst.uid, volumeUl: 150_000,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(100_000)
    const sourceAfter = result.state.instances.find((item) => item.uid === src.uid)!
    const targetAfter = result.state.instances.find((item) => item.uid === dst.uid)!
    expect(targetAfter.volumeUl).toBe(100_000)
    expect(sourceAfter.volumeUl).toBe(50_000)
    expect(sourceAfter.volumeUl + targetAfter.volumeUl).toBe(150_000)
  })

  it('摇瓶已到 40% 上限时拒绝并提示，不产生动作', () => {
    let state = empty()
    const p = place(state, 'flask-250')
    state = p.state
    state = add(state, p.uid, 100_000)
    const before = state.actions.length
    const result = executeCommand(state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.code).toBe('BR-24')
    expect(result.rejection?.message).toContain('40%')
    expect(result.state.actions).toHaveLength(before)
  })

  it('非摇瓶不受 40% 限制（烧杯仍按标称容量）', () => {
    const p = place(empty(), 'beaker-250')
    const result = executeCommand(p.state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 100_000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index)
    expect(result.ok).toBe(true)
    expect(result.transferredUl).toBe(100_000)
    expect(result.state.instances.find((item) => item.uid === p.uid)!.volumeUl).toBe(100_000)
  })

  it('回放旧动作时摇瓶同样钳制，且源余量保留（守恒）', () => {
    const actions = [
      { id: 'p1', type: 'PLACE', time: 0, targetUid: 'src', payload: { itemId: 'beaker-250', x: 40, y: 40, sealState: 'open' }, note: '', deleted: false, matchedRuleIds: [] },
      { id: 'p2', type: 'PLACE', time: 1000, targetUid: 'dst', payload: { itemId: 'flask-250', x: 200, y: 40, sealState: 'open' }, note: '', deleted: false, matchedRuleIds: [] },
      { id: 'p3', type: 'ADD_LIQUID', time: 2000, targetUid: 'src', payload: { sourceKind: 'stock', reagentId: 'lb-broth', volumeUl: 150_000, toolId: 'legacy-panel', freshTool: false }, note: '', deleted: false, matchedRuleIds: [] },
      { id: 'p4', type: 'POUR', time: 3000, targetUid: 'dst', payload: { sourceUid: 'src', volumeUl: 150_000 }, note: '', deleted: false, matchedRuleIds: [] },
    ] as unknown as Action[]
    const result = replay(actions, actions.length, index, { ...DEFAULT_CONFIG }).state
    const src = result.instances.find((item) => item.uid === 'src')!
    const dst = result.instances.find((item) => item.uid === 'dst')!
    expect(dst.volumeUl).toBe(100_000)
    expect(src.volumeUl).toBe(50_000)
    expect(src.volumeUl + dst.volumeUl).toBe(150_000)
  })
})

describe('事件与规则骨架', () => {
  it('命令产生引用动作 id 的事件', () => {
    const p = place(empty(), 'flask-250')
    const result = executeCommand(p.state, { type: 'MOVE', uid: p.uid, x: 100, y: 100 }, index)
    expect(result.ok).toBe(true)
    expect(result.events[0].actionId).toBe(result.action!.id)
    expect(result.events[0].type).toBe('itemMoved')
  })

  it('空规则集不改变状态（TC-RULE-003）', () => {
    const p = place(empty(), 'flask-250')
    const result = executeCommand(p.state, {
      type: 'ADD_LIQUID',
      targetUid: p.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 1000,
      toolId: 'legacy-panel',
      freshTool: false,
    }, index, EMPTY_RULE_SET)
    expect(result.ok).toBe(true)
    const instance = result.state.instances.find((item) => item.uid === p.uid)!
    expect(instance.contents).toEqual([{ reagentId: 'lb-broth', volumeUl: 1000 }])
    expect(result.action!.matchedRuleIds).toEqual([])
  })
})
