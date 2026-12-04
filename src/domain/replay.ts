import type {
  Action,
  ApplyResult,
  ContentPackIndex,
  ContentPart,
  DomainState,
  InstanceState,
  RuntimeConfig,
} from './types'
import { clampDisplayScale } from './types'
import { containerDefOf, equipmentDefOf, findFreeSpot, findInstance, isContainer, isEquipment, replaceInstance } from './state'
import { approxEqual } from './units'
import { containerPositionInSlot, slotLayouts } from './layout'
import { applyRuleSet, EMPTY_RULE_SET, type RuleSet, type VisualEffectRequest } from './rules'
import { fillLimitMessage, fillLimitUl } from './validation'

/**
 * 动作重放（BR-10、BR-15）。
 *
 * 所有状态变化都是纯函数；删除的动作跳过，无法执行的后续动作标为失效，
 * 但不改变状态。图省事的地方宁可标失效，也不静默改结果。
 */

function cloneContents(contents: ContentPart[]): ContentPart[] {
  return contents.map((part) => ({ ...part }))
}

function addContents(target: ContentPart[], reagentId: string, volumeUl: number): ContentPart[] {
  const existing = target.find((part) => part.reagentId === reagentId)
  if (existing) {
    return target.map((part) => (part.reagentId === reagentId ? { ...part, volumeUl: part.volumeUl + volumeUl } : part))
  }
  return [...target, { reagentId, volumeUl }]
}

function takeContents(source: ContentPart[], volumeUl: number): { taken: ContentPart[]; rest: ContentPart[] } {
  const total = source.reduce((sum, part) => sum + part.volumeUl, 0)
  if (total <= 0 || volumeUl <= 0) return { taken: [], rest: cloneContents(source) }
  const ratio = Math.min(1, volumeUl / total)
  const taken: ContentPart[] = []
  const rest: ContentPart[] = []
  for (const part of source) {
    const moved = part.volumeUl * ratio
    const left = part.volumeUl - moved
    if (moved > 0) taken.push({ reagentId: part.reagentId, volumeUl: moved })
    if (left > 0) rest.push({ reagentId: part.reagentId, volumeUl: left })
  }
  return { taken, rest }
}

function invalid(state: DomainState, reason: string): ApplyResult {
  return { state, invalid: true, reason }
}

function isLocked(state: DomainState, instance: InstanceState): boolean {
  if (!instance.hostId) return false
  return Boolean(findInstance(state, instance.hostId)?.running)
}

function slotPosition(
  device: InstanceState,
  slotId: string,
  index: ContentPackIndex,
  containerDef: ReturnType<typeof containerDefOf>,
): { x: number; y: number } {
  const def = equipmentDefOf(index, device)
  if (!def) return { x: device.x + 40, y: device.y + 40 }
  const layout = slotLayouts(device, def).find(({ slot }) => slot.id === slotId)
  if (!layout) return { x: device.x + 40, y: device.y + 40 }
  return containerPositionInSlot(layout, containerDef)
}

