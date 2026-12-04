import type {
  Command,
  ContentPackIndex,
  ContainerDef,
  DomainState,
  InstanceState,
  Rejection,
} from './types'
import {
  containerDefOf,
  equipmentDefOf,
  findInstance,
  isContainer,
  isEquipment,
} from './state'
import { deriveOneTimeUsage, isFilterUsed, isToolUsed } from './oneTime'
import { approxEqual, formatVolume, isValidVolume } from './units'

/**
 * 命令层唯一校验入口（BR-11）。
 *
 * 场景手势和面板输入都走同一个函数；返回 null 表示通过，否则返回拒绝原因。
 */

export interface ValidationResult {
  rejection: Rejection | null
  warnings: string[]
  /** 实际可转移体积；ADD_LIQUID / POUR 使用。 */
  transferredUl?: number
  /** 因容量不足没有进入目标的体积。 */
  remainingUl?: number
  /** 溢出体积（允许溢出策略）。 */
  overflowUl?: number
}

function reject(code: string, message: string, warnings: string[] = []): ValidationResult {
  return { rejection: { code, message }, warnings }
}

function lockedByRunningDevice(state: DomainState, instance: InstanceState): boolean {
  if (!instance.hostId) return false
  const host = findInstance(state, instance.hostId)
  return Boolean(host?.running)
}

function sealed(instance: InstanceState): boolean {
  return instance.sealState === 'closed'
}

/**
 * 摇瓶（visual=flask）硬装液上限 = 标称容量 × 25%（BR-24、D-85）。
 * 取整方向：向下取整到 1 μL，保证任何情况下都不超过精确的 25%。
 */
export const FLASK_MAX_FILL_RATIO = 0.25

export function fillLimitUl(def: ContainerDef): number {
  if (def.visual !== 'flask') return def.capacityUl
  return Math.floor(def.capacityUl * FLASK_MAX_FILL_RATIO)
}

/** 目标到达装载上限时的统一提示（摇瓶说明 25% 规则，其他容器仍说已满）。 */
export function fillLimitMessage(def: ContainerDef): string {
  if (def.visual !== 'flask') return '目标容器已满'
  return `摇瓶最多装 25%（${formatVolume(fillLimitUl(def))}）`
}

function availableCapacity(def: ContainerDef, instance: InstanceState): number {
  return Math.max(0, fillLimitUl(def) - instance.volumeUl)
}

function checkToolAndFilter(
  state: DomainState,
  index: ContentPackIndex,
  command: Extract<Command, { type: 'ADD_LIQUID' }>,
  warnings: string[],
): ValidationResult | null {
  const usage = deriveOneTimeUsage(state.actions, state.cursor)
  const { toolId, freshTool, filterId, freshFilter } = command

  if (toolId !== 'legacy-panel') {
    const tool = index.tools.get(toolId)
    if (!tool) return reject('BR-19', '未知的取液工具', warnings)
    // 枪头和一次性移液管可以在同一种溶液内复用（D-73）；
    // 注射器仍用一次即弃，复用被拒绝。
    if (!freshTool && tool.bodySingleUse && tool.kind === 'syringe' && isToolUsed(usage, toolId)) {
      return reject('BR-13', '工具已使用，请更换', warnings)
    }
  }

  if (filterId) {
    const filter = index.consumables.get(filterId)
    if (!filter) return reject('BR-19', '未知的滤器', warnings)
    if (!freshFilter && isFilterUsed(usage, filterId)) {
      return reject('BR-13', '滤器已使用，请更换', warnings)
    }
  }

  return null
}

