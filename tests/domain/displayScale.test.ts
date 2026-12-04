import { describe, expect, it } from 'vitest'
import type { Command, DomainState, RuntimeConfig } from '../../src/domain/types'
import {
  DEFAULT_CONFIG,
  DISPLAY_SCALE_MAX,
  DISPLAY_SCALE_MIN,
  clampDisplayScale,
} from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { createArchive, parseArchive, serializeArchive } from '../../src/domain/archive'
import { eventsForAction } from '../../src/domain/events'
import { summarize } from '../../src/recorder/recorder'
import { itemBounds } from '../../src/canvas/drawItems'
import { hitTest } from '../../src/canvas/render'
import type { ItemInstance, LabState } from '../../src/types'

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

function setScale(state: DomainState, uid: string, scale: number): DomainState {
  return run(state, { type: 'SET_DISPLAY_SCALE', uid, scale })
}

function instanceOf(state: DomainState, uid: string) {
  return state.instances.find((item) => item.uid === uid)!
}

describe('SET_DISPLAY_SCALE 命令与重放（US-61、D-84、TC-V11-VIS-004）', () => {
  it('写入 displayScale，重放后保留；默认缺省视为 1', () => {
    const placed = place(empty(), 'flask-250')
    expect(instanceOf(placed.state, placed.uid).displayScale).toBeUndefined()
    const scaled = setScale(placed.state, placed.uid, 1.4)
    expect(instanceOf(scaled, placed.uid).displayScale).toBeCloseTo(1.4)
    const replayed = replay(scaled.actions, scaled.actions.length, index, DEFAULT_CONFIG).state
    expect(instanceOf(replayed, placed.uid).displayScale).toBeCloseTo(1.4)
  })

  it('命令硬钳 0.4～2.5：越界写入钳制值，不拒绝', () => {
    const placed = place(empty(), 'flask-250')
    const low = setScale(placed.state, placed.uid, 0.1)
    expect(instanceOf(low, placed.uid).displayScale).toBe(DISPLAY_SCALE_MIN)
    const high = setScale(placed.state, placed.uid, 9)
    expect(instanceOf(high, placed.uid).displayScale).toBe(DISPLAY_SCALE_MAX)
    expect(clampDisplayScale(0.05)).toBe(DISPLAY_SCALE_MIN)
    expect(clampDisplayScale(3)).toBe(DISPLAY_SCALE_MAX)
    expect(clampDisplayScale(Number.NaN)).toBe(1)
  })

  it('对象不存在或非数值被拒绝且不写状态', () => {
    const placed = place(empty(), 'flask-250')
    const missing = executeCommand(placed.state, { type: 'SET_DISPLAY_SCALE', uid: 'no-such', scale: 1.2 }, index)
    expect(missing.ok).toBe(false)
    const bad = executeCommand(placed.state, { type: 'SET_DISPLAY_SCALE', uid: placed.uid, scale: Number.NaN }, index)
    expect(bad.ok).toBe(false)
    expect(instanceOf(placed.state, placed.uid).displayScale).toBeUndefined()
  })

  it('只改 displayScale：capacityUl / segments / volumeUl / contents 不变', () => {
    const placed = place(empty(), 'flask-250')
    let state = run(placed.state, {
      type: 'ADD_LIQUID',
      targetUid: placed.uid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 50_000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    const defBefore = index.containers.get('flask-250')!
    const before = instanceOf(state, placed.uid)
    const capacity = defBefore.capacityUl
    const segments = JSON.stringify(defBefore.geometry.segments)
    const volume = before.volumeUl
    const contents = JSON.stringify(before.contents)

    state = setScale(state, placed.uid, 2)
    const after = instanceOf(state, placed.uid)
    const defAfter = index.containers.get('flask-250')!
    expect(after.displayScale).toBe(2)
    expect(after.volumeUl).toBe(volume)
    expect(JSON.stringify(after.contents)).toBe(contents)
    expect(defAfter.capacityUl).toBe(capacity)
    expect(JSON.stringify(defAfter.geometry.segments)).toBe(segments)
    expect(defAfter.geometry.outer).toEqual(defBefore.geometry.outer)
  })

  it('事件、时间线摘要、存档白名单', () => {
    const placed = place(empty(), 'flask-250')
    const scaled = setScale(placed.state, placed.uid, 1.5)
    const action = scaled.actions[scaled.actions.length - 1]
    expect(action.type).toBe('SET_DISPLAY_SCALE')
    const events = eventsForAction(action)
    expect(events[0].type).toBe('displayScaleSet')
    expect(events[0].data?.scale).toBeCloseTo(1.5)
    expect(summarize(action)).toContain('显示大小')

    const archive = createArchive({
      actions: scaled.actions,
      config: DEFAULT_CONFIG,
      contentPack: index.pack,
    })
    const parsed = parseArchive(JSON.parse(serializeArchive(archive)))
    expect(parsed.errors).toEqual([])
    expect(parsed.archive!.actions.some((item) => item.type === 'SET_DISPLAY_SCALE')).toBe(true)
  })

  it('bounds 随 displayScale 变大，hitTest 仍命中', () => {
    const base: ItemInstance = {
      uid: 'f1',
      itemId: 'flask-250',
      x: 100,
      y: 100,
      volumeUl: 0,
      contents: [],
      capped: false,
      params: {},
      hostId: null,
    }
    const b1 = itemBounds(base)
    const b2 = itemBounds({ ...base, displayScale: 2 })
    expect(b2.w).toBeCloseTo(b1.w * 2)
    expect(b2.h).toBeCloseTo(b1.h * 2)

    const state: LabState = { instances: [{ ...base, displayScale: 2 }], actions: [], cursor: 0 }
    // hitTest 带 ±4 容差：取 scale=1 框外、scale=2 框内的探针点
    const edgeX = base.x + b1.w + 6
    const edgeY = base.y + b1.h / 2
    expect(hitTest({ ...state, instances: [base] }, edgeX, edgeY)).toBeNull()
    expect(hitTest(state, edgeX, edgeY)).toBe('f1')
    // 原中心仍命中
    expect(hitTest(state, base.x + b1.w / 2, base.y + b1.h / 2)).toBe('f1')
  })
})
