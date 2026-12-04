import type { Action, DomainEvent } from './types'

/**
 * 事件总线骨架（spec 7.2、7.3）。
 *
 * 动作提交后产生事件；规则引擎和界面可以订阅。事件引用动作 id，
 * 不引用步骤序号（删除/恢复会重排序号）。
 */

const EVENT_TYPE: Record<Action['type'], string> = {
  PLACE: 'itemPlaced',
  MOVE: 'itemMoved',
  OPEN: 'opened',
  CLOSE: 'closed',
  LABEL: 'labeled',
  ADD_LIQUID: 'liquidAdded',
  POUR: 'poured',
  LOAD_DEVICE: 'deviceLoaded',
  UNLOAD_DEVICE: 'deviceUnloaded',
  SET_PARAM: 'paramSet',
  SET_DISPLAY_SCALE: 'displayScaleSet',
  START_DEVICE: 'deviceStarted',
  STOP_DEVICE: 'deviceStopped',
  WAIT_NOTE: 'waitNoted',
  DISCARD: 'discarded',
  OBSERVE: 'observed',
  UNSUPPORTED: 'unsupported',
  SHAKE: 'legacyShake',
  CENTRIFUGE: 'legacyCentrifuge',
  INCUBATE: 'legacyIncubate',
}

export function eventsForAction(action: Action): DomainEvent[] {
  const base: DomainEvent = {
    type: EVENT_TYPE[action.type],
    actionId: action.id,
    targetUid: 'targetUid' in action ? action.targetUid : undefined,
  }

  if (action.type === 'ADD_LIQUID' && action.payload.toWaste) {
    return [{ ...base, type: 'liquidWasted', data: { volumeUl: action.payload.volumeUl } }]
  }
  if (action.type === 'ADD_LIQUID') {
    return [{
      ...base,
      data: {
        volumeUl: action.payload.volumeUl,
        reagentId: action.payload.reagentId,
        sourceKind: action.payload.sourceKind,
      },
    }]
  }
  if (action.type === 'POUR') {
    return [{ ...base, data: { volumeUl: action.payload.volumeUl, sourceUid: action.payload.sourceUid } }]
  }
  if (action.type === 'SET_PARAM') {
    return [{ ...base, data: { key: action.payload.key, value: action.payload.value } }]
  }
  if (action.type === 'SET_DISPLAY_SCALE') {
    return [{ ...base, data: { scale: action.payload.scale } }]
  }
  if (action.type === 'WAIT_NOTE') {
    return [{ ...base, data: { durationSec: action.payload.durationSec, text: action.payload.text } }]
  }
  return [base]
}

export type EventListener = (event: DomainEvent) => void

export interface EventBus {
  emit: (event: DomainEvent) => void
  subscribe: (listener: EventListener) => () => void
}

export function createEventBus(): EventBus {
  const listeners = new Set<EventListener>()
  return {
    emit(event) {
      listeners.forEach((listener) => listener(event))
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