export function validateCommand(
  state: DomainState,
  command: Command,
  index: ContentPackIndex,
): ValidationResult {
  const warnings: string[] = []

  switch (command.type) {
    case 'PLACE': {
      const def = index.containers.get(command.itemId) ?? index.equipment.get(command.itemId)
      if (!def) return reject('BR-20', `未知器材：${command.itemId}`)
      return { rejection: null, warnings }
    }

    case 'MOVE': {
      const instance = findInstance(state, command.uid)
      if (!instance) return reject('BR-01', '对象不存在')
      if (lockedByRunningDevice(state, instance)) return reject('BR-05', '设备运行中，请先停止')
      return { rejection: null, warnings }
    }

    case 'TOGGLE_SEAL': {
      const instance = findInstance(state, command.uid)
      if (!isContainer(index, instance)) return reject('BR-04', '该对象不是容器')
      if (lockedByRunningDevice(state, instance!)) return reject('BR-05', '设备运行中，请先停止')
      return { rejection: null, warnings }
    }

    case 'LABEL': {
      const instance = findInstance(state, command.uid)
      if (!isContainer(index, instance)) return reject('BR-04', '只有容器可以贴标签')
      if (lockedByRunningDevice(state, instance!)) return reject('BR-05', '设备运行中，请先停止')
      if (typeof command.text !== 'string') return reject('BR-01', '标签文字不合法')
      if (command.color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(command.color)) {
        return reject('BR-01', '标签颜色不合法')
      }
      return { rejection: null, warnings }
    }

    case 'ADD_LIQUID': {
      if (!isValidVolume(command.volumeUl)) return reject('BR-01', '体积必须大于 0')

      const toolResult = checkToolAndFilter(state, index, command, warnings)
      if (toolResult) return toolResult

      if (command.sourceKind === 'container') {
        const source = findInstance(state, command.sourceUid)
        if (!isContainer(index, source)) return reject('BR-01', '来源不是容器')
        if (sealed(source!)) return reject('BR-04', '来源已封口，请先开盖')
        if (lockedByRunningDevice(state, source!)) return reject('BR-05', '设备运行中，请先停止')
        if (source!.volumeUl <= 0) return reject('BR-01', '来源没有液体')
      } else {
        if (!command.reagentId || !index.reagents.has(command.reagentId)) {
          return reject('BR-01', '未知试剂')
        }
        if (command.sourceUid) {
          const source = findInstance(state, command.sourceUid)
          const sourceDef = containerDefOf(index, source)
          if (!sourceDef?.stock || sourceDef.reagentId !== command.reagentId) {
            return reject('BR-01', '库存来源与试剂不匹配')
          }
        }
      }

      if (command.toWaste) {
        let transferredUl = command.volumeUl
        if (command.sourceKind === 'container') {
          const source = findInstance(state, command.sourceUid)!
          if (transferredUl > source.volumeUl + 1e-9) {
            warnings.push('源液不足，按实际剩余量排液')
            transferredUl = source.volumeUl
          }
        }
        return { rejection: null, warnings, transferredUl, remainingUl: 0 }
      }

      const target = findInstance(state, command.targetUid)
      if (!isContainer(index, target)) return reject('BR-04', '目标不是容器')
      if (sealed(target!)) return reject('BR-04', '请先开盖')
      if (lockedByRunningDevice(state, target!)) return reject('BR-05', '设备运行中，请先停止')
      if (command.sourceUid && command.sourceUid === command.targetUid) {
        return reject('BR-01', '来源和目标不能是同一个容器')
      }

      let requested = command.volumeUl
      if (command.sourceKind === 'container') {
        const source = findInstance(state, command.sourceUid)!
        if (requested > source.volumeUl + 1e-9) {
          warnings.push('源液不足，已取剩余量')
          requested = source.volumeUl
        }
      }

      const targetDef = containerDefOf(index, target)!
      const remainingCapacity = availableCapacity(targetDef, target!)
      if (remainingCapacity <= 1e-9) {
        return targetDef.visual === 'flask'
          ? reject('BR-24', fillLimitMessage(targetDef))
          : reject('BR-02', '目标容器已满')
      }

      if (requested <= remainingCapacity + 1e-9) {
        return { rejection: null, warnings, transferredUl: requested, remainingUl: 0, overflowUl: 0 }
      }

      // 摇瓶 25% 是硬上限，优先于「超容量策略」：只加入可容纳部分并提示（BR-24、D-85）。
      if (targetDef.visual === 'flask') {
        return {
          rejection: null,
          warnings: [...warnings, `${fillLimitMessage(targetDef)}，只加入可容纳的部分`],
          transferredUl: remainingCapacity,
          remainingUl: requested - remainingCapacity,
          overflowUl: 0,
        }
      }

      if (state.config.overflowPolicy === 'block') {
        return reject('BR-02', '目标容量不足')
      }
      if (state.config.overflowPolicy === 'partial') {
        return {
          rejection: null,
          warnings: [...warnings, '目标容量不足，只加入可容纳的部分'],
          transferredUl: remainingCapacity,
          remainingUl: requested - remainingCapacity,
          overflowUl: 0,
        }
      }
      return {
        rejection: null,
        warnings: [...warnings, '目标容量不足，允许溢出'],
        transferredUl: requested,
        remainingUl: 0,
        overflowUl: requested - remainingCapacity,
      }
    }

    case 'POUR': {
      if (!isValidVolume(command.volumeUl)) return reject('BR-01', '体积必须大于 0')
      const source = findInstance(state, command.sourceUid)
      const target = findInstance(state, command.targetUid)
      if (!isContainer(index, source) || !isContainer(index, target)) return reject('BR-01', '倾倒只能在容器之间进行')
      if (command.sourceUid === command.targetUid) return reject('BR-01', '来源和目标不能是同一个容器')
      if (sealed(source!)) return reject('BR-04', '来源已封口，请先开盖')
      if (sealed(target!)) return reject('BR-04', '请先开盖')
      if (lockedByRunningDevice(state, source!) || lockedByRunningDevice(state, target!)) {
        return reject('BR-05', '设备运行中，请先停止')
      }
      const sourceDef = containerDefOf(index, source)
      const targetDef0 = containerDefOf(index, target)
      // 库存瓶（试剂瓶）是无限源：不看 volumeUl、不减量（BR-01/BR-14）
      const isStockSource = Boolean(sourceDef?.stock)
      if (targetDef0?.stock) return reject('BR-01', '不能倒入库存瓶')
      if (!isStockSource && source!.volumeUl <= 0) return reject('BR-01', '来源没有液体')

      const sourceAvailable = isStockSource ? Number.POSITIVE_INFINITY : source!.volumeUl
      const requested = Math.min(command.volumeUl, sourceAvailable)
      if (!isStockSource && requested < command.volumeUl - 1e-9) warnings.push('源液不足，按实际剩余量倾倒')
      const targetDef = targetDef0!
      const remainingCapacity = availableCapacity(targetDef, target!)
      if (remainingCapacity <= 1e-9) {
        return targetDef.visual === 'flask'
          ? reject('BR-24', fillLimitMessage(targetDef))
          : reject('BR-02', '目标容器已满')
      }
      if (requested <= remainingCapacity + 1e-9) {
        return { rejection: null, warnings, transferredUl: requested, remainingUl: 0, overflowUl: 0 }
      }
      // 摇瓶 25% 是硬上限，优先于「超容量策略」：只倒入可容纳部分并提示（BR-24、D-85）。
      if (targetDef.visual === 'flask') {
        return {
          rejection: null,
          warnings: [...warnings, `${fillLimitMessage(targetDef)}，只倒入可容纳的部分`],
          transferredUl: remainingCapacity,
          remainingUl: requested - remainingCapacity,
          overflowUl: 0,
        }
      }
      if (state.config.overflowPolicy === 'block') return reject('BR-02', '目标容量不足')
      if (state.config.overflowPolicy === 'partial') {
        return {
          rejection: null,
          warnings: [...warnings, '目标容量不足，只倒入可容纳的部分'],
          transferredUl: remainingCapacity,
          remainingUl: requested - remainingCapacity,
          overflowUl: 0,
        }
      }
      return {
        rejection: null,
        warnings: [...warnings, '目标容量不足，允许溢出'],
        transferredUl: requested,
        remainingUl: 0,
        overflowUl: requested - remainingCapacity,
      }
    }

    case 'LOAD_DEVICE': {
      const device = findInstance(state, command.deviceUid)
      const container = findInstance(state, command.containerUid)
      if (!isEquipment(index, device)) return reject('BR-01', '目标不是设备')
      if (!isContainer(index, container)) return reject('BR-01', '只能装入容器')
      if (device!.running) return reject('BR-05', '设备运行中，请先停止')
      if (container!.hostId) return reject('BR-01', '容器已在设备中')
      const def = equipmentDefOf(index, device)!
      const slot = def.slots.find((item) => item.id === command.slotId)
      if (!slot) return reject('BR-01', '槽位不存在')
      const containerKind = containerDefOf(index, container)!.kind
      if (!slot.accepts.includes(containerKind)) return reject('BR-01', '该槽位不能放这种容器')
      const occupied = state.instances.some(
        (item) => item.hostId === command.deviceUid && item.slotId === command.slotId,
      )
      if (occupied) return reject('BR-01', '槽位已被占用')
      return { rejection: null, warnings }
    }

    case 'UNLOAD_DEVICE': {
      const device = findInstance(state, command.deviceUid)
      const container = findInstance(state, command.containerUid)
      if (!isEquipment(index, device)) return reject('BR-01', '目标不是设备')
      if (!isContainer(index, container)) return reject('BR-01', '该对象不是容器')
      if (device!.running) return reject('BR-05', '设备运行中，请先停止')
      if (container!.hostId !== command.deviceUid || container!.slotId !== command.slotId) {
        return reject('BR-01', '容器不在这个槽位')
      }
      return { rejection: null, warnings }
    }

    case 'SET_PARAM': {
      const device = findInstance(state, command.uid)
      if (!isEquipment(index, device)) return reject('BR-01', '该对象不是设备')
      const def = equipmentDefOf(index, device)!
      const param = def.params.find((item) => item.key === command.key)
      if (!param) return reject('BR-01', `未知参数：${command.key}`)
      if (!Number.isFinite(command.value) || command.value < param.min || command.value > param.max) {
        return reject('BR-01', `参数 ${param.label} 超出范围`)
      }
      return { rejection: null, warnings }
    }

    case 'SET_DISPLAY_SCALE': {
      const instance = findInstance(state, command.uid)
      if (!instance) return reject('BR-01', '对象不存在')
      if (!Number.isFinite(command.scale)) return reject('BR-01', '显示缩放必须是数值')
      // 越界由命令层硬钳 0.4～2.5（D-84）；此处只挡非法值，不写状态
      return { rejection: null, warnings }
    }

    case 'START_DEVICE': {
      const device = findInstance(state, command.deviceUid)
      if (!isEquipment(index, device)) return reject('BR-01', '该对象不是设备')
      if (device!.running) return reject('BR-05', '设备已经在运行')
      const loaded = state.instances.some((item) => item.hostId === command.deviceUid)
      if (!loaded) return reject('BR-01', '至少装入一个容器')
      return { rejection: null, warnings }
    }

    case 'STOP_DEVICE': {
      const device = findInstance(state, command.deviceUid)
      if (!isEquipment(index, device)) return reject('BR-01', '该对象不是设备')
      if (!device!.running) return reject('BR-05', '设备没有运行')
      return { rejection: null, warnings }
    }

    case 'WAIT_NOTE': {
      if (!Number.isFinite(command.durationSec) || command.durationSec <= 0) {
        return reject('BR-16', '时长必须大于 0')
      }
      return { rejection: null, warnings }
    }

    case 'OBSERVE':
      return { rejection: null, warnings }

    case 'DISCARD': {
      const instance = findInstance(state, command.uid)
      if (!instance) return reject('BR-01', '对象不存在')
      if (lockedByRunningDevice(state, instance)) return reject('BR-05', '设备运行中，请先停止')
      return { rejection: null, warnings }
    }

    case 'LEGACY_DEVICE': {
      const device = findInstance(state, command.deviceUid)
      const container = findInstance(state, command.containerUid)
      if (!isEquipment(index, device)) return reject('BR-01', '目标不是设备')
      // 旧 v0.1 的「震荡/离心/孵育」只检查台上有没有另一个对象；
      // 第 2 步按原样保留，第 3 步换成真实槽位校验。
      if (!container) return reject('BR-01', '请选择可放入设备的对象')
      return { rejection: null, warnings }
    }

    default:
      return reject('BR-01', '未知命令')
  }
}

/** 推荐装液量提示（BR-09）：只提示，不阻止。 */
export function recommendedFillWarning(index: ContentPackIndex, instance: InstanceState): string | null {
  const def = containerDefOf(index, instance)
  if (!def) return null
  const ratio = def.recommendedFillRatio
  const current = instance.volumeUl / def.capacityUl
  if (current > ratio[1] && !approxEqual(current, ratio[1])) {
    return `超过推荐装液量 ${(ratio[1] * 100).toFixed(0)}%`
  }
  return null
}
