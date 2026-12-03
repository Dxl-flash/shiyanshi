import { describe, expect, it } from 'vitest'
import { LabStore } from '../../src/engine/store'
import { createMemoryAdapter } from '../../src/domain/storage'
import { DEFAULT_INDEX } from '../../src/data/defaultPack'
import { ITEM_MAP } from '../../src/data/items'
import { currentIndex } from '../../src/data/currentIndex'

/** TC-API-CUSTOM-001/002/004/005：自定义试剂的领域行为（UI 入口见 ReagentEditor 组件测试）。 */

function newStore(): LabStore {
  const index = DEFAULT_INDEX
  return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-11-26T10:00:00+08:00') })
}

describe('自定义试剂（TC-API-CUSTOM）', () => {
  it('保存后器材库目录出现该试剂，瓶身与液体颜色同源（CUSTOM-001）', () => {
    const store = newStore()
    const result = store.saveCustomReagent({
      name: '溴酚蓝指示剂',
      color: '#123456',
      appearance: 'clear',
      bottleVolumeUl: 250_000,
    })
    expect(result.ok).toBe(true)

    const saved = store.customReagents()
    expect(saved).toHaveLength(1)
    expect(saved[0].source).toBe('custom')
    // 界面目录与液体颜色都读 ITEM_MAP（同源）——瓶身与液体颜色一致
    expect(ITEM_MAP[saved[0].id]?.color).toBe('#123456')
    // 派生库存瓶入索引，可放置（legacy id 直通到 bottle-<id>）
    expect(currentIndex().containers.has(`bottle-${saved[0].id}`)).toBe(true)
    expect(currentIndex().reagents.has(saved[0].id)).toBe(true)
  })

  it('修改名称与颜色：目录与索引同步更新（CUSTOM-002）', () => {
    const store = newStore()
    store.saveCustomReagent({ name: '旧名', color: '#111111', appearance: 'clear', bottleVolumeUl: 100_000 })
    const id = store.customReagents()[0].id

    const result = store.saveCustomReagent({
      id,
      name: '新名',
      color: '#abcdef',
      appearance: 'turbid',
      bottleVolumeUl: 500_000,
    })
    expect(result.ok).toBe(true)
    expect(store.customReagents()).toHaveLength(1)
    expect(store.customReagents()[0].name).toBe('新名')
    expect(ITEM_MAP[id]?.name).toBe('新名')
    expect(ITEM_MAP[id]?.color).toBe('#abcdef')
    expect(currentIndex().reagents.get(id)?.appearance).toBe('turbid')
  })

  it('id 与内置试剂冲突时拒绝保存（data-formats 1.2）', () => {
    const store = newStore()
    const result = store.saveCustomReagent({
      id: 'lb-broth',
      name: '冒牌 LB',
      color: '#123456',
      appearance: 'clear',
      bottleVolumeUl: 100_000,
    })
    expect(result.ok).toBe(false)
    expect(result.message).toContain('内置试剂冲突')
    expect(store.customReagents()).toHaveLength(0)
  })

  it('删除自定义试剂：目录移除、被引用容器不崩溃（CUSTOM-004）', () => {
    const store = newStore()
    store.saveCustomReagent({ name: '临时试剂', color: '#654321', appearance: 'clear', bottleVolumeUl: 100_000 })
    const id = store.customReagents()[0].id

    const flaskUid = store.place('flask-250', 40, 40)
    const added = store.addLiquid({
      targetUid: flaskUid,
      sourceKind: 'stock',
      reagentId: id,
      volumeUl: 5_000,
      toolId: 'legacy-panel',
      freshTool: false,
    })
    expect(added.ok).toBe(true)
    expect(store.reagentUsageCount(id)).toBe(1)

    const removed = store.deleteCustomReagent(id)
    expect(removed.ok).toBe(true)
    expect(store.customReagents()).toHaveLength(0)
    expect(ITEM_MAP[id]).toBeUndefined()
    // 容器内容仍保留引用（计数不崩），渲染侧对缺失定义走「未知试剂」分支
    expect(store.reagentUsageCount(id)).toBe(1)
    const state = store.getSnapshot()
    expect(state.instances.some((item) => item.contents.some((part) => part.reagentId === id))).toBe(true)
  })

  it('deleteCustomReagent 拒绝内置；deleteLibraryItem 可删内置（US-56）', () => {
    const store = newStore()
    // 自定义删除入口仍拒绝内置 id
    const viaCustom = store.deleteCustomReagent('lb-broth')
    expect(viaCustom.ok).toBe(false)
    expect(store.customReagents()).toHaveLength(0)

    // 库删除入口可删内置试剂（记入本地覆盖）
    const viaLibrary = store.deleteLibraryItem('lb-broth')
    expect(viaLibrary.ok).toBe(true)
    expect(ITEM_MAP['lb-broth']).toBeUndefined()
    expect(currentIndex().reagents.has('lb-broth')).toBe(false)
    // 对应库存瓶一并移除
    expect(currentIndex().containers.has('bottle-lb-broth')).toBe(false)
  })

  it('含自定义试剂的方案导出再导入：自定义试剂随方案保存（CUSTOM-005）', () => {
    const store = newStore()
    store.saveCustomReagent({ name: '随行试剂', color: '#22aa66', appearance: 'clear', bottleVolumeUl: 100_000 })
    const exported = JSON.parse(store.exportData()) as { customReagents: { id: string; name: string }[] }
    expect(exported.customReagents.some((item) => item.name === '随行试剂')).toBe(true)

    const revived = newStore()
    const imported = revived.importArchive(JSON.parse(store.exportData()) as unknown)
    expect(imported.ok).toBe(true)
    expect(revived.customReagents().some((item) => item.name === '随行试剂')).toBe(true)
    const id = revived.customReagents()[0].id
    expect(ITEM_MAP[id]?.color).toBe('#22aa66')
    expect(currentIndex().containers.has(`bottle-${id}`)).toBe(true)
  })
})
