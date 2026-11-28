import type { ContainerDef, EquipmentDef, SlotDef } from './types'
import {
  DISH_MM,
  SCALE,
  SHAKER_SCALE,
  TUBE_MM,
  WELLPLATE_MM,
  flaskDims,
  stockBottleDims,
} from './dimensions'

interface Positioned { x: number; y: number }

/**
 * 场景布局（第 3 步）：设备槽位的屏幕矩形与容器落点。
 *
 * 领域层的 LOAD_DEVICE 重放和界面命中检测共用这一份函数，
 * 保证「看到能放的位置」和「实际放进去的位置」一致。
 * 第 4 步重做拟真画面时只需要改这里的尺寸，不改命令与存档。
 */

export interface Box {
  x: number
  y: number
  w: number
  h: number
}

const EQUIPMENT_BOX: Record<string, { w: number; h: number }> = {
  // 摇床真实外形 540×720 mm × SHAKER_SCALE=0.55（真实毫米数据不变，仅显示缩小，用户裁定）。
  // 上部 330 px 为摇板区（含 2×2 真实 230 mm 槽位），底部 66 px 主机条（状态灯 + 面板读数）。
  shaker: { w: 540 * SHAKER_SCALE, h: 720 * SHAKER_SCALE },
  centrifuge: { w: 150, h: 100 },
  incubator: { w: 146, h: 148 },
  hood: { w: 168, h: 116 },
  microscope: { w: 96, h: 112 },
}

/**
 * 槽位区高度：设备框较高时（如摇床含底部主机条），槽位只在上部区域内排布。
 * 未列出的设备 = 整个框都是槽位区。
 */
const SLOT_AREA: Record<string, number> = {
  // 摇板区到 y=600 mm（槽位 y 120..590 mm）× SHAKER_SCALE = 330 px；主机条 396-330=66 px。
  shaker: 600 * SHAKER_SCALE,
}

/** 各设备的毫米→像素显示比例（摇床单独缩小，其余用全局 SCALE）。 */
const EQUIPMENT_SCALE: Record<string, number> = {
  shaker: SHAKER_SCALE,
}

const CONTAINER_SIZE: Record<string, { w: number; h: number }> = {
  flask: { w: 74, h: 96 },
  tube: { w: 34, h: 88 },
  dish: { w: 88, h: 30 },
  beaker: { w: 64, h: 76 },
  bottle: { w: 52, h: 88 },
  wellplate: { w: 98, h: 64 },
}

export function equipmentBox(def: EquipmentDef | undefined): { w: number; h: number } {
  if (!def) return { w: 150, h: 100 }
  return EQUIPMENT_BOX[def.visual] ?? { w: 150, h: 100 }
}

/**
 * 容器真实绘制尺寸（px）——槽内落点与画布绘制的**唯一公式**（第 6 步错位修复）。
 * 与 canvas itemSizePx 的容器分支保持同源：摇瓶/库存瓶用内容包 outer，
 * 管/皿/板/烧杯用与绘制一致的常量公式。
 */
export function containerSizePx(def: ContainerDef | undefined): { w: number; h: number } {
  if (!def) return { w: 80, h: 90 }
  const outer = def.geometry.outer
  switch (def.visual) {
    case 'flask': {
      if (outer) return { w: outer.baseDiameterMm * SCALE, h: outer.heightMm * SCALE }
      const dims = flaskDims(def.capacityUl)
      return { w: dims.baseMm * SCALE, h: dims.heightMm * SCALE }
    }
    case 'tube':
      return { w: TUBE_MM.diameter * SCALE, h: TUBE_MM.length * SCALE }
    case 'dish':
      return { w: DISH_MM.diameter * SCALE, h: (DISH_MM.diameter * 0.6 + DISH_MM.height) * SCALE }
    case 'wellplate':
      return { w: WELLPLATE_MM.width * SCALE, h: WELLPLATE_MM.depth * SCALE }
    case 'bottle': {
      if (outer) return { w: outer.baseDiameterMm * SCALE, h: outer.heightMm * SCALE }
      const dims = stockBottleDims(def.capacityUl)
      return { w: dims.diameterMm * SCALE, h: dims.heightMm * SCALE }
    }
    case 'beaker':
      return { w: 64, h: 76 }
    default:
      return CONTAINER_SIZE[def.visual] ?? { w: 80, h: 90 }
  }
}

