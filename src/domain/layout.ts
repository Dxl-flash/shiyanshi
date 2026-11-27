import type { ContainerDef, EquipmentDef, SlotDef } from './types'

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
  // 摇床加高（S4-08）：2×2 槽位行距容纳 125 mL 瓶（85 px）不重叠；
  // 宽度仍与 e2e 槽位坐标耦合，真实外形（540×720 mm）留待第 5 步内容包化。
  shaker: { w: 190, h: 160 },
  centrifuge: { w: 150, h: 100 },
  incubator: { w: 146, h: 148 },
  hood: { w: 168, h: 116 },
  microscope: { w: 96, h: 112 },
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

/** 设备内部槽位的屏幕矩形；按槽位数量自动排成 1、2 或 2×2 网格。 */
export function slotLayouts(device: Positioned, def: EquipmentDef): SlotLayout[] {
  const box = equipmentBox(def)
  const count = Math.max(1, def.slots.length)
  const cols = count === 1 ? 1 : 2
  const rows = Math.ceil(count / cols)
  const pad = 8
  const gap = 6
  const cellW = (box.w - pad * 2 - gap * (cols - 1)) / cols
  const cellH = (box.h - pad * 2 - gap * (rows - 1)) / rows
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
