import type {
  Action,
  ContentPackIndex,
  ContentPart,
  DomainState,
  InstanceState,
} from './types'
import { DEFAULT_CONFIG } from './types'
import { createArchive, type ArchiveV2 } from './archive'
import { findFreeSpot, newUid } from './state'
import { stockBottleForReagent } from './contentPack'
import { resolveLegacyItemId } from './contentPack'

/**
 * 旧存档 v1 → v2 迁移（spec 7.5、data-formats 2.5）。
 *
 * v0.1 的动作以毫升记录、没有工具、没有封口类型。迁移时一律换算成 μL，
 * 旧加液补 `legacy-panel`，缺少库存瓶时插入 `PLACE`；转换不了的步骤保留为
 * `UNSUPPORTED`，不丢数据。
 */

interface V1Action {
  id?: string
  type?: string
  time?: number
  targetUid?: string
  sourceItemId?: string
  payload?: Record<string, unknown>
  note?: string
}

export interface MigrationResult {
  archive: ArchiveV2 | null
  errors: string[]
  warnings: string[]
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback
}

function asNumber(value: unknown, fallback = 0): number {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : fallback
}

function emptyState(instances: InstanceState[]): DomainState {
  return {
    instances,
    actions: [],
    cursor: 0,
    config: { ...DEFAULT_CONFIG },
    invalidActionIds: [],
  }
}

function actionBase(id: string, note = ''): Pick<Action, 'id' | 'note' | 'deleted' | 'matchedRuleIds'> {
  return { id, note, deleted: false, matchedRuleIds: [] }
}

function addContents(contents: ContentPart[], reagentId: string, volumeUl: number): ContentPart[] {
  const existing = contents.find((part) => part.reagentId === reagentId)
  if (existing) {
    return contents.map((part) => (part.reagentId === reagentId ? { ...part, volumeUl: part.volumeUl + volumeUl } : part))
  }
  return [...contents, { reagentId, volumeUl }]
}

function seat(sim: Map<string, InstanceState>, index: ContentPackIndex, device: InstanceState, container: InstanceState): string {
  if (container.hostId === device.uid && container.slotId) return container.slotId
  const def = index.equipment.get(device.defId)
  const slot = def?.slots.find((candidate) => ![...sim.values()].some(
    (item) => item.hostId === device.uid && item.slotId === candidate.id,
  )) ?? def?.slots[0]
  const slotId = slot?.id ?? '1'
  sim.set(container.uid, { ...container, hostId: device.uid, slotId })
  return slotId
}