export interface SlotFit {
  /** 缩放后（视觉）左上角 */
  x: number
  y: number
  /** 等比缩放系数（≤1；放得下时为 1） */
  scale: number
}

/**
 * 容器塞进槽位：自然尺寸放不下时等比缩小（用户裁定「进槽自动缩小」），并居中。
 * 领域落点与画布绘制都走这里，保证位置/包围盒一致。
 */
export function fitInSlot(rect: Box, size: { w: number; h: number }): SlotFit {
  const scale = Math.min(1, rect.w / size.w, rect.h / size.h)
  const w = size.w * scale
  const h = size.h * scale
  return {
    x: rect.x + (rect.w - w) / 2,
    y: rect.y + (rect.h - h) / 2,
    scale,
  }
}

export interface SlotLayout {
  slot: SlotDef
  rect: Box
}

/**
 * 设备内部槽位的屏幕矩形。
 * 设备框按真实比例（footprint × SCALE ≈ box）时直接用内容包毫米坐标（X5 设备定义驱动，
 * 第 5 步摇床落地 230 mm 槽位）；示意框设备回退为 1、2 或 2×2 自动网格。
 */
export function slotLayouts(device: Positioned, def: EquipmentDef): SlotLayout[] {
  const box = equipmentBox(def)
  const scale = EQUIPMENT_SCALE[def.visual] ?? SCALE
  const realScale =
    Math.abs(def.footprintMm.width * scale - box.w) < 1
    && Math.abs(def.footprintMm.depth * scale - box.h) < 1
  if (realScale) {
    return def.slots.map((slot) => ({
      slot,
      rect: {
        x: device.x + slot.xMm * scale,
        y: device.y + slot.yMm * scale,
        w: slot.widthMm * scale,
        h: slot.depthMm * scale,
      },
    }))
  }
  // 槽位只在槽位区内排布（摇床底部主机条不参与，S4-08 修订）
  const areaH = SLOT_AREA[def.visual] ?? box.h
  const count = Math.max(1, def.slots.length)
  const cols = count === 1 ? 1 : 2
  const rows = Math.ceil(count / cols)
  const pad = 8
  const gap = 6
  const cellW = (box.w - pad * 2 - gap * (cols - 1)) / cols
  const cellH = (areaH - pad * 2 - gap * (rows - 1)) / rows
  return def.slots.map((slot, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    return {
      slot,
      rect: {
        x: device.x + pad + col * (cellW + gap),
        y: device.y + pad + row * (cellH + gap),
        w: cellW,
        h: cellH,
      },
    }
  })
}

/**
 * 容器放进槽位后的左上角坐标：按真实绘制尺寸居中（放不下时 fitInSlot 等比缩小）。
 * 存档里记录的是缩放后的视觉左上角，画布直接用它绘制。
 */
export function containerPositionInSlot(
  layout: SlotLayout,
  containerDef: ContainerDef | undefined,
): { x: number; y: number } {
  const fit = fitInSlot(layout.rect, containerSizePx(containerDef))
  return { x: fit.x, y: fit.y }
}

export function slotAt(
  device: Positioned,
  def: EquipmentDef,
  x: number,
  y: number,
): SlotLayout | null {
  const layouts = slotLayouts(device, def)
  return layouts.find(({ rect }) => (
    x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
  )) ?? null
}

/** 落在设备范围内但不在槽位里时，取最近的槽位。 */
export function nearestSlot(
  device: Positioned,
  def: EquipmentDef,
  x: number,
  y: number,
): SlotLayout | null {
  const layouts = slotLayouts(device, def)
  if (layouts.length === 0) return null
  const box = equipmentBox(def)
  if (x < device.x - 10 || x > device.x + box.w + 10 || y < device.y - 10 || y > device.y + box.h + 10) {
    return null
  }
  let best = layouts[0]
  let bestDistance = Number.POSITIVE_INFINITY
  for (const layout of layouts) {
    const cx = layout.rect.x + layout.rect.w / 2
    const cy = layout.rect.y + layout.rect.h / 2
    const distance = (cx - x) ** 2 + (cy - y) ** 2
    if (distance < bestDistance) {
      best = layout
      bestDistance = distance
    }
  }
  return best
}
