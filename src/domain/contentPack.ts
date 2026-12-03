import type {
  AnyDef,
  BottleSize,
  ConsumableDef,
  ContainerDef,
  ContentPack,
  ContentPackIndex,
  EquipmentDef,
  ReagentDef,
  SealDef,
  ToolDef,
} from './types'
import { buildCalibratedTable, cylinderGeometry } from './geometry'
import { stockBottleDims } from './dimensions'

/**
 * 内容包加载与校验（data-formats 1.8、BR-20）。
 *
 * 校验失败返回错误列表；调用方负责进入只读错误页或降级。
 */

export interface ContentPackLoadResult {
  pack: ContentPack | null
  errors: string[]
}

type Obj = Record<string, unknown>

const CONTAINER_KINDS = ['flask', 'tube', 'dish', 'wellplate', 'beaker', 'stockBottle']
const MATERIALS = ['glass', 'plastic', 'metal']
const TOOL_KINDS = ['pipette', 'serologicalPipette', 'syringe']
const CONSUMABLE_KINDS = ['pipetteTip', 'filter']
const APPEARANCES = ['clear', 'slightlyTurbid', 'turbid', 'viscous']

function isRecord(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && isFiniteNumber(value[0]) && isFiniteNumber(value[1])
}

function asRecordArray(value: unknown, key: string, errors: string[]): Obj[] {
  if (!Array.isArray(value)) {
    errors.push(`内容包: ${key} 必须是数组`)
    return []
  }
  const records: Obj[] = []
  value.forEach((item, index) => {
    if (!isRecord(item)) errors.push(`内容包: ${key}[${index}] 必须是对象`)
    else records.push(item)
  })
  return records
}

function checkId(item: Obj, label: string, seen: Map<string, string>, errors: string[]) {
  if (!isNonEmptyString(item.id)) {
    errors.push(`${label}: 缺少 id`)
    return
  }
  const previous = seen.get(item.id)
  if (previous) errors.push(`${label}: id 重复 "${item.id}"（${previous} 与 ${label}）`)
  else seen.set(item.id, label)
}

function checkGeometry(item: Obj, label: string, errors: string[]) {
  if (!isRecord(item.geometry)) {
    errors.push(`${label}: 缺少 geometry`)
    return
  }
  const geometry = item.geometry
  if (geometry.unit !== 'mm') errors.push(`${label}: geometry.unit 必须是 mm`)
  if (!Array.isArray(geometry.segments) || geometry.segments.length < 2) {
    errors.push(`${label}: geometry.segments 至少要有 2 个控制点`)
    return
  }

  let previousHeight = -1
  geometry.segments.forEach((segment, index) => {
    if (!isRecord(segment)) {
      errors.push(`${label}: geometry.segments[${index}] 必须是对象`)
      return
    }
    if (!isFiniteNumber(segment.heightMm) || !isFiniteNumber(segment.innerDiameterMm)) {
      errors.push(`${label}: geometry.segments[${index}] 的高度/内径必须是数字`)
      return
    }
    if (segment.innerDiameterMm <= 0) errors.push(`${label}: geometry.segments[${index}] 内径必须大于 0`)
    if (index === 0 && segment.heightMm !== 0) errors.push(`${label}: geometry.segments[0] 高度必须为 0`)
    if (segment.heightMm <= previousHeight) errors.push(`${label}: geometry.segments 高度必须严格递增`)
    previousHeight = segment.heightMm
  })

  const last = geometry.segments[geometry.segments.length - 1]
  if (isRecord(last) && isRecord(geometry.mouth)) {
    if (geometry.mouth.heightMm !== last.heightMm) errors.push(`${label}: geometry.mouth.heightMm 必须等于最后一个控制点高度`)
    if (!isFiniteNumber(geometry.mouth.outerDiameterMm) || geometry.mouth.outerDiameterMm <= 0) {
      errors.push(`${label}: geometry.mouth.outerDiameterMm 必须大于 0`)
    }
  } else {
    errors.push(`${label}: 缺少 geometry.mouth`)
  }

  if (!isFiniteNumber(geometry.wallThicknessMm) || geometry.wallThicknessMm < 0) {
    errors.push(`${label}: geometry.wallThicknessMm 必须是非负数`)
  }
  if (!Array.isArray(geometry.graduationsMl) || !geometry.graduationsMl.every(isFiniteNumber)) {
    errors.push(`${label}: graduationsMl 必须是数字数组`)
  }

  // TC-API-CP-004：校准后的体积表与标称容量误差必须 <1%（data-formats 1.4/1.8）。
  // 初值积分允许偏离标称（真实内壁），但校准仍无法收敛到标称时视为几何错误。
  if (typeof (item as { capacityUl?: unknown }).capacityUl === 'number') {
    const capacityUl = (item as { capacityUl: number }).capacityUl
    if (capacityUl > 0 && Array.isArray(geometry.segments) && geometry.segments.length >= 2) {
      const calibration = buildCalibratedTable(geometry.segments as { heightMm: number; innerDiameterMm: number }[], capacityUl)
      if (calibration.errorRatio >= 0.01) {
        errors.push(
          `${label}: 几何积分容量与标称不一致（误差 ${(calibration.errorRatio * 100).toFixed(1)}%），请运行校准或修正几何`,
        )
      }
    }
  }
}