export function migrateV1ToV2(
  raw: unknown,
  index: ContentPackIndex,
  now = new Date().toISOString(),
): MigrationResult {
  const errors: string[] = []
  const warnings: string[] = []
  if (typeof raw !== 'object' || raw === null) {
    return { archive: null, errors: ['旧存档不是对象'], warnings }
  }
  const record = raw as Record<string, unknown>
  const oldActions = Array.isArray(record.actions) ? (record.actions as V1Action[]) : null
  if (!oldActions) {
    return { archive: null, errors: ['旧存档没有 actions 数组'], warnings }
  }

  const sim = new Map<string, InstanceState>()
  const out: Action[] = []
  const lastDeviceIndex = new Map<string, number>()
  oldActions.forEach((action, position) => {
    if (action.type === 'SHAKE' || action.type === 'CENTRIFUGE') {
      const containerUid = asString(action.payload?.containerUid)
      if (containerUid) lastDeviceIndex.set(containerUid, position)
    }
  })

  const stopBefore = (containerUid: string | undefined) => {
    if (!containerUid) return
    const container = sim.get(containerUid)
    if (!container?.hostId) return
    const device = sim.get(container.hostId)
    if (!device?.running) return
    out.push({ ...actionBase(newUid('act')), type: 'STOP_DEVICE', targetUid: device.uid, payload: {} })
    sim.set(device.uid, { ...device, running: false })
  }

  const ensureStockBottle = (reagentId: string): string | null => {
    const existing = [...sim.values()].find((instance) => {
      const def = index.containers.get(instance.defId)
      return def?.stock && def.reagentId === reagentId
    })
    if (existing) return existing.uid
    const def = stockBottleForReagent(index, reagentId)
    if (!def) return null
    const spot = findFreeSpot(emptyState([...sim.values()]), index, def)
    const uid = newUid('obj')
    const instance: InstanceState = {
      uid,
      defId: def.id,
      x: spot.x,
      y: spot.y,
      volumeUl: 0,
      contents: [],
      sealState: 'open',
      sealId: null,
      label: '',
      params: {},
      hostId: null,
      slotId: null,
      everAdded: [],
      running: false,
    }
    sim.set(uid, instance)
    out.push({
      ...actionBase(newUid('act')),
      type: 'PLACE',
      targetUid: uid,
      payload: { itemId: def.id, x: spot.x, y: spot.y, sealState: 'open' },
    })
    return uid
  }

  oldActions.forEach((action, position) => {
    const type = action.type ?? ''
    const targetUid = asString(action.targetUid)
    const containerUid = asString(action.payload?.containerUid)

    // 先处理「容器下一次被操作前补停止」。
    stopBefore(targetUid)
    if (containerUid && containerUid !== targetUid) stopBefore(containerUid)

    if (type === 'SHAKE' || type === 'CENTRIFUGE') {
      const device = sim.get(targetUid)
      const container = sim.get(containerUid)
      if (!device || !container) {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'UNSUPPORTED',
          payload: { originalType: type, originalPayload: { ...action } },
        })
        return
      }
      // 同一设备要装入另一个容器时，先停止正在运行的设备。
      if (device.running && container.hostId !== device.uid) {
        out.push({
          ...actionBase(newUid('act')),
          type: 'STOP_DEVICE',
          targetUid: device.uid,
          payload: {},
        })
        sim.set(device.uid, { ...device, running: false })
      }
      // 容器原来在另一台设备里时，先取出，否则新 LOAD_DEVICE 会被拒绝。
      if (container.hostId && container.hostId !== device.uid && container.slotId) {
        out.push({
          ...actionBase(newUid('act')),
          type: 'UNLOAD_DEVICE',
          targetUid: container.hostId,
          payload: { containerUid: container.uid, slotId: container.slotId },
        })
        sim.set(container.uid, { ...container, hostId: null, slotId: null })
      }
      const slotId = seat(sim, index, device, container)
      out.push({
        ...actionBase(newUid('act')),
        type: 'LOAD_DEVICE',
        targetUid: device.uid,
        payload: { containerUid: container.uid, slotId },
      })
      if (lastDeviceIndex.get(containerUid) === position) {
        out.push({
          ...actionBase(newUid('act')),
          type: 'START_DEVICE',
          targetUid: device.uid,
          payload: {},
        })
        sim.set(device.uid, { ...device, running: true })
      }
      return
    }

    if (type === 'PLACE') {
      const oldItemId = asString(action.payload?.itemId)
      const defId = resolveLegacyItemId(index, oldItemId)
      const def = index.containers.get(defId) ?? index.equipment.get(defId)
      if (!def) {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'UNSUPPORTED',
          payload: { originalType: type, originalPayload: { ...action } },
        })
        return
      }
      const uid = asString(action.payload?.uid, targetUid || newUid('obj'))
      const x = asNumber(action.payload?.x)
      const y = asNumber(action.payload?.y)
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'PLACE',
        targetUid: uid,
        payload: { itemId: def.id, x, y, sealState: 'open' },
      })
      sim.set(uid, {
        uid,
        defId: def.id,
        x,
        y,
        volumeUl: 0,
        contents: [],
        sealState: 'open',
        sealId: null,
        label: '',
        params: {},
        hostId: null,
        slotId: null,
        everAdded: [],
        running: false,
      })
      return
    }

    if (type === 'MOVE') {
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'MOVE',
        targetUid,
        payload: { x: asNumber(action.payload?.x), y: asNumber(action.payload?.y) },
      })
      const instance = sim.get(targetUid)
      if (instance) sim.set(targetUid, { ...instance, x: asNumber(action.payload?.x), y: asNumber(action.payload?.y) })
      return
    }

    if (type === 'REMOVE') {
      out.push({ ...actionBase(asString(action.id, newUid('act'))), type: 'DISCARD', targetUid, payload: {} })
      const instance = sim.get(targetUid)
      if (instance) {
        const hosted = [...sim.values()].filter((item) => item.hostId === targetUid)
        hosted.forEach((container) => {
          sim.set(container.uid, { ...container, hostId: null, slotId: null })
        })
      }
      sim.delete(targetUid)
      return
    }

    if (type === 'ADD') {
      const reagentId = asString(action.sourceItemId)
      const ml = asNumber(action.payload?.ml)
      const volumeUl = ml * 1000
      if (!reagentId || !(volumeUl > 0)) {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'UNSUPPORTED',
          payload: { originalType: type, originalPayload: { ...action } },
        })
        return
      }
      const bottleUid = ensureStockBottle(reagentId)
      if (!bottleUid) {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'UNSUPPORTED',
          payload: { originalType: type, originalPayload: { ...action } },
        })
        warnings.push(`旧加液引用了不存在的试剂 ${reagentId}，已标为无法转换`)
        return
      }
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'ADD_LIQUID',
        targetUid,
        payload: {
          sourceKind: 'stock',
          sourceUid: bottleUid,
          reagentId,
          volumeUl,
          toolId: 'legacy-panel',
          freshTool: false,
        },
      })
      const target = sim.get(targetUid)
      if (target) {
        sim.set(targetUid, {
          ...target,
          volumeUl: target.volumeUl + volumeUl,
          contents: addContents(target.contents, reagentId, volumeUl),
          everAdded: target.everAdded.includes(reagentId) ? target.everAdded : [...target.everAdded, reagentId],
        })
      }
      return
    }

    if (type === 'PARAM') {
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'SET_PARAM',
        targetUid,
        payload: { key: asString(action.payload?.key), value: asNumber(action.payload?.value) },
      })
      return
    }

    if (type === 'CAP') {
      const target = sim.get(targetUid)
      const closed = target?.sealState === 'closed'
      if (closed) {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'OPEN',
          targetUid,
          payload: {},
        })
      } else {
        out.push({
          ...actionBase(asString(action.id, newUid('act'))),
          type: 'CLOSE',
          targetUid,
          payload: { sealId: 'screw-cap' },
        })
      }
      if (target) {
        sim.set(targetUid, closed
          ? { ...target, sealState: 'open' }
          : { ...target, sealState: 'closed', sealId: 'screw-cap' })
      }
      return
    }

    if (type === 'INCUBATE') {
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'WAIT_NOTE',
        payload: { durationSec: 1, text: '孵育' },
      })
      return
    }

    if (type === 'WAIT') {
      const ms = asNumber(action.payload?.ms)
      out.push({
        ...actionBase(asString(action.id, newUid('act'))),
        type: 'WAIT_NOTE',
        payload: {
          durationSec: ms > 0 ? ms / 1000 : 1,
          text: action.note?.trim() || '等待',
        },
      })
      return
    }

    if (type === 'OBSERVE') {
      out.push({
        ...actionBase(asString(action.id, newUid('act')), action.note ?? ''),
        type: 'OBSERVE',
        targetUid: targetUid || undefined,
        payload: { text: action.note ?? '' },
      })
      return
    }

    out.push({
      ...actionBase(asString(action.id, newUid('act'))),
      type: 'UNSUPPORTED',
      payload: { originalType: type, originalPayload: { ...action } },
    })
  })

  const archive = createArchive({
    actions: out,
    config: { ...DEFAULT_CONFIG },
    cursor: out.length,
    name: '未命名实验',
    contentPack: index.pack,
    ruleSetVersion: 'none',
    now,
  })
  return { archive, errors, warnings }
}
