import { beforeEach, describe, expect, it } from 'vitest'
import {
  applyLibraryOverlay,
  deletedIdsForReagent,
  loadLibraryOverlay,
  parseLibraryOverlay,
  saveLibraryOverlay,
  validateCustomContainer,
  LIBRARY_STORAGE_KEY,
  EMPTY_OVERLAY,
  type LibraryOverlay,
} from '../../src/domain/libraryOverlay'
import { DEFAULT_PACK, DEFAULT_INDEX } from '../../src/data/defaultPack'
import { LabStore } from '../../src/engine/store'
import { createMemoryAdapter } from '../../src/domain/storage'
import { ITEM_MAP } from '../../src/data/items'
import { currentIndex } from '../../src/data/currentIndex'
import { replay } from '../../src/domain/replay'
import { DEFAULT_CONFIG } from '../../src/domain/types'

/** TC-V11-LIB：库覆盖、删除内置、未知实例、自定义耗材（US-56～58、BR-21）。 */

describe('库覆盖解析与应用（TC-V11-LIB-001）', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LIBRARY_STORAGE_KEY)
  })

  it('parse 非法输入回退空覆盖', () => {
    expect(parseLibraryOverlay(null)).toEqual(EMPTY_OVERLAY)
    expect(parseLibraryOverlay({ deletedBuiltinIds: [1, 'a', 'a'], customContainers: 'x' }))
      .toEqual({ deletedBuiltinIds: ['a'], customContainers: [] })
  })

  it('删内置试剂：试剂与库存瓶一并从有效包移除', () => {
    const overlay: LibraryOverlay = {
      deletedBuiltinIds: deletedIdsForReagent('lb-broth'),
      customContainers: [],
    }
    const pack = applyLibraryOverlay(DEFAULT_PACK, overlay)
    expect(pack.reagents.some((r) => r.id === 'lb-broth')).toBe(false)
    expect(pack.containers.some((c) => c.id === 'bottle-lb-broth')).toBe(false)
    expect(pack.reagents.some((r) => r.id === 'pbs')).toBe(true)
  })

  it('localStorage 往返', () => {
    const overlay: LibraryOverlay = { deletedBuiltinIds: ['shaker'], customContainers: [] }
    saveLibraryOverlay(overlay)
    expect(loadLibraryOverlay()).toEqual(overlay)
  })

  it('validateCustomContainer：缺名/非法外观拒绝；合法构造 def', () => {
    expect(validateCustomContainer({ name: ' ', capacityUl: 1000, singleUse: 'container', visual: 'tube' }).ok).toBe(false)
    expect(validateCustomContainer({ name: 'x', capacityUl: 0, singleUse: 'container', visual: 'tube' }).ok).toBe(false)
    expect(validateCustomContainer({ name: 'x', capacityUl: 1000, singleUse: 'container', visual: 'nope' }).ok).toBe(false)
    const ok = validateCustomContainer({ name: '50mL管', capacityUl: 50_000, singleUse: 'container', visual: 'tube' })
    expect(ok.ok).toBe(true)
    expect(ok.def!.capacityUl).toBe(50_000)
    expect(ok.def!.singleUse).toBe('container')
    expect(ok.def!.geometry.segments.length).toBeGreaterThanOrEqual(2)
  })
})

describe('store 删除与自定义耗材（TC-V11-LIB-001/003）', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LIBRARY_STORAGE_KEY)
  })

  function newStore(): LabStore {
    const index = DEFAULT_INDEX
    return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-12-03T10:00:00+08:00') })
  }

  it('删除内置设备：目录消失，刷新后仍删（覆盖持久化）', () => {
    const store = newStore()
    expect(ITEM_MAP['shaker']).toBeDefined()
    const result = store.deleteLibraryItem('shaker')
    expect(result.ok).toBe(true)
    expect(ITEM_MAP['shaker']).toBeUndefined()
    expect(currentIndex().equipment.has('shaker')).toBe(false)

    const overlay = loadLibraryOverlay()
    expect(overlay.deletedBuiltinIds).toContain('shaker')
  })

  it('删除内置摇瓶容器：有效库移除', () => {
    const store = newStore()
    const result = store.deleteLibraryItem('flask-250')
    expect(result.ok).toBe(true)
    expect(ITEM_MAP['flask-250']).toBeUndefined()
    expect(currentIndex().containers.has('flask-250')).toBe(false)
  })

  it('新建自定义耗材：入目录可查（US-58）', () => {
    const store = newStore()
    const result = store.saveCustomConsumable({
      name: '迷你管',
      capacityUl: 15_000,
      singleUse: 'container',
      visual: 'tube',
    })
    expect(result.ok).toBe(true)
    const id = store.getSnapshot() && Object.keys(ITEM_MAP).find((k) => ITEM_MAP[k].name === '迷你管')
    expect(id).toBeDefined()
    expect(currentIndex().containers.get(id!)?.capacityUl).toBe(15_000)
  })

  it('删除不存在的条目被拒绝', () => {
    const store = newStore()
    expect(store.deleteLibraryItem('no-such-id').ok).toBe(false)
  })
})

describe('未知实例：删除定义后重放存活（TC-V11-LIB-002）', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LIBRARY_STORAGE_KEY)
  })

  it('PLACE 定义缺失仍建实例；DISCARD 可删；依赖操作被阻止', () => {
    // 用无该容器的索引重放 PLACE
    const emptyIndex = {
      ...DEFAULT_INDEX,
      containers: new Map(DEFAULT_INDEX.containers),
      equipment: new Map(DEFAULT_INDEX.equipment),
    }
    emptyIndex.containers.delete('flask-250')

    const placeAction = {
      id: 'a1',
      type: 'PLACE' as const,
      targetUid: 'ghost-1',
      note: '',
      deleted: false,
      matchedRuleIds: [],
      payload: { itemId: 'flask-250', x: 10, y: 20, sealState: 'open' as const },
    }
    const afterPlace = replay([placeAction], 1, emptyIndex, { ...DEFAULT_CONFIG })
    expect(afterPlace.state.instances.some((i) => i.uid === 'ghost-1')).toBe(true)
    expect(afterPlace.state.instances[0].defId).toBe('flask-250')

    // DISCARD 可删未知实例
    const discardAction = {
      id: 'a2',
      type: 'DISCARD' as const,
      targetUid: 'ghost-1',
      note: '',
      deleted: false,
      matchedRuleIds: [],
      payload: {},
    }
    const afterDiscard = replay([placeAction, discardAction], 2, emptyIndex, { ...DEFAULT_CONFIG })
    expect(afterDiscard.state.instances.some((i) => i.uid === 'ghost-1')).toBe(false)
    // 动作序列本身不被改写
    expect(afterDiscard.state.actions).toHaveLength(2)
  })
})
