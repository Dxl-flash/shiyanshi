import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { migrateV1ToV2 } from '../../src/domain/migrate'
import { parseArchive } from '../../src/domain/archive'
import { replay } from '../../src/domain/replay'
import { DEFAULT_CONFIG } from '../../src/domain/types'

const fixtures = join(__dirname, '../fixtures')
const NOW = '2026-11-30T10:00:00+08:00'

function load(name: string): unknown {
  return JSON.parse(readFileSync(join(fixtures, name), 'utf8'))
}

/** 真实旧存档夹具（data-formats §5、TC-CHAR-MIG-001～005）。 */
describe('旧存档夹具迁移（TC-CHAR-MIG-001～005）', () => {
  it('MIG-001 archive-v1-basic：formatVersion=2、名称、体积×1000、补默认', () => {
    const result = migrateV1ToV2(load('archive-v1-basic.json'), index, NOW)
    expect(result.errors).toEqual([])
    const archive = result.archive!
    expect(archive.formatVersion).toBe(2)
    expect(archive.name).toBe('未命名实验')
    expect(archive.ruleSetVersion).toBe('none')
    expect(archive.config.constraintMode).toBe(DEFAULT_CONFIG.constraintMode)
    expect(archive.config.overflowPolicy).toBe(DEFAULT_CONFIG.overflowPolicy)
    expect(archive.config.recording).toBeUndefined()
    const add = archive.actions.find((a) => a.type === 'ADD_LIQUID')!
    expect(add.type).toBe('ADD_LIQUID')
    if (add.type === 'ADD_LIQUID') expect(add.payload.volumeUl).toBe(10_000)
  })

  it('MIG-002 旧 ADD 来源试剂定义 → 补建库存瓶', () => {
    const result = migrateV1ToV2(load('archive-v1-basic.json'), index, NOW)
    const bottle = result.archive!.actions.find(
      (a) => a.type === 'PLACE' && a.payload.itemId === 'bottle-lb-broth',
    )
    expect(bottle).toBeDefined()
    const add = result.archive!.actions.find((a) => a.type === 'ADD_LIQUID')!
    if (add.type === 'ADD_LIQUID') {
      expect(add.payload.sourceKind).toBe('stock')
      expect(add.payload.sourceUid).toBeTruthy()
    }
  })

  it('MIG-003 旧 CAP → 按前序状态转 OPEN/CLOSE', () => {
    const result = migrateV1ToV2(load('archive-v1-basic.json'), index, NOW)
    const types = result.archive!.actions.map((a) => a.type)
    expect(types).toContain('CLOSE')
    const replayed = replay(
      result.archive!.actions, result.archive!.actions.length, index, result.archive!.config,
    )
    const flask = replayed.state.instances.find((i) => i.defId === 'flask-250')
    expect(flask?.sealState).toBe('closed')
  })

  it('MIG-004 设备动作 → LOAD/START/STOP；孵育 → 等待说明', () => {
    const result = migrateV1ToV2(load('archive-v1-devices.json'), index, NOW)
    expect(result.errors).toEqual([])
    const types = result.archive!.actions.map((a) => a.type)
    expect(types.filter((t) => t === 'LOAD_DEVICE').length).toBeGreaterThanOrEqual(2)
    expect(types).toContain('START_DEVICE')
    expect(types).toContain('STOP_DEVICE')
    expect(types).toContain('WAIT_NOTE')
    const wait = result.archive!.actions.find((a) => a.type === 'WAIT_NOTE')
    if (wait?.type === 'WAIT_NOTE') expect(wait.payload.text).toBe('孵育')
    const replayed = replay(
      result.archive!.actions, result.archive!.actions.length, index, result.archive!.config,
    )
    expect(replayed.invalidActionIds).toEqual([])
  })

  it('MIG-005 无法转换 → UNSUPPORTED，重放标失效，不丢原始数据', () => {
    const raw = load('archive-v1-corrupt.json') as {
      actions: { id: string; type: string; payload?: unknown }[]
    }
    const result = migrateV1ToV2(raw, index, NOW)
    expect(result.archive).not.toBeNull()
    const unsupported = result.archive!.actions.filter((a) => a.type === 'UNSUPPORTED')
    expect(unsupported.length).toBeGreaterThanOrEqual(1)
    // 原始 type/payload 保留在 originalPayload/originalType
    const first = unsupported[0]
    if (first.type === 'UNSUPPORTED') {
      expect(first.payload.originalType).toBe('MYSTERY_ACTION')
      // 迁移器把整条旧动作塞进 originalPayload，不丢数据
      expect(first.payload.originalPayload).toMatchObject({
        id: 'bad1',
        type: 'MYSTERY_ACTION',
        payload: { foo: 1 },
      })
    }
    const replayed = replay(
      result.archive!.actions, result.archive!.actions.length, index, result.archive!.config,
    )
    expect(replayed.invalidActionIds).toContain(unsupported[0].id)
  })

  it('损坏 v2 结构：parseArchive 报错而不是崩溃', () => {
    const parsed = parseArchive({ formatVersion: 2, actions: 'not-an-array' })
    expect(parsed.archive).toBeNull()
    expect(parsed.errors.length).toBeGreaterThan(0)
  })
})
