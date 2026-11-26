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
  capacity?: number
  unit?: string
  defaultVolume?: number
  params?: { key: string; label: string; min: number; max: number; step: number; unit: string; default: number }[]
  actions: ActionType[]
  desc: string
}

export interface ContentPart {
  reagentId: string
  ml: number
}

export interface ItemInstance {
  uid: string
  itemId: string
  x: number
  y: number
  volume: number
  contents: ContentPart[]
  capped: boolean
  params: Record<string, number>
  hostId: string | null
}

export interface LabAction {
  id: string
  type: ActionType
  time: number
  targetUid?: string
  sourceItemId?: string
  payload?: Record<string, number | string>
  note?: string
}

export interface LabState {
  instances: ItemInstance[]
  actions: LabAction[]
  cursor: number
}

export interface Snapshot {
  step: number
  time: number
  label: string
  state: LabState
}

export interface Viewport {
  width: number
  height: number
}
