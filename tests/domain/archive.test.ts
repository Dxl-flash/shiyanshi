import { describe, expect, it } from 'vitest'
import { createArchive, parseArchive, serializeArchive } from '../../src/domain/archive'
import { DEFAULT_CONFIG } from '../../src/domain/types'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { migrateV1ToV2 } from '../../src/domain/migrate'
import { replay } from '../../src/domain/replay'
import { createLocalStorageAdapter } from '../../src/domain/storage'

const NOW = '2026-11-26T10:00:00+08:00'

function basicV1() {
  return {
    version: 1,
    actions: [
      { id: 'a1', type: 'PLACE', time: 0, targetUid: 'obj-1', payload: { itemId: 'flask-250', uid: 'obj-1', x: 10, y: 20 } },
      { id: 'a2', type: 'ADD', time: 1000, targetUid: 'obj-1', sourceItemId: 'lb-broth', payload: { ml: 10 } },
      { id: 'a3', type: 'CAP', time: 1000, targetUid: 'obj-1' },
      { id: 'a4', type: 'WAIT', time: 3000, payload: { ms: 5000 } },
      { id: 'a5', type: 'OBSERVE', time: 1000, note: '有气泡' },
    ],
  }
}

describe('存档 v2（TC-API-STORE-001/003/006）', () => {
  it('创建、序列化、解析后一致', () => {
    const archive = createArchive({
      actions: [],
      config: { ...DEFAULT_CONFIG },
      contentPack: index.pack,
      now: NOW,
    })
    const parsed = parseArchive(JSON.parse(serializeArchive(archive)))
    expect(parsed.errors).toEqual([])
    expect(parsed.archive).toEqual(archive)
  })

  it('更高版本拒绝加载', () => {
    const parsed = parseArchive({ formatVersion: 3, actions: [] })
    expect(parsed.archive).toBeNull()
    expect(parsed.errors[0]).toContain('更高版本')
  })

  it('缺少 actions 报错', () => {
    const parsed = parseArchive({ formatVersion: 2, name: 'x' })
    expect(parsed.archive).toBeNull()
    expect(parsed.errors.length).toBeGreaterThan(0)
  })
})