function checkContainer(item: Obj, label: string, errors: string[]) {
  for (const key of ['name', 'shortName', 'visual']) {
    if (!isNonEmptyString(item[key])) errors.push(`${label}: 缺少 ${key}`)
  }
  if (!CONTAINER_KINDS.includes(String(item.kind))) errors.push(`${label}: kind 不合法`)
  if (!MATERIALS.includes(String(item.material))) errors.push(`${label}: material 不合法`)
  if (!isFiniteNumber(item.capacityUl) || item.capacityUl <= 0) errors.push(`${label}: capacityUl 必须大于 0`)
  if (!isPair(item.recommendedFillRatio)) {
    errors.push(`${label}: recommendedFillRatio 必须是两个数字`)
  } else {
    const [min, max] = item.recommendedFillRatio
    if (min < 0 || max > 1 || min > max) errors.push(`${label}: recommendedFillRatio 必须在 0–1 且前小后大`)
  }
  if (!isNonEmptyString(item.defaultSealId)) errors.push(`${label}: 缺少 defaultSealId`)
  if (item.initialSealState !== 'open' && item.initialSealState !== 'closed') errors.push(`${label}: initialSealState 不合法`)
  if (item.singleUse !== 'none' && item.singleUse !== 'container') errors.push(`${label}: singleUse 不合法`)
  if (typeof item.stock !== 'boolean') errors.push(`${label}: stock 必须是布尔值`)
  if (item.stock === true && !isNonEmptyString(item.reagentId)) errors.push(`${label}: 库存瓶缺少 reagentId`)
  checkGeometry(item, label, errors)
}

function checkSeal(item: Obj, label: string, errors: string[]) {
  if (!isNonEmptyString(item.name)) errors.push(`${label}: 缺少 name`)
  if (!isNonEmptyString(item.visual)) errors.push(`${label}: 缺少 visual`)
  if (typeof item.singleUse !== 'boolean') errors.push(`${label}: singleUse 必须是布尔值`)
}

function checkEquipment(item: Obj, label: string, errors: string[]) {
  for (const key of ['name', 'shortName', 'visual']) {
    if (!isNonEmptyString(item[key])) errors.push(`${label}: 缺少 ${key}`)
  }
  if (!isRecord(item.footprintMm)) {
    errors.push(`${label}: 缺少 footprintMm`)
    return
  }
  const width = item.footprintMm.width
  const depth = item.footprintMm.depth
  if (!isFiniteNumber(width) || width <= 0) errors.push(`${label}: footprintMm.width 必须大于 0`)
  if (!isFiniteNumber(depth) || depth <= 0) errors.push(`${label}: footprintMm.depth 必须大于 0`)
  if (!isFiniteNumber(item.heightMm) || item.heightMm <= 0) errors.push(`${label}: heightMm 必须大于 0`)

  if (!Array.isArray(item.slots) || item.slots.length === 0) {
    errors.push(`${label}: slots 至少要有 1 个`)
  } else {
    const slotIds = new Set<string>()
    item.slots.forEach((slot, index) => {
      if (!isRecord(slot)) {
        errors.push(`${label}: slots[${index}] 必须是对象`)
        return
      }
      if (!isNonEmptyString(slot.id)) errors.push(`${label}: slots[${index}] 缺少 id`)
      else if (slotIds.has(slot.id)) errors.push(`${label}: slots id 重复 "${slot.id}"`)
      else slotIds.add(slot.id)

      for (const key of ['xMm', 'yMm', 'widthMm', 'depthMm']) {
        if (!isFiniteNumber(slot[key]) || (slot[key] as number) < 0) errors.push(`${label}: slots[${index}].${key} 必须是非负数`)
      }
      if (!isStringArray(slot.accepts) || slot.accepts.length === 0) errors.push(`${label}: slots[${index}].accepts 必须是非空字符串数组`)
      else {
        for (const kind of slot.accepts) {
          if (!CONTAINER_KINDS.includes(kind)) errors.push(`${label}: slots[${index}].accepts 引用了不存在的容器类型 "${kind}"`)
        }
      }
    })
  }

  if (!Array.isArray(item.params) || item.params.length === 0) {
    errors.push(`${label}: params 至少要有 1 个`)
  } else {
    item.params.forEach((param, index) => {
      if (!isRecord(param)) {
        errors.push(`${label}: params[${index}] 必须是对象`)
        return
      }
      for (const key of ['key', 'label', 'unit']) {
        if (!isNonEmptyString(param[key])) errors.push(`${label}: params[${index}] 缺少 ${key}`)
      }
      for (const key of ['min', 'max', 'step', 'default']) {
        if (!isFiniteNumber(param[key])) errors.push(`${label}: params[${index}].${key} 必须是数字`)
      }
      if (isFiniteNumber(param.min) && isFiniteNumber(param.max) && param.min > param.max) {
        errors.push(`${label}: params[${index}] min 不能大于 max`)
      }
      if (isFiniteNumber(param.step) && param.step <= 0) errors.push(`${label}: params[${index}].step 必须大于 0`)
      if (isFiniteNumber(param.default) && isFiniteNumber(param.min) && isFiniteNumber(param.max)) {
        if (param.default < param.min || param.default > param.max) errors.push(`${label}: params[${index}].default 超出范围`)
      }
    })
  }
}

