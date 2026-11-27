import { describe, expect, it } from 'vitest'
import { LabStore } from '../../src/engine/store'
import { createMemoryAdapter, type StorageAdapter } from '../../src/domain/storage'
import { DEFAULT_INDEX } from '../../src/data/defaultPack'

/** TC-API-STORE-003/004/007：方案导出→清空→导入一致性；旧档迁移；保存失败提示。 */

function newStore(): LabStore {
  const index = DEFAULT_INDEX
  return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-11-26T10:00:00+08:00') })
}

describe('方案导出导入（TC-API-STORE-003）', () => {
  it('完整方案导出 → 清空 → 导入：台面、试剂、时间线一致', () => {
    const store = newStore()

    // 搭一个完整场景：两器材、加液、贴标签、自定义试剂
    const flaskUid = store.place('flask-250', 60, 80)
    store.place('shaker', 320, 60)
    store.addLiquid({
      targetUid: flaskUid,
      sourceKind: 'stock',
      reagentId: 'lb-broth',
      volumeUl: 12_500,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    store.label(flaskUid, '实验组 A')
    store.saveCustomReagent({
      name: '导出专用试剂',
      color: '#13579b',
      appearance: 'clear',
      bottleVolumeUl: 100_000,
    })

    const exportedText = store.exportData()
    const exported = JSON.parse(exportedText) as {
      customReagents: { name: string }[]
      captionOverrides: Record<string, string>
      actions: { type: string }[]
    }
    expect(exported.customReagents.some((item) => item.name === '导出专用试剂')).toBe(true)
    expect(exported.captionOverrides).toEqual({})
    expect(exported.actions.length).toBe(store.totalSteps())

    const beforeInstances = store.getSnapshot().instances.map((item) => ({
      itemId: item.itemId, x: item.x, y: item.y, volumeUl: item.volumeUl, label: item.label,
    }))
    const beforeLabels = store.timelineSteps().map((step) => step.label)

    store.clear()
    expect(store.getSnapshot().instances).toHaveLength(0)
    expect(store.totalSteps()).toBe(0)

    const result = store.importArchive(JSON.parse(exportedText) as unknown)
    expect(result.ok).toBe(true)

    const afterInstances = store.getSnapshot().instances.map((item) => ({
      itemId: item.itemId, x: item.x, y: item.y, volumeUl: item.volumeUl, label: item.label,
    }))
    expect(afterInstances).toEqual(beforeInstances)
    expect(store.timelineSteps().map((step) => step.label)).toEqual(beforeLabels)
    expect(store.customReagents().some((item) => item.name === '导出专用试剂')).toBe(true)
  })
})

describe('旧方案迁移（TC-API-STORE-004）', () => {
  it('旧 v1 .json：体积 ×1000、名称「未命名实验」', () => {
    const store = newStore()
    const legacy = {
      version: 1,
      name: undefined,
      actions: [
        { id: 'a1', type: 'PLACE', targetUid: 'f1', payload: { itemId: 'flask-250', x: 10, y: 10 } },
        { id: 'a2', type: 'ADD', targetUid: 'f1', sourceItemId: 'lb-broth', payload: { ml: 7 } },
      ],
    }
    const result = store.importArchive(legacy as unknown)
    expect(result.ok).toBe(true)
    expect(result.message).toContain('迁移')
    const flask = store.getSnapshot().instances.find((item) => item.uid === 'f1')
    expect(flask?.volumeUl).toBe(7_000)
    // 迁移按 D-48 自动补建试剂瓶 PLACE，故动作为：放置摇瓶 + 补建试剂瓶 + 加液
    const types = store.getSnapshot().actions.map((action) => action.type)
    expect(types.filter((type) => type === 'PLACE')).toHaveLength(2)
    expect(types.filter((type) => type === 'ADD_LIQUID')).toHaveLength(1)
  })
})

describe('保存失败提示（TC-API-STORE-007）', () => {
  it('存储配额满：提示保存失败，实验可继续', () => {
    const index = DEFAULT_INDEX
    const base = createMemoryAdapter(index, () => '2026-11-26T10:00:00+08:00')
    const failing: StorageAdapter = {
      ...base,
      saveCurrent: () => false,
    }
    const store = new LabStore({ index, adapter: failing })
    const uid = store.place('flask-250', 40, 40)
    expect(uid).toBeTruthy()

    const notice = store.consumeNotice()
    expect(notice).toContain('保存失败')
    // 实验未被阻断
    expect(store.getSnapshot().instances).toHaveLength(1)
    expect(store.place('flask-125', 200, 40)).toBeTruthy()
    expect(store.getSnapshot().instances).toHaveLength(2)
  })
})
