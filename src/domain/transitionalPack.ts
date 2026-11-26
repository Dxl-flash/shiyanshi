import { ITEMS } from '../data/items'
import type { ItemDef } from '../types'
import { cylinderGeometry } from './geometry'
import type {
  ConsumableBoxDef,
  ConsumableDef,
  ContainerDef,
  ContentPack,
  ContentPackIndex,
  EquipmentDef,
  ParamDef,
  ReagentDef,
  SealDef,
  SlotDef,
  ToolDef,
} from './types'
import { buildIndex } from './contentPack'

/**
 * 第 2 步的过渡内容包（D-69）。
 *
 * 旧 v0.1 的 20 个条目全部保留；旧数据没有的几何、封口等用保守默认值补齐。
 * 第 5 步会换成正式的首版内容包。它只在领域层使用，旧界面仍用 ITEM_MAP 绘制。
 */

const ALL_CONTAINER_KINDS = ['flask', 'tube', 'dish', 'wellplate', 'beaker', 'stockBottle']

const SEALS: SealDef[] = [
  { id: 'screw-cap', name: '螺旋盖', visual: 'screwCap', singleUse: false },
  { id: 'silicone-stopper', name: '硅胶塞', visual: 'siliconeStopper', singleUse: false },
  { id: 'vent-membrane', name: '透气膜', visual: 'ventMembrane', singleUse: true },
  { id: 'sealing-film', name: '封口膜', visual: 'sealingFilm', singleUse: true },
  { id: 'aluminum-foil', name: '铝箔', visual: 'aluminumFoil', singleUse: true },
]

const REAGENTS: ReagentDef[] = ITEMS
  .filter((item) => item.category === 'reagent')
  .map((item) => ({
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    color: item.color,
    appearance: 'clear',
    bottleVolumeUl: (item.defaultVolume ?? 100) * 1000,
    source: 'builtin',
    desc: item.desc,
  }))

const CONTAINER_HEIGHT_MM: Record<string, number> = {
  flask: 140,
  tube: 100,
  dish: 15,
  wellplate: 10,
  beaker: 80,
  stockBottle: 176,
}

const CONTAINER_KIND: Record<string, ContainerDef['kind']> = {
  flask: 'flask',
  tube: 'tube',
  dish: 'dish',
  wellplate: 'wellplate',
  beaker: 'beaker',
  bottle: 'stockBottle',
}

function recommendedRatio(kind: ContainerDef['kind']): [number, number] {
  if (kind === 'stockBottle') return [0, 1]
  if (kind === 'wellplate') return [0, 1]
  if (kind === 'dish') return [0.05, 0.1]
  if (kind === 'beaker') return [0.1, 0.5]
  if (kind === 'tube') return [0.1, 0.8]
  return [0.1, 0.2]
}

function capacityOf(item: ItemDef): number | null {
  if (item.capacity === undefined) return null
  return item.unit === 'μL' ? item.capacity : item.capacity * 1000
}

function containerFromItem(item: ItemDef): ContainerDef | null {
  const capacityUl = capacityOf(item)
  if (capacityUl === null) return null
  const kind = CONTAINER_KIND[item.visual]
  if (!kind) return null
  const heightMm = CONTAINER_HEIGHT_MM[kind] ?? 100
  return {
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    kind,
    visual: item.visual,
    material: item.visual === 'bottle' ? 'glass' : 'plastic',
    capacityUl,
    recommendedFillRatio: recommendedRatio(kind),
    defaultSealId: 'screw-cap',
    initialSealState: 'open',
    singleUse: kind === 'tube' || kind === 'dish' ? 'container' : 'none',
    stock: false,
    geometry: cylinderGeometry(capacityUl, heightMm, item.visual === 'bottle' ? 2 : 1),
  }
}

function stockBottleFromReagent(reagent: ReagentDef): ContainerDef {
  const capacityUl = reagent.bottleVolumeUl
  return {
    id: `bottle-${reagent.id}`,
    name: `${reagent.shortName}瓶`,
    shortName: `${reagent.shortName}瓶`,
    kind: 'stockBottle',
    visual: 'bottle',
    material: 'glass',
    capacityUl,
    recommendedFillRatio: [0, 1],
    defaultSealId: 'screw-cap',
    initialSealState: 'open',
    singleUse: 'none',
    stock: true,
    reagentId: reagent.id,
    geometry: cylinderGeometry(capacityUl, 176, 2),
  }
}

function paramsFromItem(item: ItemDef): ParamDef[] {
  if (item.params && item.params.length > 0) {
    return item.params.map((param) => ({ ...param }))
  }
  return [{ key: 'power', label: '电源', min: 0, max: 1, step: 1, unit: '档', default: 0 }]
}

function slot(id: string, xMm: number, yMm: number, widthMm = 230, depthMm = 230): SlotDef {
  return { id, xMm, yMm, widthMm, depthMm, accepts: ALL_CONTAINER_KINDS }
}

