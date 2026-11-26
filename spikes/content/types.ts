export type Appearance = 'clear' | 'slightlyTurbid' | 'turbid' | 'viscous'
export type ContainerKind = 'flask' | 'tube' | 'dish' | 'wellplate' | 'beaker' | 'stockBottle'
export type ToolKind = 'pipette' | 'serologicalPipette' | 'syringe'
export type ConsumableKind = 'pipetteTip' | 'filter'

export interface ReagentDef {
  id: string
  name: string
  shortName: string
  color: string
  appearance: Appearance
  bottleVolumeUl: number
  source: 'builtin' | 'custom'
  desc?: string
}

export interface Segment {
  heightMm: number
  innerDiameterMm: number
}

export interface Geometry {
  unit: 'mm'
  segments: Segment[]
  mouth: { heightMm: number; outerDiameterMm: number }
  wallThicknessMm: number
  graduationsMl: number[]
  outer?: { heightMm: number; baseDiameterMm: number; neckDiameterMm: number }
}

export interface ContainerDef {
  id: string
  name: string
  shortName: string
  kind: ContainerKind
  visual: string
  material: 'glass' | 'plastic' | 'metal'
  capacityUl: number
  recommendedFillRatio: [number, number]
  defaultSealId: string
  initialSealState: 'open' | 'closed'
  singleUse: 'none' | 'container'
  stock: boolean
  reagentId?: string
  geometry: Geometry
}

export interface SealDef {
  id: string
  name: string
  visual: string
  singleUse: boolean
}

export interface ParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
  unit: string
  default: number
}

export interface SlotDef {
  id: string
  xMm: number
  yMm: number
  widthMm: number
  depthMm: number
  accepts: string[]
}

export interface EquipmentDef {
  id: string
  name: string
  shortName: string
  visual: string
  footprintMm: { width: number; depth: number }
  heightMm: number
  slots: SlotDef[]
  params: ParamDef[]
}

export interface ToolDef {
  id: string
  name: string
  shortName: string
  kind: ToolKind
  rangeUl: [number, number]
  defaultUl?: number
  requiresTipId?: string
  bodySingleUse: boolean
}

export interface ConsumableDef {
  id: string
  name: string
  kind: ConsumableKind
  singleUse: 'tool'
}

export interface ConsumableBoxDef {
  id: string
  name: string
  providesId: string
  providesKind: 'tool' | 'consumable'
  visual: string
}

export interface ContentPack {
  formatVersion: 1
  packId: string
  packVersion: string
  name: string
  reagents: ReagentDef[]
  containers: ContainerDef[]
  seals: SealDef[]
  equipment: EquipmentDef[]
  tools: ToolDef[]
  consumables: ConsumableDef[]
  consumableBoxes: ConsumableBoxDef[]
}
