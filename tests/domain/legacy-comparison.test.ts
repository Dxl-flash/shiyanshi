import { describe, expect, it } from 'vitest'
import { ITEM_MAP } from '../../src/data/items'
import { TRANSITIONAL_INDEX as index } from '../../src/domain/transitionalPack'
import { migrateV1ToV2 } from '../../src/domain/migrate'
import { replay } from '../../src/domain/replay'
import type { ContentPart } from '../../src/domain/types'

/**
 * 新旧引擎对照（S2-11）。
 *
 * 这里放一份 v0.1 旧引擎的最小重放实现，只覆盖不涉及 3 处允许变化的合法操作：
 * 放置、移动、加液、设参、盖盖、等待、观察、弃去容器。
 * 旧引擎以 mL 计，对照时换算成 μL；设备弃去（BR-07）单独用新引擎测试。
 */

interface LegacyAction {
  id: string
  type: string
  targetUid?: string
  sourceItemId?: string
  payload?: Record<string, number | string>
}

interface LegacyInstance {
  uid: string
  itemId: string
  x: number
  y: number
  volume: number
  contents: Array<{ reagentId: string; ml: number }>
  capped: boolean
  params: Record<string, number>
  hostId: string | null
}

function legacyReplay(actions: LegacyAction[]): Map<string, LegacyInstance> {
  const instances = new Map<string, LegacyInstance>()
  for (const action of actions) {
    const uid = String(action.targetUid ?? '')
    if (action.type === 'PLACE') {
      const itemId = String(action.payload?.itemId ?? '')
      const def = ITEM_MAP[itemId]
      if (!def) continue
      const params: Record<string, number> = {}
      def.params?.forEach((param) => { params[param.key] = param.default })
      instances.set(uid, {
        uid,
        itemId,
        x: Number(action.payload?.x ?? 0),
        y: Number(action.payload?.y ?? 0),
        volume: 0,
        contents: [],
        capped: false,
        params,
        hostId: null,
      })
      continue
    }
    const instance = instances.get(uid)
    if (action.type === 'MOVE' && instance) {
      instance.x = Number(action.payload?.x ?? 0)
      instance.y = Number(action.payload?.y ?? 0)
      continue
    }
    if (action.type === 'ADD' && instance) {
      const def = ITEM_MAP[instance.itemId]
      const reagent = ITEM_MAP[String(action.sourceItemId ?? '')]
      if (!def || !reagent || reagent.category !== 'reagent') continue
      const ml = Math.max(0, Number(action.payload?.ml ?? 0))
      const capacity = def.capacity ?? Number.POSITIVE_INFINITY
      const next = Math.min(capacity, instance.volume + ml)
      const added = next - instance.volume
      const existing = instance.contents.find((part) => part.reagentId === reagent.id)
      if (existing) existing.ml += added
      else instance.contents.push({ reagentId: reagent.id, ml: added })
      instance.volume = next
      continue
    }
    if (action.type === 'PARAM' && instance) {
      instance.params[String(action.payload?.key)] = Number(action.payload?.value)
      continue
    }
    if (action.type === 'CAP' && instance) {
      instance.capped = !instance.capped
      continue
    }
    if (action.type === 'REMOVE') {
      instances.delete(uid)
    }
  }
  return instances
}

function normalizeContents(contents: ContentPart[]): Array<{ reagentId: string; volumeUl: number }> {
  return [...contents]
    .map((part) => ({ reagentId: part.reagentId, volumeUl: Math.round(part.volumeUl * 1000) / 1000 }))
    .sort((a, b) => a.reagentId.localeCompare(b.reagentId))
}

describe('新旧引擎对照：合法操作结果一致', () => {
  it('放置/加液/移动/盖盖/等待/观察/弃去', () => {
    const actions: LegacyAction[] = [
      { id: 'a1', type: 'PLACE', targetUid: 'flask', payload: { itemId: 'flask-250', x: 40, y: 40 } },
      { id: 'a2', type: 'ADD', targetUid: 'flask', sourceItemId: 'lb-broth', payload: { ml: 10 } },
      { id: 'a3', type: 'ADD', targetUid: 'flask', sourceItemId: 'pbs', payload: { ml: 5 } },
      { id: 'a4', type: 'MOVE', targetUid: 'flask', payload: { x: 200, y: 180 } },
      { id: 'a5', type: 'CAP', targetUid: 'flask' },
      { id: 'a6', type: 'WAIT', payload: { ms: 5000 } },
      { id: 'a7', type: 'OBSERVE', targetUid: 'flask' },
    ]

    const legacy = legacyReplay(actions).get('flask')!
    const migrated = migrateV1ToV2({ version: 1, actions }, index, '2026-11-26T10:00:00+08:00')
    expect(migrated.archive).not.toBeNull()
    const replayed = replay(migrated.archive!.actions, migrated.archive!.actions.length, index, migrated.archive!.config)
    const flask = replayed.state.instances.find((item) => item.uid === 'flask')!

    expect(flask.volumeUl).toBe(legacy.volume * 1000)
    expect(flask.x).toBe(legacy.x)
    expect(flask.y).toBe(legacy.y)
    expect(flask.sealState === 'closed').toBe(legacy.capped)
    expect(normalizeContents(flask.contents)).toEqual(
      legacy.contents.map((part) => ({ reagentId: part.reagentId, volumeUl: part.ml * 1000 })),
    )
  })

  it('弃去容器：两边都移除实例', () => {
    const actions: LegacyAction[] = [
      { id: 'a1', type: 'PLACE', targetUid: 'flask', payload: { itemId: 'flask-250', x: 40, y: 40 } },
      { id: 'a2', type: 'REMOVE', targetUid: 'flask' },
    ]
    const legacy = legacyReplay(actions)
    const migrated = migrateV1ToV2({ version: 1, actions }, index, '2026-11-26T10:00:00+08:00')
    const replayed = replay(migrated.archive!.actions, migrated.archive!.actions.length, index, migrated.archive!.config)
    expect(legacy.has('flask')).toBe(false)
    expect(replayed.state.instances.some((item) => item.uid === 'flask')).toBe(false)
  })
})
