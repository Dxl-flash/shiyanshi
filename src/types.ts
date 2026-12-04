import type { Action } from './domain/types'

/**
 * 界面视图类型。
 *
 * 领域层内部一律 μL；这里也统一用 volumeUl，展示时用 formatVolume。
 * `ItemDef` 仍是 v0.1 的器材元数据，供旧界面绘制和器材库使用。
 */

export type ItemCategory = 'consumable' | 'equipment' | 'reagent'

export type VisualKind =
  | 'flask'
  | 'tube'
  | 'dish'
  | 'beaker'
  | 'pipette'
  | 'tipbox'
  | 'wellplate'
  | 'shaker'
  | 'centrifuge'
  | 'incubator'
  | 'hood'
  | 'microscope'
  | 'bottle'

/** 旧界面的按钮/操作枚举，不是领域动作类型。 */
export type ActionType =
  | 'PLACE'
  | 'MOVE'
  | 'REMOVE'
  | 'ADD'
  | 'PARAM'
  | 'CAP'
  | 'SHAKE'
  | 'CENTRIFUGE'
  | 'INCUBATE'
  | 'WAIT'
  | 'OBSERVE'

export interface ItemDef {
  id: string
  name: string
  shortName: string
  category: ItemCategory
  visual: VisualKind
  color: string
  /** 旧字段，单位见 unit；仅用于旧界面显示。 */
  capacity?: number
  /** 新增：内部统一容量，单位 μL。 */
  capacityUl?: number
  unit?: string
  defaultVolume?: number
  params?: { key: string; label: string; min: number; max: number; step: number; unit: string; default: number }[]
  actions: ActionType[]
  desc: string
  /** 试剂来源（US-05：内置不可删除）；非试剂条目为空。 */
  source?: 'builtin' | 'custom'
}

export interface ContentPart {
  reagentId: string
  volumeUl: number
}

export interface ItemInstance {
  uid: string
  itemId: string
  x: number
  y: number
  volumeUl: number
  contents: ContentPart[]
  capped: boolean
  params: Record<string, number>
  hostId: string | null
  running?: boolean
  /** 第 3 步视图字段：内容包定义 id、标签、封口类型、设备槽位。 */
  defId?: string
  label?: string
  labelColor?: string
  sealId?: string | null
  slotId?: string | null
  /** 实例级显示缩放（D-84）；缺省 1。 */
  displayScale?: number
}

export interface LabState {
  instances: ItemInstance[]
  actions: Action[]
  cursor: number
}

export interface Snapshot {
  step: number
  time: number
  label: string
}

export interface Viewport {
  width: number
  height: number
}
