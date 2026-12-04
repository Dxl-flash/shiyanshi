/**
 * 领域层类型（spec 6.1、7.3；data-formats 1、2、3）。
 *
 * 这一层不依赖 React、DOM、Canvas，全部可在无浏览器环境测试。
 */

// ---------------------------------------------------------------------------
// 内容包（definition，来自 config，不可变）
// ---------------------------------------------------------------------------

export type Appearance = 'clear' | 'slightlyTurbid' | 'turbid' | 'viscous'
export type ContainerKind = 'flask' | 'tube' | 'dish' | 'wellplate' | 'beaker' | 'stockBottle'
export type ToolKind = 'pipette' | 'serologicalPipette' | 'syringe'
export type ConsumableKind = 'pipetteTip' | 'filter'
export type SealState = 'open' | 'closed'

/** 库存瓶瓶身视觉档（US-61、D-82）：只影响绘制尺寸，不改 capacityUl/守恒。 */
export type BottleSize = 'small' | 'medium' | 'large'

export interface ReagentDef {
  id: string
  name: string
  shortName: string
  color: string
  appearance: Appearance
  bottleVolumeUl: number
  /** v1.1 可选；缺省 medium。 */
  bottleSize?: BottleSize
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
  initialSealState: SealState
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

export type AnyDef =
  | ReagentDef
  | ContainerDef
  | SealDef
  | EquipmentDef
  | ToolDef
  | ConsumableDef
  | ConsumableBoxDef

export interface ContentPackIndex {
  pack: ContentPack
  reagents: Map<string, ReagentDef>
  containers: Map<string, ContainerDef>
  seals: Map<string, SealDef>
  equipment: Map<string, EquipmentDef>
  tools: Map<string, ToolDef>
  consumables: Map<string, ConsumableDef>
  boxes: Map<string, ConsumableBoxDef>
  /** 旧 v0.1 的 itemId → 新定义 id；没有映射时按同名处理。 */
  legacyItemToDefId: Map<string, string>
  /** 新定义 id → 旧 v0.1 的 itemId，供旧界面绘制使用。 */
  defToLegacyItemId: Map<string, string>
}

// ---------------------------------------------------------------------------
// 运行时配置（BR-10、D-51、D-61）
// ---------------------------------------------------------------------------

export type ConstraintMode = 'block' | 'warn' | 'off'
export type OverflowPolicy = 'partial' | 'block' | 'overflow'

/** 录制默认值（app.json recording，US-64）；不写入方案存档，仅作弹窗初值。 */
export interface RecordingDefaults {
  speed: number
  holdSec: number
  captions: boolean
}

export interface RuntimeConfig {
  constraintMode: ConstraintMode
  overflowPolicy: OverflowPolicy
  /** v1.1 可选；旧存档可无。 */
  recording?: RecordingDefaults
}

export const DEFAULT_RECORDING: RecordingDefaults = {
  speed: 1,
  holdSec: 2,
  captions: true,
}

export const DEFAULT_CONFIG: RuntimeConfig = {
  constraintMode: 'block',
  overflowPolicy: 'partial',
  recording: { ...DEFAULT_RECORDING },
}

/** 实例显示缩放硬钳（D-84）：命令/校验/reducer 统一区间。 */
export const DISPLAY_SCALE_MIN = 0.4
export const DISPLAY_SCALE_MAX = 2.5
/** Inspector 滑条 UI 区间（不必覆盖硬钳全幅）。 */
export const DISPLAY_SCALE_UI_MIN = 0.6
export const DISPLAY_SCALE_UI_MAX = 1.6
export const DISPLAY_SCALE_UI_STEP = 0.05

export function clampDisplayScale(value: number): number {
  if (!Number.isFinite(value)) return 1
  return Math.min(DISPLAY_SCALE_MAX, Math.max(DISPLAY_SCALE_MIN, value))
}

// ---------------------------------------------------------------------------
// 实例（instance，属于当前实验，可变）
// ---------------------------------------------------------------------------

export interface ContentPart {
  reagentId: string
  volumeUl: number
}

export interface InstanceState {
  uid: string
  defId: string
  x: number
  y: number
  volumeUl: number
  contents: ContentPart[]
  sealState: SealState
  sealId: string | null
  label: string
  params: Record<string, number>
  hostId: string | null
  slotId: string | null
  /** 只增不减，供规则条件「曾加入过」使用。 */
  everAdded: string[]
  /** 设备运行时（只对设备有意义）；由 START/STOP 维护。 */
  running: boolean
  /** 标签颜色（D-72）。 */
  labelColor?: string
  /** 实例级显示缩放（D-84）；缺省 1，只影响绘制与命中，不改容量/守恒。 */
  displayScale?: number
}

// ---------------------------------------------------------------------------
// 动作（记录）
// ---------------------------------------------------------------------------

export interface ActionBase {
  id: string
  note: string
  deleted: boolean
  matchedRuleIds: string[]
}

export interface PlaceAction extends ActionBase {
  type: 'PLACE'
  targetUid: string
  payload: { itemId: string; x: number; y: number; sealState: SealState; sealId?: string }
}

export interface MoveAction extends ActionBase {
  type: 'MOVE'
  targetUid: string
  payload: { x: number; y: number }
}

export interface OpenAction extends ActionBase {
  type: 'OPEN'
  targetUid: string
  payload: { sealId?: string }
}

export interface CloseAction extends ActionBase {
  type: 'CLOSE'
  targetUid: string
  payload: { sealId: string }
}

/** 贴标签（D-72）：空文字表示清除标签。 */
export interface LabelAction extends ActionBase {
  type: 'LABEL'
  targetUid: string
  payload: { text: string; color?: string }
}

export interface AddLiquidAction extends ActionBase {
  type: 'ADD_LIQUID'
  targetUid?: string
  payload: {
    sourceKind: 'stock' | 'container'
    sourceUid?: string
    reagentId?: string
    volumeUl: number
    toolId: string
    freshTool: boolean
    filterId?: string
    freshFilter?: boolean
    toWaste?: boolean
  }
}

export interface PourAction extends ActionBase {
  type: 'POUR'
  targetUid: string
  payload: { sourceUid: string; volumeUl: number }
}

export interface LoadDeviceAction extends ActionBase {
  type: 'LOAD_DEVICE'
  targetUid: string
  payload: { containerUid: string; slotId: string }
}

export interface UnloadDeviceAction extends ActionBase {
  type: 'UNLOAD_DEVICE'
  targetUid: string
  payload: { containerUid: string; slotId: string }
}

export interface SetParamAction extends ActionBase {
  type: 'SET_PARAM'
  targetUid: string
  payload: { key: string; value: number }
}

/** 实例显示缩放（D-84）；payload.scale 已硬钳 0.4～2.5。 */
export interface SetDisplayScaleAction extends ActionBase {
  type: 'SET_DISPLAY_SCALE'
  targetUid: string
  payload: { scale: number }
}

export interface StartDeviceAction extends ActionBase {
  type: 'START_DEVICE'
  targetUid: string
  payload: Record<string, never>
}

export interface StopDeviceAction extends ActionBase {
  type: 'STOP_DEVICE'
  targetUid: string
  payload: Record<string, never>
}

export interface WaitNoteAction extends ActionBase {
  type: 'WAIT_NOTE'
  payload: { durationSec: number; text: string }
}

export interface DiscardAction extends ActionBase {
  type: 'DISCARD'
  targetUid: string
  payload: Record<string, never>
}

export interface ObserveAction extends ActionBase {
  type: 'OBSERVE'
  targetUid?: string
  payload: { text: string }
}

export interface UnsupportedAction extends ActionBase {
  type: 'UNSUPPORTED'
  payload: { originalType: string; originalPayload: Record<string, unknown> }
}

/** 第 2 步兼容动作：旧设备按钮，第 3 步替换（D-66）。 */
export interface LegacyDeviceAction extends ActionBase {
  type: 'SHAKE' | 'CENTRIFUGE' | 'INCUBATE'
  targetUid: string
  payload: { containerUid: string; dx: number; dy: number }
}

export type Action =
  | PlaceAction
  | MoveAction
  | OpenAction
  | CloseAction
  | LabelAction
  | AddLiquidAction
  | PourAction
  | LoadDeviceAction
  | UnloadDeviceAction
  | SetParamAction
  | SetDisplayScaleAction
  | StartDeviceAction
  | StopDeviceAction
  | WaitNoteAction
  | DiscardAction
  | ObserveAction
  | UnsupportedAction
  | LegacyDeviceAction

export type ActionType = Action['type']

// ---------------------------------------------------------------------------
// 状态
// ---------------------------------------------------------------------------

export interface DomainState {
  instances: InstanceState[]
  actions: Action[]
  cursor: number
  config: RuntimeConfig
  /** 重放时推导出的失效动作 id（不写进存档，BR-15）。 */
  invalidActionIds: string[]
}

// ---------------------------------------------------------------------------
// 命令（用户意图，进入领域层接受校验）
// ---------------------------------------------------------------------------

export type Command =
  | { type: 'PLACE'; itemId: string; x: number; y: number; uid?: string }
  | { type: 'MOVE'; uid: string; x: number; y: number }
  | { type: 'TOGGLE_SEAL'; uid: string; sealId?: string }
  | { type: 'LABEL'; uid: string; text: string; color?: string }
  | {
      type: 'ADD_LIQUID'
      targetUid?: string
      sourceKind: 'stock' | 'container'
      sourceUid?: string
      reagentId?: string
      volumeUl: number
      toolId: string
      freshTool: boolean
      filterId?: string
      freshFilter?: boolean
      toWaste?: boolean
    }
  | { type: 'POUR'; targetUid: string; sourceUid: string; volumeUl: number }
  | { type: 'LOAD_DEVICE'; deviceUid: string; containerUid: string; slotId: string }
  | { type: 'UNLOAD_DEVICE'; deviceUid: string; containerUid: string; slotId: string }
  | { type: 'SET_PARAM'; uid: string; key: string; value: number }
  | { type: 'SET_DISPLAY_SCALE'; uid: string; scale: number }
  | { type: 'START_DEVICE'; deviceUid: string }
  | { type: 'STOP_DEVICE'; deviceUid: string }
  | { type: 'WAIT_NOTE'; durationSec: number; text: string }
  | { type: 'OBSERVE'; text: string; uid?: string }
  | { type: 'DISCARD'; uid: string }
  | {
      type: 'LEGACY_DEVICE'
      kind: 'SHAKE' | 'CENTRIFUGE' | 'INCUBATE'
      deviceUid: string
      containerUid: string
      dx?: number
      dy?: number
    }

// ---------------------------------------------------------------------------
// 结果、事件、拒绝
// ---------------------------------------------------------------------------

export interface Rejection {
  code: string
  message: string
}

export interface CommandResult {
  ok: boolean
  state: DomainState
  action?: Action
  events: DomainEvent[]
  rejection?: Rejection
  warnings: string[]
  /** 实际转移体积；只在 ADD_LIQUID / POUR 中有意义。 */
  transferredUl?: number
  /** 因容量不足留在工具里、没有进入目标的体积。 */
  remainingUl?: number
  /** 本步命中的纯视觉表现（BR-19：不进存档，由 store 写入 effects）。 */
  visualEffects?: Array<{ uid: string; spec: import('../canvas/effects').EffectSpec }>
}

export interface DomainEvent {
  type: string
  actionId: string
  targetUid?: string
  data?: Record<string, unknown>
}

export interface ApplyResult {
  state: DomainState
  invalid?: boolean
  reason?: string
}