function equipmentFromItem(item: ItemDef): EquipmentDef {
  if (item.id === 'shaker') {
    return {
      id: item.id,
      name: item.name,
      shortName: item.shortName,
      visual: item.visual,
      footprintMm: { width: 540, depth: 720 },
      heightMm: 525,
      slots: [slot('1', 0, 0), slot('2', 246, 0), slot('3', 0, 246), slot('4', 246, 246)],
      params: paramsFromItem(item),
    }
  }
  if (item.id === 'centrifuge') {
    return {
      id: item.id,
      name: item.name,
      shortName: item.shortName,
      visual: item.visual,
      footprintMm: { width: 420, depth: 520 },
      heightMm: 400,
      slots: [slot('1', 0, 0, 180, 180), slot('2', 200, 0, 180, 180), slot('3', 0, 200, 180, 180), slot('4', 200, 200, 180, 180)],
      params: paramsFromItem(item),
    }
  }
  return {
    id: item.id,
    name: item.name,
    shortName: item.shortName,
    visual: item.visual,
    footprintMm: { width: 600, depth: 600 },
    heightMm: item.visual === 'incubator' ? 800 : 300,
    slots: [slot('1', 0, 0, 300, 300)],
    params: paramsFromItem(item),
  }
}

const containers: ContainerDef[] = []
const equipment: EquipmentDef[] = []
const legacyItemToDefId = new Map<string, string>()
const defToLegacyItemId = new Map<string, string>()

for (const item of ITEMS) {
  if (item.category === 'reagent') {
    const defId = `bottle-${item.id}`
    legacyItemToDefId.set(item.id, defId)
    defToLegacyItemId.set(defId, item.id)
    continue
  }

  const container = containerFromItem(item)
  if (container) {
    containers.push(container)
    legacyItemToDefId.set(item.id, container.id)
    defToLegacyItemId.set(container.id, item.id)
    continue
  }

  if (item.category === 'equipment' || item.visual === 'pipette' || item.visual === 'tipbox') {
    const def = equipmentFromItem(item)
    equipment.push(def)
    legacyItemToDefId.set(item.id, def.id)
    defToLegacyItemId.set(def.id, item.id)
  }
}

for (const reagent of REAGENTS) {
  containers.push(stockBottleFromReagent(reagent))
}

const TOOLS: ToolDef[] = [
  { id: 'pipette-p20', name: '2–20 μL 移液枪', shortName: 'P20', kind: 'pipette', rangeUl: [2, 20], requiresTipId: 'tip-20', bodySingleUse: false },
  { id: 'pipette-p200', name: '20–200 μL 移液枪', shortName: 'P200', kind: 'pipette', rangeUl: [20, 200], requiresTipId: 'tip-200', bodySingleUse: false },
  { id: 'pipette-p1000', name: '100–1000 μL 移液枪', shortName: 'P1000', kind: 'pipette', rangeUl: [100, 1000], requiresTipId: 'tip-1000', bodySingleUse: false },
  { id: 'serological-pipette', name: '一次性移液管', shortName: '移液管', kind: 'serologicalPipette', rangeUl: [100, 10000], defaultUl: 1000, bodySingleUse: true },
  { id: 'syringe', name: '一次性注射器', shortName: '注射器', kind: 'syringe', rangeUl: [1000, 10000], defaultUl: 1000, bodySingleUse: true },
]

const CONSUMABLES: ConsumableDef[] = [
  { id: 'tip-20', name: '20 μL 枪头', kind: 'pipetteTip', singleUse: 'tool' },
  { id: 'tip-200', name: '200 μL 枪头', kind: 'pipetteTip', singleUse: 'tool' },
  { id: 'tip-1000', name: '1000 μL 枪头', kind: 'pipetteTip', singleUse: 'tool' },
  { id: 'filter-025', name: '针头式滤器', kind: 'filter', singleUse: 'tool' },
]

const CONSUMABLE_BOXES: ConsumableBoxDef[] = [
  { id: 'tip-box-20', name: '20 μL 枪头盒', providesId: 'tip-20', providesKind: 'consumable', visual: 'tipbox' },
  { id: 'tip-box-200', name: '200 μL 枪头盒', providesId: 'tip-200', providesKind: 'consumable', visual: 'tipbox' },
  { id: 'tip-box-1000', name: '1000 μL 枪头盒', providesId: 'tip-1000', providesKind: 'consumable', visual: 'tipbox' },
  { id: 'pipette-box', name: '移液管盒', providesId: 'serological-pipette', providesKind: 'tool', visual: 'pipetteBox' },
  { id: 'filter-box', name: '滤器盒', providesId: 'filter-025', providesKind: 'consumable', visual: 'filterBox' },
]

export const TRANSITIONAL_PACK: ContentPack = {
  formatVersion: 1,
  packId: 'legacy-v0.1',
  packVersion: '0.1.0',
  name: 'v0.1 过渡内容包（第 2 步）',
  reagents: REAGENTS,
  containers,
  seals: SEALS,
  equipment,
  tools: TOOLS,
  consumables: CONSUMABLES,
  consumableBoxes: CONSUMABLE_BOXES,
}

export const TRANSITIONAL_INDEX: ContentPackIndex = buildIndex(TRANSITIONAL_PACK, {
  legacyItemToDefId,
  defToLegacyItemId,
})
