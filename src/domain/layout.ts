import type { ContainerDef, EquipmentDef, SlotDef } from './types'
import { SCALE } from './dimensions'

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
  // 摇床真实外形 540×720 mm × SCALE=0.75（equipment-dimensions §3，第 5 步落地）。
  // 上部 450 px 为摇板区（含 2×2 真实 230 mm 槽位），底部 90 px 主机条（状态灯 + 面板读数）。
  shaker: { w: 540 * SCALE, h: 720 * SCALE },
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
  // 摇板区到 y=600 mm（槽位 y 120..590 mm）× SCALE = 450 px；主机条 540-450=90 px。
  shaker: 600 * SCALE,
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

export function containerBox(def: ContainerDef | undefined): { w: number; h: number } {
  if (!def) return { w: 80, h: 90 }
  return CONTAINER_SIZE[def.visual] ?? { w: 80, h: 90 }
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
  const realScale =
    Math.abs(def.footprintMm.width * SCALE - box.w) < 1
    && Math.abs(def.footprintMm.depth * SCALE - box.h) < 1
  if (realScale) {
    return def.slots.map((slot) => ({
      slot,
      rect: {
        x: device.x + slot.xMm * SCALE,
        y: device.y + slot.yMm * SCALE,
        w: slot.widthMm * SCALE,
        h: slot.depthMm * SCALE,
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

/** 容器放进槽位后的左上角坐标：容器在槽位里居中。 */
export function containerPositionInSlot(
  layout: SlotLayout,
  containerDef: ContainerDef | undefined,
): { x: number; y: number } {
  const size = containerBox(containerDef)
  return {
    x: layout.rect.x + (layout.rect.w - size.w) / 2,
    y: layout.rect.y + (layout.rect.h - size.h) / 2,
  }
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
