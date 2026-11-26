import { describe, expect, it } from 'vitest'
import type { Command, DomainState, RuntimeConfig } from '../../src/domain/types'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { executeCommand } from '../../src/domain/commands'
import { replay } from '../../src/domain/replay'
import { parseArchive, serializeArchive, createArchive } from '../../src/domain/archive'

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

describe('标签动作（D-72、TC-UNIT-LABEL-001）', () => {
  it('贴标签写入文字与颜色，重放后保留', () => {
    const placed = place(empty(), 'flask-250')
    const labeled = run(placed.state, { type: 'LABEL', uid: placed.uid, text: '实验组1', color: '#f0b96b' })
    const instance = labeled.instances.find((item) => item.uid === placed.uid)!
    expect(instance.label).toBe('实验组1')
    expect(instance.labelColor).toBe('#f0b96b')
    const action = labeled.actions[labeled.actions.length - 1]
    expect(action.type).toBe('LABEL')

    const replayed = replay(labeled.actions, labeled.actions.length, index, DEFAULT_CONFIG).state
    expect(replayed.instances.find((item) => item.uid === placed.uid)!.label).toBe('实验组1')
  })

  it('空文字清除标签', () => {
    const placed = place(empty(), 'flask-250')
    let state = run(placed.state, { type: 'LABEL', uid: placed.uid, text: '实验组1' })
    state = run(state, { type: 'LABEL', uid: placed.uid, text: '   ' })
    expect(state.instances.find((item) => item.uid === placed.uid)!.label).toBe('')
  })

  it('非容器不能贴标签', () => {
    const placed = place(empty(), 'shaker')
    const result = executeCommand(placed.state, { type: 'LABEL', uid: placed.uid, text: 'x' }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('容器')
  })

  it('设备运行中不能贴标签', () => {
    let state = empty()
    const device = place(state, 'shaker')
    state = device.state
    const flask = place(state, 'flask-250', 300, 40)
    state = flask.state
    state = run(state, { type: 'LOAD_DEVICE', deviceUid: device.uid, containerUid: flask.uid, slotId: '1' })
    state = run(state, { type: 'START_DEVICE', deviceUid: device.uid })
    const result = executeCommand(state, { type: 'LABEL', uid: flask.uid, text: 'x' }, index)
    expect(result.ok).toBe(false)
    expect(result.rejection?.message).toContain('运行中')
  })

  it('标签动作可写入存档并读回', () => {
    const placed = place(empty(), 'flask-250')
    const labeled = run(placed.state, { type: 'LABEL', uid: placed.uid, text: 'ABC', color: '#112233' })
    const archive = createArchive({
      actions: labeled.actions,
      config: DEFAULT_CONFIG,
      contentPack: index.pack,
    })
    const parsed = parseArchive(JSON.parse(serializeArchive(archive)))
    expect(parsed.errors).toEqual([])
    expect(parsed.archive!.actions.some((action) => action.type === 'LABEL')).toBe(true)
  })
})
