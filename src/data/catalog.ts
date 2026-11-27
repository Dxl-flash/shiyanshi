import type { ContentPack, EquipmentDef } from '../domain/types'
import type { ItemDef, VisualKind } from '../types'
import { setItems } from './items'

/**
 * 内容包 → 界面器材目录（spec 4.3 器材库、X1 只改配置扩展）。
 *
 * 新增试剂/摇瓶只改 content-pack.json 后，这里自动派生出库卡片与绘制元数据。
 * 库存瓶不生成卡片（试剂以 reagent 卡片出现，放置时经旧 id 映射到库存瓶）。
 */

/** 各视觉类型的默认绘制色（沿用 v0.1 色板；试剂颜色来自内容包）。 */
const VISUAL_COLORS: Record<string, string> = {
  flask: '#b9d9e8',
  tube: '#d6e6f0',
  dish: '#cfe3ee',
  beaker: '#c3d9e6',
  wellplate: '#dbe6f0',
  bottle: '#9fb8c8',
  shaker: '#7d8f9e',
  centrifuge: '#8797a6',
  incubator: '#93a3b1',
  hood: '#9fb0bd',
  microscope: '#8595a4',
  pipette: '#8fa6b8',
  tipbox: '#a9c0d0',
}

function capacityDisplay(capacityUl: number): { capacity: number; unit: string } {
  if (capacityUl >= 1000) return { capacity: capacityUl / 1000, unit: 'mL' }
  return { capacity: capacityUl, unit: 'μL' }
}

function equipmentItemDef(def: EquipmentDef): ItemDef {
  // 旧场景道具 pipette-1000 / tipbox 保持 consumable 分类：
  // 影响绘制层序与槽位虚线（V-10 基线），库卡片按 visual 过滤本就不显示它们。
  const legacyProp = def.visual === 'pipette' || def.visual === 'tipbox'
  return {
    id: def.id,
    name: def.name,
    shortName: def.shortName,
    category: legacyProp ? 'consumable' : 'equipment',
    visual: def.visual as VisualKind,
    color: VISUAL_COLORS[def.visual] ?? '#8797a6',
    params: def.params.map((param) => ({ ...param })),
    actions: [],
    desc: def.name,
  }
}

export function buildItemDefs(pack: ContentPack): ItemDef[] {
  const items: ItemDef[] = []

  for (const reagent of pack.reagents) {
    items.push({
      id: reagent.id,
      name: reagent.name,
      shortName: reagent.shortName,
      category: 'reagent',
      visual: 'bottle',
      color: reagent.color,
      unit: 'mL',
      defaultVolume: reagent.bottleVolumeUl / 1000,
      actions: [],
      desc: reagent.desc ?? reagent.name,
      source: reagent.source,
    })
  }

  for (const container of pack.containers) {
    if (container.stock) continue
    const { capacity, unit } = capacityDisplay(container.capacityUl)
    items.push({
      id: container.id,
      name: container.name,
      shortName: container.shortName,
      category: 'consumable',
      visual: container.visual as VisualKind,
      color: VISUAL_COLORS[container.visual] ?? '#b9d9e8',
      capacity,
      capacityUl: container.capacityUl,
      unit,
      actions: [],
      desc: container.name,
    })
  }

  for (const equipment of pack.equipment) {
    items.push(equipmentItemDef(equipment))
  }

  return items
}

/** 用内容包刷新界面目录（启动加载与测试初始化共用）。 */
export function applyCatalog(pack: ContentPack): void {
  setItems(buildItemDefs(pack))
}