describe('旧存档 v1 迁移（TC-CHAR-MIG-001～005）', () => {
  it('基本动作迁移：体积 ×1000、补库存瓶、补名称与版本', () => {
    const result = migrateV1ToV2(basicV1(), index, NOW)
    expect(result.errors).toEqual([])
    const archive = result.archive!
    expect(archive.formatVersion).toBe(2)
    expect(archive.name).toBe('未命名实验')
    expect(archive.ruleSetVersion).toBe('none')
    expect(archive.config.constraintMode).toBe(DEFAULT_CONFIG.constraintMode)
    expect(archive.config.overflowPolicy).toBe(DEFAULT_CONFIG.overflowPolicy)
    expect(archive.config.recording).toBeUndefined()

    const types = archive.actions.map((action) => action.type)
    expect(types).toContain('ADD_LIQUID')
    expect(types).toContain('CLOSE')
    expect(types).toContain('WAIT_NOTE')
    expect(types).toContain('OBSERVE')

    const addAction = archive.actions.find((action) => action.type === 'ADD_LIQUID')!
    expect(addAction.type).toBe('ADD_LIQUID')
    if (addAction.type === 'ADD_LIQUID') {
      expect(addAction.payload.volumeUl).toBe(10_000)
      expect(addAction.payload.toolId).toBe('legacy-panel')
      expect(addAction.payload.sourceKind).toBe('stock')
      expect(addAction.payload.sourceUid).toBeTruthy()
    }

    const insertedBottle = archive.actions.find(
      (action) => action.type === 'PLACE' && action.payload.itemId === 'bottle-lb-broth',
    )
    expect(insertedBottle).toBeDefined()

    const replayResult = replay(archive.actions, archive.actions.length, index, archive.config)
    const flask = replayResult.state.instances.find((item) => item.defId === 'flask-250')!
    expect(flask.volumeUl).toBe(10_000)
    expect(flask.sealState).toBe('closed')
  })

  it('观察文本写入 payload.text', () => {
    const result = migrateV1ToV2(basicV1(), index, NOW)
    const observe = result.archive!.actions.find((action) => action.type === 'OBSERVE')!
    if (observe.type === 'OBSERVE') expect(observe.payload.text).toBe('有气泡')
  })

  it('设备动作迁移为装入/启动/停止', () => {
    const raw = {
      version: 1,
      actions: [
        { id: 'd1', type: 'PLACE', targetUid: 'dev', payload: { itemId: 'shaker', uid: 'dev', x: 0, y: 0 } },
        { id: 'd2', type: 'PLACE', targetUid: 'flask', payload: { itemId: 'flask-250', uid: 'flask', x: 100, y: 100 } },
        { id: 'd3', type: 'SHAKE', targetUid: 'dev', payload: { containerUid: 'flask', dx: 10, dy: 20 } },
        { id: 'd4', type: 'SHAKE', targetUid: 'dev', payload: { containerUid: 'flask', dx: 10, dy: 20 } },
        { id: 'd5', type: 'MOVE', targetUid: 'flask', payload: { x: 300, y: 300 } },
      ],
    }
    const result = migrateV1ToV2(raw, index, NOW)
    const types = result.archive!.actions.map((action) => action.type)
    expect(types.filter((type) => type === 'LOAD_DEVICE')).toHaveLength(2)
    expect(types.filter((type) => type === 'START_DEVICE')).toHaveLength(1)
    expect(types.filter((type) => type === 'STOP_DEVICE')).toHaveLength(1)
    const stopIndex = types.indexOf('STOP_DEVICE')
    const moveIndex = types.indexOf('MOVE')
    expect(stopIndex).toBeLessThan(moveIndex)

    const replayResult = replay(result.archive!.actions, result.archive!.actions.length, index, result.archive!.config)
    // 迁移只补「停止设备」，不把容器取出；后续 MOVE 因此不再被设备锁定。
    expect(replayResult.state.instances.find((item) => item.uid === 'dev')!.running).toBe(false)
    expect(replayResult.invalidActionIds).toEqual([])
  })

  it('容器换到另一台设备时，先取出再装入', () => {
    const raw = {
      version: 1,
      actions: [
        { id: 's1', type: 'PLACE', targetUid: 'shaker', payload: { itemId: 'shaker', uid: 'shaker', x: 0, y: 0 } },
        { id: 's2', type: 'PLACE', targetUid: 'centrifuge', payload: { itemId: 'centrifuge', uid: 'centrifuge', x: 400, y: 0 } },
        { id: 's3', type: 'PLACE', targetUid: 'flask', payload: { itemId: 'flask-250', uid: 'flask', x: 100, y: 100 } },
        { id: 's4', type: 'SHAKE', targetUid: 'shaker', payload: { containerUid: 'flask', dx: 10, dy: 20 } },
        { id: 's5', type: 'CENTRIFUGE', targetUid: 'centrifuge', payload: { containerUid: 'flask', dx: 10, dy: 20 } },
        { id: 's6', type: 'MOVE', targetUid: 'flask', payload: { x: 300, y: 300 } },
      ],
    }
    const result = migrateV1ToV2(raw, index, NOW)
    const types = result.archive!.actions.map((action) => action.type)
    expect(types).toContain('UNLOAD_DEVICE')
    const replayResult = replay(result.archive!.actions, result.archive!.actions.length, index, result.archive!.config)
    expect(replayResult.invalidActionIds).toEqual([])
  })

  it('孵育迁移为等待说明', () => {
    const raw = {
      version: 1,
      actions: [
        { id: 'i1', type: 'PLACE', targetUid: 'flask', payload: { itemId: 'flask-250', uid: 'flask', x: 0, y: 0 } },
        { id: 'i2', type: 'INCUBATE', targetUid: 'incubator', payload: { containerUid: 'flask' } },
      ],
    }
    const result = migrateV1ToV2(raw, index, NOW)
    const wait = result.archive!.actions.find((action) => action.type === 'WAIT_NOTE')
    expect(wait).toBeDefined()
    if (wait?.type === 'WAIT_NOTE') expect(wait.payload.text).toBe('孵育')
  })

  it('无法转换的步骤保留为 UNSUPPORTED 并在重放时失效', () => {
    const raw = { version: 1, actions: [{ id: 'u1', type: 'UNKNOWN', payload: { foo: 1 } }] }
    const result = migrateV1ToV2(raw, index, NOW)
    expect(result.archive!.actions[0].type).toBe('UNSUPPORTED')
    const replayResult = replay(result.archive!.actions, result.archive!.actions.length, index, result.archive!.config)
    expect(replayResult.invalidActionIds).toContain(result.archive!.actions[0].id)
  })
})

describe('存储适配器（TC-API-STORE-002/005/007）', () => {
  function memory(): { getItem: (key: string) => string | null; setItem: (key: string, value: string) => void; removeItem: (key: string) => void; data: Map<string, string> } {
    const data = new Map<string, string>()
    return {
      data,
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { data.set(key, value) },
      removeItem: (key) => { data.delete(key) },
    }
  }

  it('保存后读取一致', () => {
    const storage = memory()
    const adapter = createLocalStorageAdapter({ index, storage, now: () => NOW })
    const archive = createArchive({ actions: [], config: { ...DEFAULT_CONFIG }, contentPack: index.pack, now: NOW })
    adapter.saveCurrent(archive)
    const loaded = adapter.loadCurrent()
    expect(loaded.archive).toEqual(archive)
    expect(loaded.notice).toBeUndefined()
  })

  it('读取旧 localStorage 键并迁移', () => {
    const storage = memory()
    storage.setItem('biolab-session-v1', JSON.stringify({ actions: basicV1().actions, cursor: 5 }))
    const adapter = createLocalStorageAdapter({ index, storage, now: () => NOW })
    const loaded = adapter.loadCurrent()
    expect(loaded.archive?.formatVersion).toBe(2)
    expect(loaded.notice).toContain('迁移')
    expect(storage.getItem('biolab-archive-v2')).toBeTruthy()
  })

  it('损坏存档降级为空实验台并提示', () => {
    const storage = memory()
    storage.setItem('biolab-archive-v2', '{bad json')
    const adapter = createLocalStorageAdapter({ index, storage, now: () => NOW })
    const loaded = adapter.loadCurrent()
    expect(loaded.archive?.actions).toEqual([])
    expect(loaded.notice).toContain('损坏')
  })

  it('导入旧 .json 文本', () => {
    const adapter = createLocalStorageAdapter({ index, storage: memory(), now: () => NOW })
    const imported = adapter.importPlan(JSON.stringify(basicV1()))
    expect(imported.archive?.formatVersion).toBe(2)
    expect(imported.notice).toContain('迁移')
  })
})
