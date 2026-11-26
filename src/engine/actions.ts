import type { ActionType, ItemDef, LabAction, LabState } from '../types'
import { ITEM_MAP } from '../data/items'
import { applyRules } from './rules'

export interface ActionHandler {
  (state: LabState, action: LabAction): LabState
}

function cloneState(state: LabState): LabState {
  return {
    ...state,
    instances: state.instances.map((i) => ({
      ...i,
      contents: i.contents.map((c) => ({ ...c })),
      params: { ...i.params },
    })),
  }
}

function findInstance(state: LabState, uid?: string) {
  return state.instances.find((i) => i.uid === uid)
}

function withInstance(state: LabState, uid: string, patch: Partial<LabState['instances'][number]>) {
  return {
    ...state,
    instances: state.instances.map((i) => (i.uid === uid ? { ...i, ...patch } : i)),
  }
}

const handlers: Record<ActionType, ActionHandler> = {
  PLACE(state, action) {
    const itemId = String(action.payload?.itemId ?? '')
    const uid = String(action.payload?.uid ?? action.targetUid ?? '')
    const def = ITEM_MAP[itemId]
    if (!def || !uid) return state
    if (state.instances.some((i) => i.uid === uid)) return state
    const params: Record<string, number> = {}
    def.params?.forEach((p) => { params[p.key] = p.default })
    return {
      ...state,
      instances: [
        ...state.instances,
        {
          uid,
          itemId,
          x: Number(action.payload?.x ?? 0),
          y: Number(action.payload?.y ?? 0),
          volume: 0,
          contents: [],
          capped: false,
          params,
          hostId: null,
        },
      ],
    }
  },

  MOVE(state, action) {
    const x = Number(action.payload?.x ?? 0)
    const y = Number(action.payload?.y ?? 0)
    return withInstance(state, String(action.targetUid), { x, y })
  },

  REMOVE(state, action) {
    const uid = String(action.targetUid)
    return {
      ...state,
      instances: state.instances.filter((i) => i.uid !== uid && i.hostId !== uid),
    }
  },

  ADD(state, action) {
    const uid = String(action.targetUid)
    const target = findInstance(state, uid)
    const reagentId = String(action.sourceItemId ?? '')
    const def: ItemDef | undefined = ITEM_MAP[target?.itemId ?? '']
    const reagent = ITEM_MAP[reagentId]
    if (!target || !def || !reagent || reagent.category !== 'reagent') return state
    const ml = Math.max(0, Number(action.payload?.ml ?? 0))
    const capacity = def.capacity ?? Number.POSITIVE_INFINITY
    const nextVolume = Math.min(capacity, target.volume + ml)
    const added = nextVolume - target.volume
    const existing = target.contents.find((c) => c.reagentId === reagentId)
    const contents = existing
      ? target.contents.map((c) => (c.reagentId === reagentId ? { ...c, ml: c.ml + added } : c))
      : [...target.contents, { reagentId, ml: added }]
    return withInstance(state, uid, { volume: nextVolume, contents })
  },

  PARAM(state, action) {
    const uid = String(action.targetUid)
    const target = findInstance(state, uid)
    if (!target) return state
    const key = String(action.payload?.key ?? '')
    const value = Number(action.payload?.value ?? 0)
    return withInstance(state, uid, { params: { ...target.params, [key]: value } })
  },

  CAP(state, action) {
    const uid = String(action.targetUid)
    const target = findInstance(state, uid)
    if (!target) return state
    return withInstance(state, uid, { capped: !target.capped })
  },

  SHAKE(state, action) { return hostAction(state, action) },
  CENTRIFUGE(state, action) { return hostAction(state, action) },
  INCUBATE(state, action) { return hostAction(state, action) },

  WAIT(state) { return state },

  OBSERVE(state) { return state },
}

function hostAction(state: LabState, action: LabAction): LabState {
  const deviceUid = String(action.targetUid ?? '')
  const containerUid = String(action.payload?.containerUid ?? '')
  const device = findInstance(state, deviceUid)
  const container = findInstance(state, containerUid)
  if (!device || !container) return state
  const dx = Number(action.payload?.dx ?? 0)
  const dy = Number(action.payload?.dy ?? 0)
  return withInstance(state, containerUid, {
    hostId: deviceUid,
    x: device.x + dx,
    y: device.y + dy,
  })
}

export function applyAction(state: LabState, action: LabAction): LabState {
  const next = handlers[action.type](cloneState(state), action)
  return { ...applyRules(action, next), cursor: state.cursor }
}

export function replay(actions: LabAction[], upto: number): LabState {
  let state: LabState = { instances: [], actions, cursor: 0 }
  const limit = Math.max(0, Math.min(upto, actions.length))
  for (let i = 0; i < limit; i += 1) {
    state = applyAction(state, actions[i])
  }
  return { ...state, actions, cursor: limit }
}

let uidCounter = 0
export function newUid(prefix = 'i'): string {
  uidCounter += 1
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}`
}