export function applyAction(state: DomainState, action: Action, index: ContentPackIndex): ApplyResult {
  switch (action.type) {
    case 'PLACE': {
      const defId = action.payload.itemId
      const def = index.containers.get(defId) ?? index.equipment.get(defId)
      if (state.instances.some((item) => item.uid === action.targetUid)) return { state }
      // US-57 / BR-21：定义已删时仍建「未知」实例，保证动作序列可重放、实例可弃去。
      const params: Record<string, number> = {}
      if (def && 'params' in def) def.params.forEach((param) => { params[param.key] = param.default })
      const instance: InstanceState = {
        uid: action.targetUid,
        defId,
        x: action.payload.x,
        y: action.payload.y,
        volumeUl: 0,
        contents: [],
        sealState: action.payload.sealState,
        sealId: action.payload.sealId ?? null,
        label: '',
        params,
        hostId: null,
        slotId: null,
        everAdded: [],
        running: false,
      }
      return { state: { ...state, instances: [...state.instances, instance] } }
    }

    case 'MOVE': {
      const instance = findInstance(state, action.targetUid)
      if (!instance) return invalid(state, '对象不存在')
      if (isLocked(state, instance)) return invalid(state, '设备运行中')
      let next = replaceInstance(state, action.targetUid, { x: action.payload.x, y: action.payload.y })
      if (isEquipment(index, instance)) {
        const def = equipmentDefOf(index, instance)
        const moved = findInstance(next, action.targetUid)!
        if (def) {
          for (const container of next.instances.filter((item) => item.hostId === instance.uid)) {
            const layout = slotLayouts(moved, def).find(({ slot }) => slot.id === container.slotId)
            if (!layout) continue
            const position = containerPositionInSlot(layout, containerDefOf(index, container))
            next = replaceInstance(next, container.uid, { x: position.x, y: position.y })
          }
        }
      }
      return { state: next }
    }

    case 'OPEN': {
      const instance = findInstance(state, action.targetUid)
      if (!isContainer(index, instance)) return invalid(state, '对象不是容器')
      if (isLocked(state, instance!)) return invalid(state, '设备运行中')
      return { state: replaceInstance(state, action.targetUid, { sealState: 'open', sealId: action.payload.sealId ?? instance!.sealId }) }
    }

    case 'CLOSE': {
      const instance = findInstance(state, action.targetUid)
      if (!isContainer(index, instance)) return invalid(state, '对象不是容器')
      if (isLocked(state, instance!)) return invalid(state, '设备运行中')
      return { state: replaceInstance(state, action.targetUid, { sealState: 'closed', sealId: action.payload.sealId }) }
    }

    case 'LABEL': {
      const instance = findInstance(state, action.targetUid)
      if (!isContainer(index, instance)) return invalid(state, '只有容器可以贴标签')
      if (isLocked(state, instance!)) return invalid(state, '设备运行中')
      return {
        state: replaceInstance(state, action.targetUid, {
          label: action.payload.text ?? '',
          labelColor: action.payload.color,
        }),
      }
    }

    case 'ADD_LIQUID': {
      const { payload } = action
      if (!(payload.volumeUl > 0)) return invalid(state, '体积必须大于 0')

      if (payload.toWaste) {
        if (payload.sourceKind !== 'container' || !payload.sourceUid) {
          return { state }
        }
        const source = findInstance(state, payload.sourceUid)
        if (!isContainer(index, source)) return invalid(state, '来源不是容器')
        const actual = Math.min(payload.volumeUl, source!.volumeUl)
        if (actual <= 0) return invalid(state, '来源没有液体')
        const { rest } = takeContents(source!.contents, actual)
        return {
          state: replaceInstance(state, payload.sourceUid, {
            volumeUl: Math.max(0, source!.volumeUl - actual),
            contents: rest,
          }),
        }
      }

      const target = findInstance(state, action.targetUid)
      if (!isContainer(index, target)) return invalid(state, '目标不是容器')
      if (target!.sealState === 'closed') return invalid(state, '目标已封口')
      if (isLocked(state, target!)) return invalid(state, '设备运行中')

      const targetDef = containerDefOf(index, target)!
      const flaskTarget = targetDef.visual === 'flask'
      const remaining = Math.max(0, fillLimitUl(targetDef) - target!.volumeUl)
      if (remaining <= 1e-9) {
        return invalid(state, flaskTarget ? fillLimitMessage(targetDef) : '目标容量不足')
      }

      const requested = payload.volumeUl
      let actual = requested
      if (actual > remaining + 1e-9) {
        // 摇瓶 40% 硬上限优先于超容量策略（BR-24）；其他容器按配置处理。
        if (flaskTarget || state.config.overflowPolicy === 'overflow') actual = remaining
        else return invalid(state, '目标容量不足')
      }

      let taken: ContentPart[] = []

      if (payload.sourceKind === 'container') {
        const source = findInstance(state, payload.sourceUid)
        if (!isContainer(index, source)) return invalid(state, '来源不是容器')
        if (source!.sealState === 'closed') return invalid(state, '来源已封口')
        if (isLocked(state, source!)) return invalid(state, '设备运行中')
        // 允许溢出时，源按请求量减量，超出容量的部分落在台面上（纯动画，不生成对象）；
        // 摇瓶钳制时只取实际可加入的量，余量留在源里（守恒）。
        const sourceTake = flaskTarget ? actual : requested
        if (source!.volumeUl + 1e-9 < sourceTake) return invalid(state, '来源液体不足')
        const result = takeContents(source!.contents, sourceTake)
        const ratio = sourceTake > 0 ? actual / sourceTake : 0
        taken = result.taken
          .map((part) => ({ reagentId: part.reagentId, volumeUl: part.volumeUl * ratio }))
          .filter((part) => part.volumeUl > 0)
        state = replaceInstance(state, payload.sourceUid!, {
          volumeUl: Math.max(0, source!.volumeUl - sourceTake),
          contents: result.rest,
        })
      } else {
        if (!payload.reagentId) return invalid(state, '缺少试剂')
        taken = [{ reagentId: payload.reagentId, volumeUl: actual }]
      }

      let contents = target!.contents
      for (const part of taken) {
        if (part.volumeUl > 0) contents = addContents(contents, part.reagentId, part.volumeUl)
      }
      const everAdded = [...target!.everAdded]
      for (const part of taken) {
        if (!everAdded.includes(part.reagentId)) everAdded.push(part.reagentId)
      }
      return {
        state: replaceInstance(state, target!.uid, {
          volumeUl: Math.min(fillLimitUl(targetDef), target!.volumeUl + actual),
          contents,
          everAdded,
        }),
      }
    }

    case 'POUR': {
      const source = findInstance(state, action.payload.sourceUid)
      const target = findInstance(state, action.targetUid)
      if (!isContainer(index, source) || !isContainer(index, target)) return invalid(state, '倾倒只能在容器之间')
      if (source!.sealState === 'closed' || target!.sealState === 'closed') return invalid(state, '容器已封口')
      if (isLocked(state, source!) || isLocked(state, target!)) return invalid(state, '设备运行中')
      const sourceDef = containerDefOf(index, source)
      const targetDef = containerDefOf(index, target)!
      if (targetDef.stock) return invalid(state, '不能倒入库存瓶')
      const isStockSource = Boolean(sourceDef?.stock)
      const requested = isStockSource
        ? action.payload.volumeUl
        : Math.min(action.payload.volumeUl, source!.volumeUl)
      if (requested <= 0) return invalid(state, '来源没有液体')
      const flaskTarget = targetDef.visual === 'flask'
      const remaining = Math.max(0, fillLimitUl(targetDef) - target!.volumeUl)
      if (remaining <= 1e-9) {
        return invalid(state, flaskTarget ? fillLimitMessage(targetDef) : '目标容量不足')
      }

      let gain = requested
      if (gain > remaining + 1e-9) {
        // 摇瓶 40% 硬上限优先于超容量策略（BR-24）；其他容器按配置处理。
        if (flaskTarget || state.config.overflowPolicy === 'overflow') gain = remaining
        else return invalid(state, '目标容量不足')
      }

      // 库存瓶不减量：成分直接来自试剂定义（BR-01/BR-14）
      let taken: ContentPart[]
      let rest: ContentPart[]
      // 摇瓶钳制时源只减实际倒出的量，余量留在源里（守恒）；其他情况保持原有语义。
      const sourceTake = flaskTarget ? gain : requested
      if (isStockSource) {
        if (!sourceDef?.reagentId) return invalid(state, '库存瓶缺少试剂')
        taken = [{ reagentId: sourceDef.reagentId, volumeUl: gain }]
        rest = source!.contents
      } else {
        const split = takeContents(source!.contents, sourceTake)
        taken = split.taken
        rest = split.rest
      }
      const ratio = sourceTake > 0 ? gain / sourceTake : 0
      let contents = target!.contents
      const everAdded = [...target!.everAdded]
      for (const part of taken) {
        const added = part.volumeUl * ratio
        if (added > 0) {
          contents = addContents(contents, part.reagentId, added)
          if (!everAdded.includes(part.reagentId)) everAdded.push(part.reagentId)
        }
      }
      let next = state
      if (!isStockSource) {
        next = replaceInstance(state, source!.uid, {
          volumeUl: Math.max(0, source!.volumeUl - sourceTake),
          contents: rest,
        })
      }
      next = replaceInstance(next, target!.uid, {
        volumeUl: Math.min(fillLimitUl(targetDef), target!.volumeUl + gain),
        contents,
        everAdded,
      })
      return { state: next }
    }

    case 'LOAD_DEVICE': {
      const device = findInstance(state, action.targetUid)
      const container = findInstance(state, action.payload.containerUid)
      if (!isEquipment(index, device) || !isContainer(index, container)) return invalid(state, '装入目标不合法')
      if (device!.running) return invalid(state, '设备运行中')
      // 旧存档迁移会对同一容器重复生成 LOAD_DEVICE；同一槽位重复装入按幂等处理。
      if (container!.hostId === device!.uid && container!.slotId === action.payload.slotId) {
        return { state }
      }
      if (container!.hostId) return invalid(state, '容器已在设备中')
      const def = equipmentDefOf(index, device)!
      const slot = def.slots.find((item) => item.id === action.payload.slotId)
      if (!slot) return invalid(state, '槽位不存在')
      if (!slot.accepts.includes(containerDefOf(index, container)!.kind)) return invalid(state, '槽位类型不匹配')
      if (state.instances.some((item) => item.hostId === device!.uid && item.slotId === slot.id)) {
        return invalid(state, '槽位已被占用')
      }
      const position = slotPosition(device!, slot.id, index, containerDefOf(index, container))
      return {
        state: replaceInstance(state, container!.uid, {
          hostId: device!.uid,
          slotId: slot.id,
          x: position.x,
          y: position.y,
        }),
      }
    }

    case 'UNLOAD_DEVICE': {
      const device = findInstance(state, action.targetUid)
      const container = findInstance(state, action.payload.containerUid)
      if (!isEquipment(index, device) || !isContainer(index, container)) return invalid(state, '取出目标不合法')
      if (device!.running) return invalid(state, '设备运行中')
      if (container!.hostId !== device!.uid || container!.slotId !== action.payload.slotId) {
        return invalid(state, '容器不在这个槽位')
      }
      const spot = findFreeSpot(state, index, containerDefOf(index, container)!)
      return {
        state: replaceInstance(state, container!.uid, {
          hostId: null,
          slotId: null,
          x: spot.x,
          y: spot.y,
        }),
      }
    }

    case 'SET_PARAM': {
      const device = findInstance(state, action.targetUid)
      if (!isEquipment(index, device)) return invalid(state, '对象不是设备')
      const def = equipmentDefOf(index, device)!
      const param = def.params.find((item) => item.key === action.payload.key)
      if (!param) return invalid(state, '未知参数')
      if (!Number.isFinite(action.payload.value) || action.payload.value < param.min || action.payload.value > param.max) {
        return invalid(state, '参数超出范围')
      }
      return {
        state: replaceInstance(state, action.targetUid, {
          params: { ...device!.params, [action.payload.key]: action.payload.value },
        }),
      }
    }

    case 'SET_DISPLAY_SCALE': {
      const instance = findInstance(state, action.targetUid)
      if (!instance) return invalid(state, '对象不存在')
      if (!Number.isFinite(action.payload.scale)) return invalid(state, '显示缩放不合法')
      // 重放即真相源：再钳一次，保证旧档/手改动作也不会写出区间外值（D-84）
      return {
        state: replaceInstance(state, action.targetUid, {
          displayScale: clampDisplayScale(action.payload.scale),
        }),
      }
    }

    case 'START_DEVICE': {
      const device = findInstance(state, action.targetUid)
      if (!isEquipment(index, device)) return invalid(state, '对象不是设备')
      if (device!.running) return invalid(state, '设备已经在运行')
      if (!state.instances.some((item) => item.hostId === device!.uid)) return invalid(state, '没有装入容器')
      return { state: replaceInstance(state, action.targetUid, { running: true }) }
    }

    case 'STOP_DEVICE': {
      const device = findInstance(state, action.targetUid)
      if (!isEquipment(index, device)) return invalid(state, '对象不是设备')
      if (!device!.running) return invalid(state, '设备没有运行')
      return { state: replaceInstance(state, action.targetUid, { running: false }) }
    }

    case 'WAIT_NOTE': {
      if (!(action.payload.durationSec > 0)) return invalid(state, '时长必须大于 0')
      return { state }
    }

    case 'OBSERVE':
      return { state }

    case 'DISCARD': {
      const instance = findInstance(state, action.targetUid)
      if (!instance) return invalid(state, '对象不存在')
      if (isLocked(state, instance)) return invalid(state, '设备运行中')
      // 含「未知设备」（定义已删）：有宿主容器则先回台面（BR-07 / US-57）
      let next = state
      const hosted = state.instances.filter((item) => item.hostId === instance.uid)
      if (hosted.length > 0 || isEquipment(index, instance)) {
        for (const container of hosted) {
          const def = containerDefOf(index, container)
          const spot = def ? findFreeSpot(next, index, def) : { x: 40, y: 40 }
          next = replaceInstance(next, container.uid, { hostId: null, slotId: null, x: spot.x, y: spot.y })
        }
      }
      return { state: { ...next, instances: next.instances.filter((item) => item.uid !== instance.uid) } }
    }

    case 'UNSUPPORTED':
      return invalid(state, '无法转换的步骤')

    case 'SHAKE':
    case 'CENTRIFUGE':
    case 'INCUBATE': {
      const device = findInstance(state, action.targetUid)
      const container = findInstance(state, action.payload.containerUid)
      if (!isEquipment(index, device) || !container) return invalid(state, '设备操作目标不合法')
      return {
        state: replaceInstance(state, container.uid, {
          hostId: device!.uid,
          slotId: null,
          x: device!.x + action.payload.dx,
          y: device!.y + action.payload.dy,
        }),
      }
    }

    default:
      return invalid(state, '未知动作')
  }
}

