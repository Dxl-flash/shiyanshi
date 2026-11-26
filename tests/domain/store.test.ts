import { describe, expect, it } from 'vitest'
import { LabStore } from '../../src/engine/store'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { createMemoryAdapter } from '../../src/domain/storage'
import { parseArchive } from '../../src/domain/archive'
import { formatVolume } from '../../src/domain/units'

function freshStore(): LabStore {
  return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-11-26T10:00:00+08:00') })
}

describe('状态仓：旧界面通过新命令入口操作', () => {
  it('放置、加液、撤销、重做、跳转、清空', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    expect(uid).toBeTruthy()
    expect(store.getSnapshot().instances[0].itemId).toBe('flask-250')
    expect(store.getSnapshot().instances[0].volumeUl).toBe(0)

    const add = store.add(uid, 'lb-broth', 10)
    expect(add.ok).toBe(true)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)
    expect(formatVolume(store.getSnapshot().instances[0].volumeUl)).toBe('10 mL')

    store.undo()
    expect(store.getSnapshot().instances[0].volumeUl).toBe(0)
    store.redo()
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)

    store.seek(1)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(0)
    store.seek(2)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)

    store.clear()
    expect(store.getSnapshot().instances).toHaveLength(0)
    expect(store.totalSteps()).toBe(0)
  })

  it('旧面板加液不要求台面有试剂瓶、不消耗枪头', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    const result = store.add(uid, 'lb-broth', 10)
    expect(result.ok).toBe(true)
    const action = store.getAllActions().find((item) => item.type === 'ADD_LIQUID')
    expect(action).toBeDefined()
    if (action?.type === 'ADD_LIQUID') {
      expect(action.payload.toolId).toBe('legacy-panel')
      expect(action.payload.sourceKind).toBe('stock')
      expect(action.payload.sourceUid).toBeUndefined()
    }
  })

  it('放置试剂瓶后，旧面板加液会把它当作来源', () => {
    const store = freshStore()
    const target = store.place('flask-250', 200, 100)
    const bottle = store.place('lb-broth', 60, 100)
    expect(bottle).toBeTruthy()
    expect(store.getSnapshot().instances.find((item) => item.uid === bottle)?.itemId).toBe('lb-broth')

    const result = store.add(target, 'lb-broth', 5)
    expect(result.ok).toBe(true)
    const action = store.getAllActions().find((item) => item.type === 'ADD_LIQUID')
    if (action?.type === 'ADD_LIQUID') {
      expect(action.payload.sourceUid).toBe(bottle)
    }
  })

  it('旧设备按钮仍按 v0.1 语义工作，时间线只有一条', () => {
    const store = freshStore()
    const device = store.place('shaker', 50, 50)
    const container = store.place('flask-250', 300, 100)
    const before = store.totalSteps()
    const result = store.useDevice('SHAKE', device, container)
    expect(result.ok).toBe(true)
    expect(store.totalSteps()).toBe(before + 1)
    const moved = store.getSnapshot().instances.find((item) => item.uid === container)!
    expect(moved.hostId).toBe(device)
    expect(moved.x).toBe(50)
    expect(moved.y).toBe(-20)
    const snapshots = store.snapshots()
    expect(snapshots[snapshots.length - 1].label).toBe('震荡')
    const actions = store.getAllActions()
    expect(actions[actions.length - 1].type).toBe('SHAKE')
  })

  it('弃去设备时，槽内容器回到台面', () => {
    const store = freshStore()
    const device = store.place('shaker', 50, 50)
    const container = store.place('flask-250', 300, 100)
    store.useDevice('SHAKE', device, container)
    const result = store.remove(device)
    expect(result.ok).toBe(true)
    const survivor = store.getSnapshot().instances.find((item) => item.uid === container)
    expect(survivor).toBeDefined()
    expect(survivor?.hostId).toBeNull()
  })

  it('快照标签覆盖旧界面的操作', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.toggleCap(uid)
    store.wait(5000)
    const labels = store.snapshots().map((item) => item.label)
    expect(labels[0]).toBe('初始状态')
    expect(labels[1]).toContain('放置')
    expect(labels[2]).toContain('加 10 mL')
    expect(labels[3]).toBe('盖盖')
    expect(labels[4]).toBe('等待 5 秒')
  })

  it('导出 v2 存档并可重新导入', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    const text = store.exportData()
    const parsed = parseArchive(JSON.parse(text))
    expect(parsed.errors).toEqual([])
    expect(parsed.archive?.formatVersion).toBe(2)
    expect(parsed.archive?.actions).toHaveLength(2)

    const another = freshStore()
    const imported = another.importArchive(JSON.parse(text))
    expect(imported.ok).toBe(true)
    expect(another.totalSteps()).toBe(2)
    expect(another.getSnapshot().instances[0].volumeUl).toBe(10_000)
  })

  it('导入旧 v1 存档并迁移', () => {
    const store = freshStore()
    const result = store.importArchive({
      version: 1,
      actions: [
        { id: 'a1', type: 'PLACE', targetUid: 'obj-1', payload: { itemId: 'flask-250', uid: 'obj-1', x: 10, y: 20 } },
        { id: 'a2', type: 'ADD', targetUid: 'obj-1', sourceItemId: 'lb-broth', payload: { ml: 10 } },
      ],
    })
    expect(result.ok).toBe(true)
    const flask = store.getSnapshot().instances.find((item) => item.itemId === 'flask-250')!
    expect(flask.volumeUl).toBe(10_000)
  })

  it('拒绝的操作不改变状态、不截断未来动作', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.undo()
    const before = store.totalSteps()
    const rejected = store.add(uid, 'lb-broth', 0)
    expect(rejected.ok).toBe(false)
    expect(store.totalSteps()).toBe(before)
    store.redo()
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)
  })

  it('撤销后再做新操作会截断未来动作', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.undo()
    store.add(uid, 'pbs', 20)
    expect(store.totalSteps()).toBe(2)
    const instance = store.getSnapshot().instances[0]
    expect(instance.volumeUl).toBe(20_000)
    expect(instance.contents).toEqual([{ reagentId: 'pbs', volumeUl: 20_000 }])
  })

  it('seek 钳制到 [0, 步数]', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.seek(999)
    expect(store.getCursor()).toBe(2)
    store.seek(-5)
    expect(store.getCursor()).toBe(0)
  })

  it('快照时间是每步固定增量，不重复累计（TC-CHAR-025）', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.wait(5000)
    const times = store.snapshots().map((item) => item.time)
    expect(times).toEqual([0, 2000, 4000, 6000])
  })
})