function checkTool(item: Obj, label: string, errors: string[]) {
  for (const key of ['name', 'shortName']) {
    if (!isNonEmptyString(item[key])) errors.push(`${label}: 缺少 ${key}`)
  }
  if (!TOOL_KINDS.includes(String(item.kind))) errors.push(`${label}: kind 不合法`)
  if (!isPair(item.rangeUl)) {
    errors.push(`${label}: rangeUl 必须是两个数字`)
  } else {
    const [min, max] = item.rangeUl
    if (min <= 0 || min > max) errors.push(`${label}: rangeUl 必须大于 0 且前小后大`)
    if (item.defaultUl !== undefined) {
      if (!isFiniteNumber(item.defaultUl) || item.defaultUl < min || item.defaultUl > max) {
        errors.push(`${label}: defaultUl 超出 rangeUl`)
      }
    }
  }
  if (typeof item.bodySingleUse !== 'boolean') errors.push(`${label}: bodySingleUse 必须是布尔值`)
  if (item.kind === 'pipette' && !isNonEmptyString(item.requiresTipId)) errors.push(`${label}: 移液枪缺少 requiresTipId`)
}

function checkConsumable(item: Obj, label: string, errors: string[]) {
  if (!isNonEmptyString(item.name)) errors.push(`${label}: 缺少 name`)
  if (!CONSUMABLE_KINDS.includes(String(item.kind))) errors.push(`${label}: kind 不合法`)
  if (item.singleUse !== 'tool') errors.push(`${label}: singleUse 必须是 tool`)
}

function checkBox(item: Obj, label: string, errors: string[]) {
  for (const key of ['name', 'providesId', 'visual']) {
    if (!isNonEmptyString(item[key])) errors.push(`${label}: 缺少 ${key}`)
  }
  if (item.providesKind !== 'tool' && item.providesKind !== 'consumable') errors.push(`${label}: providesKind 不合法`)
}