/** 视觉表现 + 所属步骤下标（0-based），供 store 按「当前步」决定播放起点。 */
export interface VisualEffectWithStep extends VisualEffectRequest {
  step: number
}

export interface ReplayResult {
  state: DomainState
  invalidActionIds: string[]
  visualEffects: VisualEffectWithStep[]
}

/**
 * 重放到第 upto 步（含规则，spec 7.2：回放时按当前规则文件重算）。
 * - 匹配用动作执行前状态；状态类表现写入重放状态。
 * - matchedRuleIds 随重放写回动作（删中间步后时间线标注同步更新）。
 * - 纯视觉表现收集返回，不进存档（BR-19）。
 */
export function replay(
  actions: Action[],
  upto: number,
  index: ContentPackIndex,
  config: RuntimeConfig,
  ruleSet: RuleSet = EMPTY_RULE_SET,
): ReplayResult {
  const limit = Math.max(0, Math.min(upto, actions.length))
  let state: DomainState = {
    instances: [],
    actions,
    cursor: limit,
    config,
    invalidActionIds: [],
  }
  const invalidActionIds: string[] = []
  const visualEffects: VisualEffectWithStep[] = []
  const nextActions = [...actions]

  for (let step = 0; step < limit; step += 1) {
    const action = nextActions[step]
    if (action.deleted) continue
    const preState = state
    const result = applyAction(state, action, index)
    state = result.state
    if (result.invalid) {
      invalidActionIds.push(action.id)
      continue
    }
    const ruled = applyRuleSet(action, result.state, index, ruleSet, preState)
    state = ruled.state
    if (ruled.matchedRuleIds.join('\u0000') !== action.matchedRuleIds.join('\u0000')) {
      nextActions[step] = { ...action, matchedRuleIds: ruled.matchedRuleIds }
    }
    for (const effect of ruled.visualEffects) {
      visualEffects.push({ ...effect, step })
    }
  }

  state = { ...state, actions: nextActions, cursor: limit, invalidActionIds }
  return { state, invalidActionIds, visualEffects }
}

/** 把一条新动作追加到状态上（不负责截断未来动作，由 store 负责）。 */
export function appendAction(
  state: DomainState,
  action: Action,
  index: ContentPackIndex,
): ApplyResult {
  const result = applyAction(state, action, index)
  return {
    ...result,
    state: { ...result.state, actions: [...state.actions, action], cursor: state.actions.length + 1 },
  }
}

export function isApprox(a: number, b: number): boolean {
  return approxEqual(a, b)
}
