import type {
  Action,
  Command,
  CommandResult,
  ContentPackIndex,
  DomainState,
  RuntimeConfig,
} from './types'
import { clampDisplayScale } from './types'
import { newUid } from './state'
import { validateCommand, recommendedFillWarning } from './validation'
import { appendAction } from './replay'
import { eventsForAction } from './events'
import { applyRuleSet, EMPTY_RULE_SET, type RuleSet } from './rules'
import { containerDefOf, equipmentDefOf, findInstance } from './state'

/**
 * 命令层：接收用户意图、校验、产出动作、新状态与事件（spec 7.2）。
 *
 * 场景和面板都调用这里，保证同一操作只有一套结果。
 */

function baseAction(): Pick<Action, 'id' | 'note' | 'deleted' | 'matchedRuleIds'> {
  return { id: newUid('act'), note: '', deleted: false, matchedRuleIds: [] }
}

function rejected(state: DomainState, code: string, message: string, warnings: string[] = []): CommandResult {
  return { ok: false, state, events: [], rejection: { code, message }, warnings }
}

function finish(
  state: DomainState,
  action: Action,
  index: ContentPackIndex,
  ruleSet: RuleSet,
  warnings: string[],
  transferredUl?: number,
  remainingUl?: number,
): CommandResult {
  const appended = appendAction(state, action, index)
  if (appended.invalid) {
    return rejected(state, 'BR-15', appended.reason ?? '步骤无法执行', warnings)
  }
  // 匹配用执行前状态（state）；状态类表现写回执行后状态（appended.state）。
  const ruled = applyRuleSet(action, appended.state, index, ruleSet, state)
  const finalAction: Action = { ...action, matchedRuleIds: ruled.matchedRuleIds }
  const finalActions = ruled.state.actions.map((item, position) => (
    position === ruled.state.actions.length - 1 ? finalAction : item
  ))
  return {
    ok: true,
    state: { ...ruled.state, actions: finalActions },
    action: finalAction,
    events: eventsForAction(finalAction),
    warnings,
    transferredUl,
    remainingUl,
    visualEffects: ruled.visualEffects,
  }
}