export function loadContentPack(raw: unknown): ContentPackLoadResult {
  const errors: string[] = []
  if (!isRecord(raw)) return { pack: null, errors: ['内容包: 顶层必须是对象'] }

  if (raw.formatVersion !== 1) errors.push('内容包: formatVersion 必须为 1')
  if (!isNonEmptyString(raw.packId)) errors.push('内容包: 缺少 packId')
  if (!isNonEmptyString(raw.packVersion)) errors.push('内容包: 缺少 packVersion')
  if (!isNonEmptyString(raw.name)) errors.push('内容包: 缺少 name')

  const seen = new Map<string, string>()
  const reagents = asRecordArray(raw.reagents, 'reagents', errors)
  const containers = asRecordArray(raw.containers, 'containers', errors)
  const seals = asRecordArray(raw.seals, 'seals', errors)
  const equipment = asRecordArray(raw.equipment, 'equipment', errors)
  const tools = asRecordArray(raw.tools, 'tools', errors)
  const consumables = asRecordArray(raw.consumables, 'consumables', errors)
  const boxes = asRecordArray(raw.consumableBoxes, 'consumableBoxes', errors)

  reagents.forEach((item, index) => {
    const label = `试剂 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    for (const key of ['name', 'shortName']) {
      if (!isNonEmptyString(item[key])) errors.push(`${label}: 缺少 ${key}`)
    }
    if (!isNonEmptyString(item.color) || !/^#[0-9a-fA-F]{6}$/.test(item.color)) errors.push(`${label}: color 必须是 #RRGGBB`)
    if (!APPEARANCES.includes(String(item.appearance))) errors.push(`${label}: appearance 不合法`)
    if (!isFiniteNumber(item.bottleVolumeUl) || item.bottleVolumeUl <= 0) errors.push(`${label}: bottleVolumeUl 必须大于 0`)
    if (item.bottleSize !== undefined && !['small', 'medium', 'large'].includes(String(item.bottleSize))) {
      errors.push(`${label}: bottleSize 必须是 small/medium/large`)
    }
    if (item.source !== 'builtin' && item.source !== 'custom') errors.push(`${label}: source 不合法`)
  })

  containers.forEach((item, index) => {
    const label = `容器 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkContainer(item, label, errors)
  })

  seals.forEach((item, index) => {
    const label = `封口 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkSeal(item, label, errors)
  })

  equipment.forEach((item, index) => {
    const label = `设备 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkEquipment(item, label, errors)
  })

  tools.forEach((item, index) => {
    const label = `工具 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkTool(item, label, errors)
  })

  consumables.forEach((item, index) => {
    const label = `耗材 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkConsumable(item, label, errors)
  })

  boxes.forEach((item, index) => {
    const label = `取用点 ${isNonEmptyString(item.id) ? item.id : `#${index}`}`
    checkId(item, label, seen, errors)
    checkBox(item, label, errors)
  })

  const sealIds = new Set(seals.map((item) => item.id).filter(isNonEmptyString))
  const reagentIds = new Set(reagents.map((item) => item.id).filter(isNonEmptyString))
  const toolIds = new Set(tools.map((item) => item.id).filter(isNonEmptyString))
  const consumableIds = new Set(consumables.map((item) => item.id).filter(isNonEmptyString))

  containers.forEach((item) => {
    if (isNonEmptyString(item.defaultSealId) && !sealIds.has(item.defaultSealId)) {
      errors.push(`容器 ${item.id}: defaultSealId "${item.defaultSealId}" 不存在`)
    }
    if (item.stock === true && isNonEmptyString(item.reagentId) && !reagentIds.has(item.reagentId)) {
      errors.push(`容器 ${item.id}: reagentId "${item.reagentId}" 不存在`)
    }
  })

  tools.forEach((item) => {
    if (item.kind === 'pipette' && isNonEmptyString(item.requiresTipId) && !consumableIds.has(item.requiresTipId)) {
      errors.push(`工具 ${item.id}: requiresTipId "${item.requiresTipId}" 不存在`)
    }
  })

  boxes.forEach((item) => {
    if (item.providesKind === 'tool' && isNonEmptyString(item.providesId) && !toolIds.has(item.providesId)) {
      errors.push(`取用点 ${item.id}: 提供的工具 "${item.providesId}" 不存在`)
    }
    if (item.providesKind === 'consumable' && isNonEmptyString(item.providesId) && !consumableIds.has(item.providesId)) {
      errors.push(`取用点 ${item.id}: 提供的耗材 "${item.providesId}" 不存在`)
    }
  })

  if (errors.length > 0) return { pack: null, errors }
  return { pack: raw as unknown as ContentPack, errors: [] }
}

export interface IndexOptions {
  legacyItemToDefId?: Map<string, string>
  defToLegacyItemId?: Map<string, string>
}

export function buildIndex(pack: ContentPack, options: IndexOptions = {}): ContentPackIndex {
  const reagents = new Map(pack.reagents.map((item) => [item.id, item]))
  const containers = new Map(pack.containers.map((item) => [item.id, item]))
  const seals = new Map(pack.seals.map((item) => [item.id, item]))
  const equipment = new Map(pack.equipment.map((item) => [item.id, item]))
  const tools = new Map(pack.tools.map((item) => [item.id, item]))
  const consumables = new Map(pack.consumables.map((item) => [item.id, item]))
  const boxes = new Map(pack.consumableBoxes.map((item) => [item.id, item]))

  const legacyItemToDefId = options.legacyItemToDefId ?? new Map<string, string>()
  const defToLegacyItemId = options.defToLegacyItemId ?? new Map<string, string>()

  return {
    pack,
    reagents,
    containers,
    seals,
    equipment,
    tools,
    consumables,
    boxes,
    legacyItemToDefId,
    defToLegacyItemId,
  }
}

/**
 * 为试剂合成库存瓶容器定义（容量按瓶装量圆柱化）。
 * 内容包只写试剂、不写瓶时由索引构建自动补齐（US-07 只改配置即可用）；
 * 自定义试剂（data-formats 2.4）复用同一规则。
 */
/** 瓶身视觉档缩放（US-61）：只改 outer 绘制尺寸，内腔几何与 capacityUl 不变。 */
export function bottleSizeScale(size: BottleSize | undefined): number {
  if (size === 'small') return 0.78
  if (size === 'large') return 1.22
  return 1
}

export function bottleDefForReagent(reagent: ReagentDef): ContainerDef {
  const geometry = cylinderGeometry(reagent.bottleVolumeUl, 176, 2)
  const scale = bottleSizeScale(reagent.bottleSize)
  // outer 只驱动绘制包围盒；segments 仍按容量，守恒与液面不变（D-82）
  const base = stockBottleDims(reagent.bottleVolumeUl)
  const outer = {
    heightMm: base.heightMm * scale,
    baseDiameterMm: base.diameterMm * scale,
    neckDiameterMm: base.diameterMm * 0.32,
  }
  return {
    id: `bottle-${reagent.id}`,
    name: `${reagent.shortName}瓶`,
    shortName: `${reagent.shortName}瓶`,
    kind: 'stockBottle',
    visual: 'bottle',
    material: 'glass',
    capacityUl: reagent.bottleVolumeUl,
    recommendedFillRatio: [0, 1],
    defaultSealId: 'screw-cap',
    initialSealState: 'closed',
    singleUse: 'none',
    stock: true,
    reagentId: reagent.id,
    geometry: { ...geometry, outer },
  }
}

/**
 * 从内容包构建索引，并生成旧档兼容映射：
 * 试剂 id ↔ 库存瓶 id（`bottle-<试剂id>`，data-formats 2.4 迁移规则）。
 * 未显式提供库存瓶的试剂自动补齐（US-07）。
 * 其余 id 直通（resolveLegacyItemId / legacyItemIdForDef 未命中时回退原值） */
export function buildIndexWithLegacy(pack: ContentPack): ContentPackIndex {
  const stockIds = new Set(pack.containers.filter((item) => item.stock).map((item) => item.id))
  const synthesized = pack.reagents
    .filter((reagent) => !stockIds.has(`bottle-${reagent.id}`))
    .map(bottleDefForReagent)

  // 显式库存瓶：按试剂 bottleSize 缩放 outer（US-61、D-82；只影响绘制）
  const reagentById = new Map(pack.reagents.map((item) => [item.id, item]))
  const sized = pack.containers.map((container) => {
    if (!container.stock || !container.reagentId) return container
    const reagent = reagentById.get(container.reagentId)
    const scale = bottleSizeScale(reagent?.bottleSize)
    if (scale === 1 || !container.geometry.outer) return container
    const { outer } = container.geometry
    return {
      ...container,
      geometry: {
        ...container.geometry,
        outer: {
          heightMm: outer.heightMm * scale,
          baseDiameterMm: outer.baseDiameterMm * scale,
          neckDiameterMm: outer.neckDiameterMm,
        },
      },
    }
  })

  const full: ContentPack = synthesized.length > 0
    ? { ...pack, containers: [...sized, ...synthesized] }
    : { ...pack, containers: sized }

  const legacyItemToDefId = new Map<string, string>()
  const defToLegacyItemId = new Map<string, string>()
  for (const reagent of full.reagents) {
    const bottleId = `bottle-${reagent.id}`
    legacyItemToDefId.set(reagent.id, bottleId)
    defToLegacyItemId.set(bottleId, reagent.id)
  }
  return buildIndex(full, { legacyItemToDefId, defToLegacyItemId })
}

export function defById(index: ContentPackIndex, defId: string): AnyDef | undefined {
  return index.containers.get(defId)
    ?? index.equipment.get(defId)
    ?? index.reagents.get(defId)
    ?? index.tools.get(defId)
    ?? index.consumables.get(defId)
    ?? index.boxes.get(defId)
    ?? index.seals.get(defId)
}

export function resolveLegacyItemId(index: ContentPackIndex, itemId: string): string {
  return index.legacyItemToDefId.get(itemId) ?? itemId
}

export function legacyItemIdForDef(index: ContentPackIndex, defId: string): string {
  return index.defToLegacyItemId.get(defId) ?? defId
}

export function stockBottleForReagent(index: ContentPackIndex, reagentId: string): ContainerDef | undefined {
  for (const container of index.containers.values()) {
    if (container.stock && container.reagentId === reagentId) return container
  }
  return undefined
}

export type { ReagentDef, ContainerDef, SealDef, EquipmentDef, ToolDef, ConsumableDef }
