import { describe, expect, it } from 'vitest'
import { LabStore } from '../../src/engine/store'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { createMemoryAdapter } from '../../src/domain/storage'

function freshStore(): LabStore {
  return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-11-26T10:00:00+08:00') })
}

describe('第 3 步状态仓：标签、封口、设备', () => {
  it('贴标签进入时间线并可从视图读到', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    const result = store.label(uid, '实验组1', '#f0b96b')
    expect(result.ok).toBe(true)
    const item = store.getSnapshot().instances.find((instance) => instance.uid === uid)!
    expect(item.label).toBe('实验组1')
    expect(item.labelColor).toBe('#f0b96b')
    expect(store.timelineSteps().some((step) => step.label.includes('实验组1'))).toBe(true)
  })

  it('首次盖盖可以选择封口类型，开盖后保留类型', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.toggleSeal(uid, 'vent-membrane')
    let item = store.getSnapshot().instances.find((instance) => instance.uid === uid)!
    expect(item.capped).toBe(true)
    expect(item.sealId).toBe('vent-membrane')
    store.toggleSeal(uid)
    item = store.getSnapshot().instances.find((instance) => instance.uid === uid)!
    expect(item.capped).toBe(false)
    expect(item.sealId).toBe('vent-membrane')
  })

  it('装入 → 启动 → 运行中锁定 → 停止 → 取出', () => {
    const store = freshStore()
    const device = store.place('shaker', 400, 100)
    const flask = store.place('flask-250', 100, 100)
    expect(store.loadDevice(device, flask, '1').ok).toBe(true)
    expect(store.startDevice(device).ok).toBe(true)
    expect(store.getSnapshot().instances.find((item) => item.uid === device)!.running).toBe(true)
    expect(store.move(flask, 200, 200).ok).toBe(false)
    expect(store.stopDevice(device).ok).toBe(true)
    expect(store.unloadDevice(device, flask, '1').ok).toBe(true)
    expect(store.getSnapshot().instances.find((item) => item.uid === flask)!.hostId).toBeNull()
  })
})

describe('第 3 步状态仓：时间线删除、恢复、继续', () => {
  it('删除后可撤销与重做', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    const addAction = store.getAllActions()[1]
    store.deleteStep(addAction.id)
    expect(store.timelineSteps()[2].deleted).toBe(true)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(0)

    store.undo()
    expect(store.timelineSteps()[2].deleted).toBe(false)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)

    store.redo()
    expect(store.timelineSteps()[2].deleted).toBe(true)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(0)
  })

  it('恢复此步让失效步骤自动恢复', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    const placeAction = store.getAllActions()[0]
    store.deleteStep(placeAction.id)
    expect(store.timelineSteps()[2].invalid).toBe(true)
    store.restoreStep(placeAction.id)
    expect(store.timelineSteps()[2].invalid).toBe(false)
  })

  it('从这里继续移除后续步骤，撤销一次全部恢复', () => {
    const store = freshStore()
    const uid = store.place('flask-250', 100, 100)
    store.add(uid, 'lb-broth', 10)
    store.wait(5000)
    expect(store.totalSteps()).toBe(3)
    const first = store.getAllActions()[0]
    store.continueFrom(first.id)
    expect(store.totalSteps()).toBe(1)
    expect(store.getCursor()).toBe(1)
    store.undo()
    expect(store.totalSteps()).toBe(3)
    expect(store.getSnapshot().instances[0].volumeUl).toBe(10_000)
  })
})