export function executeCommand(
  state: DomainState,
  command: Command,
  index: ContentPackIndex,
  ruleSet: RuleSet = EMPTY_RULE_SET,
): CommandResult {
  const validation = validateCommand(state, command, index)
  if (validation.rejection) {
    return rejected(state, validation.rejection.code, validation.rejection.message, validation.warnings)
  }

  switch (command.type) {
    case 'PLACE': {
      const def = index.containers.get(command.itemId) ?? index.equipment.get(command.itemId)
      if (!def) return rejected(state, 'BR-20', `未知器材：${command.itemId}`)
      const uid = command.uid ?? newUid('obj')
      const isContainerDef = 'initialSealState' in def
      const sealState = isContainerDef ? def.initialSealState : 'open'
      const action: Action = {
        ...baseAction(),
        type: 'PLACE',
        targetUid: uid,
        payload: {
          itemId: def.id,
          x: command.x,
          y: command.y,
          sealState,
          sealId: isContainerDef && sealState === 'closed' ? def.defaultSealId : undefined,
        },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'MOVE': {
      const action: Action = {
        ...baseAction(),
        type: 'MOVE',
        targetUid: command.uid,
        payload: { x: command.x, y: command.y },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'TOGGLE_SEAL': {
      const instance = findInstance(state, command.uid)!
      const def = containerDefOf(index, instance)!
      const sealId = command.sealId ?? instance.sealId ?? def.defaultSealId
      const action: Action = instance.sealState === 'open'
        ? { ...baseAction(), type: 'CLOSE', targetUid: command.uid, payload: { sealId } }
        : { ...baseAction(), type: 'OPEN', targetUid: command.uid, payload: { sealId } }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'LABEL': {
      const action: Action = {
        ...baseAction(),
        type: 'LABEL',
        targetUid: command.uid,
        payload: { text: command.text.trim(), color: command.color },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'ADD_LIQUID': {
      const transferredUl = validation.transferredUl ?? command.volumeUl
      const remainingUl = validation.remainingUl ?? 0
      const noteParts: string[] = []
      if (remainingUl > 0) noteParts.push(`请求 ${command.volumeUl} μL，实际转移 ${transferredUl} μL`)
      if ((validation.overflowUl ?? 0) > 0) noteParts.push(`溢出 ${validation.overflowUl} μL`)
      const action: Action = {
        ...baseAction(),
        type: 'ADD_LIQUID',
        targetUid: command.toWaste ? undefined : command.targetUid,
        note: noteParts.join('；'),
        payload: {
          sourceKind: command.sourceKind,
          sourceUid: command.sourceUid,
          reagentId: command.reagentId,
          volumeUl: transferredUl,
          toolId: command.toolId,
          freshTool: command.freshTool,
          filterId: command.filterId,
          freshFilter: command.freshFilter,
          toWaste: command.toWaste,
        },
      }
      const result = finish(state, action, index, ruleSet, [...validation.warnings], transferredUl, remainingUl)
      if (result.ok && !command.toWaste) {
        const target = findInstance(result.state, command.targetUid)
        const warning = target ? recommendedFillWarning(index, target) : null
        if (warning && !result.warnings.includes(warning)) result.warnings.push(warning)
      }
      return result
    }

    case 'POUR': {
      const transferredUl = validation.transferredUl ?? command.volumeUl
      const remainingUl = validation.remainingUl ?? 0
      const noteParts: string[] = []
      if (remainingUl > 0) noteParts.push(`请求 ${command.volumeUl} μL，实际倾倒 ${transferredUl} μL`)
      if ((validation.overflowUl ?? 0) > 0) noteParts.push(`溢出 ${validation.overflowUl} μL`)
      const action: Action = {
        ...baseAction(),
        note: noteParts.join('；'),
        type: 'POUR',
        targetUid: command.targetUid,
        payload: { sourceUid: command.sourceUid, volumeUl: transferredUl },
      }
      return finish(state, action, index, ruleSet, validation.warnings, transferredUl, remainingUl)
    }

    case 'LOAD_DEVICE': {
      const action: Action = {
        ...baseAction(),
        type: 'LOAD_DEVICE',
        targetUid: command.deviceUid,
        payload: { containerUid: command.containerUid, slotId: command.slotId },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'UNLOAD_DEVICE': {
      const action: Action = {
        ...baseAction(),
        type: 'UNLOAD_DEVICE',
        targetUid: command.deviceUid,
        payload: { containerUid: command.containerUid, slotId: command.slotId },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'SET_PARAM': {
      const action: Action = {
        ...baseAction(),
        type: 'SET_PARAM',
        targetUid: command.uid,
        payload: { key: command.key, value: command.value },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'SET_DISPLAY_SCALE': {
      const action: Action = {
        ...baseAction(),
        type: 'SET_DISPLAY_SCALE',
        targetUid: command.uid,
        payload: { scale: clampDisplayScale(command.scale) },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'START_DEVICE': {
      const action: Action = {
        ...baseAction(),
        type: 'START_DEVICE',
        targetUid: command.deviceUid,
        payload: {},
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'STOP_DEVICE': {
      const action: Action = {
        ...baseAction(),
        type: 'STOP_DEVICE',
        targetUid: command.deviceUid,
        payload: {},
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'WAIT_NOTE': {
      const action: Action = {
        ...baseAction(),
        type: 'WAIT_NOTE',
        payload: { durationSec: command.durationSec, text: command.text },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'OBSERVE': {
      const action: Action = {
        ...baseAction(),
        type: 'OBSERVE',
        targetUid: command.uid,
        payload: { text: command.text },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'DISCARD': {
      const action: Action = {
        ...baseAction(),
        type: 'DISCARD',
        targetUid: command.uid,
        payload: {},
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    case 'LEGACY_DEVICE': {
      const action: Action = {
        ...baseAction(),
        type: command.kind,
        targetUid: command.deviceUid,
        payload: {
          containerUid: command.containerUid,
          dx: command.dx ?? 0,
          dy: command.dy ?? -70,
        },
      }
      return finish(state, action, index, ruleSet, validation.warnings)
    }

    default:
      return rejected(state, 'BR-01', '未知命令')
  }
}

/** 给界面用的配置检查：设备是否有可用槽位等。 */
export function deviceHasFreeSlot(state: DomainState, index: ContentPackIndex, deviceUid: string): boolean {
  const device = findInstance(state, deviceUid)
  const def = equipmentDefOf(index, device)
  if (!device || !def) return false
  return def.slots.some((slot) => !state.instances.some((item) => item.hostId === deviceUid && item.slotId === slot.id))
}

/** 执行命令后把动作写回状态；调用方负责截断未来动作。 */
export function commitResult(
  _state: DomainState,
  result: CommandResult,
  _config: RuntimeConfig,
): DomainState {
  return result.state
}
