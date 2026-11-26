import { useSyncExternalStore } from 'react'
import type { LabAction, LabState } from '../types'
import { newUid, replay } from './actions'
import { ITEM_MAP } from '../data/items'
import { ACTION_LABELS } from '../data/items'

const STORAGE_KEY = 'biolab-session-v1'

export interface LabSnapshotMeta {
  step: number
  label: string
  time: number
}

class LabStore {
  private actions: LabAction[] = []
  private cursor = 0
  private listeners = new Set<() => void>()
  private cachedState: LabState = { instances: [], actions: [], cursor: 0 }

  constructor() {
    this.loadFromStorage()
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  getSnapshot = (): LabState => this.cachedState

  private recompute() {
    this.cachedState = replay(this.actions, this.cursor)
    this.persist()
    this.listeners.forEach((l) => l())
  }

  private persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ actions: this.actions, cursor: this.cursor }))
    } catch {
      // 存储不可用时静默降级
    }
  }

  private loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as { actions: LabAction[]; cursor: number }
      if (Array.isArray(parsed.actions)) {
        this.actions = parsed.actions
        this.cursor = Math.max(0, Math.min(parsed.cursor ?? parsed.actions.length, parsed.actions.length))
      }
    } catch {
      // 数据损坏时从空实验台开始
    }
  }

  private dispatch(action: LabAction) {
    if (this.cursor < this.actions.length) {
      this.actions = this.actions.slice(0, this.cursor)
    }
    this.actions.push(action)
    this.cursor = this.actions.length
    this.recompute()
  }

  place(itemId: string, x: number, y: number): string {
    const uid = newUid('obj')
    this.dispatch({
      id: newUid('act'),
      type: 'PLACE',
      time: this.elapsed(),
      targetUid: uid,
      payload: { itemId, uid, x, y },
    })
    return uid
  }

  move(uid: string, x: number, y: number) {
    this.dispatch({
      id: newUid('act'), type: 'MOVE', time: this.elapsed(), targetUid: uid,
      payload: { x, y },
    })
  }

  add(targetUid: string, reagentId: string, ml: number) {
    this.dispatch({
      id: newUid('act'), type: 'ADD', time: this.elapsed(), targetUid,
      sourceItemId: reagentId, payload: { ml },
    })
  }

  setParam(uid: string, key: string, value: number) {
    this.dispatch({
      id: newUid('act'), type: 'PARAM', time: this.elapsed(), targetUid: uid,
      payload: { key, value },
    })
  }

  toggleCap(uid: string) {
    this.dispatch({
      id: newUid('act'), type: 'CAP', time: this.elapsed(), targetUid: uid,
    })
  }

  useDevice(type: 'SHAKE' | 'CENTRIFUGE' | 'INCUBATE', deviceUid: string, containerUid: string, dx = 0, dy = -70) {
    this.dispatch({
      id: newUid('act'), type, time: this.elapsed(), targetUid: deviceUid,
      payload: { containerUid, dx, dy },
    })
  }

  wait(ms: number, note?: string) {
    this.dispatch({
      id: newUid('act'), type: 'WAIT', time: this.elapsed(),
      payload: { ms }, note,
    })
  }

  observe(uid?: string, note?: string) {
    this.dispatch({
      id: newUid('act'), type: 'OBSERVE', time: this.elapsed(),
      targetUid: uid, note,
    })
  }

  remove(uid: string) {
    this.dispatch({ id: newUid('act'), type: 'REMOVE', time: this.elapsed(), targetUid: uid })
  }

  undo() {
    if (this.cursor === 0) return
    this.cursor -= 1
    this.recompute()
  }

  redo() {
    if (this.cursor >= this.actions.length) return
    this.cursor += 1
    this.recompute()
  }

  seek(step: number) {
    const next = Math.max(0, Math.min(step, this.actions.length))
    if (next === this.cursor) return
    this.cursor = next
    this.recompute()
  }

  clear() {
    this.actions = []
    this.cursor = 0
    this.recompute()
  }

  getAllActions(): LabAction[] {
    return [...this.actions]
  }

  getCursor(): number {
    return this.cursor
  }

  totalSteps(): number {
    return this.actions.length
  }

  elapsed(): number {
    return this.actions.reduce((sum, a) => sum + a.time, 0) + 2000
  }

  snapshots(): LabSnapshotMeta[] {
    const metas: LabSnapshotMeta[] = [{ step: 0, label: '初始状态', time: 0 }]
    let time = 0
    this.actions.forEach((a, index) => {
      time += a.time
      let label = ACTION_LABELS[a.type]
      if (a.type === 'PLACE') label = `放置 ${ITEM_MAP[String(a.payload?.itemId)]?.shortName ?? '器材'}`
      else if (a.type === 'ADD') label = `加 ${a.payload?.ml ?? 0} mL ${ITEM_MAP[String(a.sourceItemId)]?.shortName ?? '试剂'}`
      else if (a.type === 'PARAM') label = `设为 ${a.payload?.value ?? 0}${ITEM_MAP[String(this.instancesAt(index + 1).find((i) => i.uid === a.targetUid)?.itemId)]?.params?.find((p) => p.key === a.payload?.key)?.unit ?? ''}`
      else if (a.type === 'WAIT') label = `等待 ${Math.round(Number(a.payload?.ms ?? 0) / 1000)} 秒`
      if (a.note) label += ` · ${a.note}`
      metas.push({ step: index + 1, label, time })
    })
    return metas
  }

  instancesAt(step: number) {
    return replay(this.actions, step).instances
  }

  importActions(actions: LabAction[]) {
    this.actions = Array.isArray(actions) ? actions : []
    this.cursor = this.actions.length
    this.recompute()
  }

  exportData() {
    return JSON.stringify({ version: 1, actions: this.actions }, null, 2)
  }
}

export const labStore = new LabStore()

export function useLabState(): LabState {
  return useSyncExternalStore(labStore.subscribe, labStore.getSnapshot)
}
