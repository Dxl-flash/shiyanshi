import type { LabState, ItemInstance } from '../types'
import { ITEM_MAP } from '../data/items'
import { mixHexColors, shadeHex } from '../domain/color'

/** 绘制用的颜色与尺寸辅助；颜色混合已迁到领域层（OKLab）。 */

export function liquidColor(instance: ItemInstance): string {
  const entries = instance.contents
    .map((part) => {
      const def = ITEM_MAP[part.reagentId]
      return def ? { color: def.color, weight: Math.max(0.01, part.volumeUl) } : null
    })
    .filter((entry): entry is { color: string; weight: number } => entry !== null)
  if (entries.length === 0) return '#cfe6f2'
  return mixHexColors(entries)
}

export function fillRatio(instance: ItemInstance): number {
  const def = ITEM_MAP[instance.itemId]
  const capacityUl = def?.capacityUl
  if (!capacityUl) return 0
  return Math.max(0, Math.min(1, instance.volumeUl / capacityUl))
}

export interface DrawContext {
  ctx: CanvasRenderingContext2D
  state: LabState
  selectedUid: string | null
  hoverUid: string | null
  time: number
  width: number
  height: number
}

export function roundedRect(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

export function glassGradient(ctx: CanvasRenderingContext2D, x: number, w: number) {
  const grad = ctx.createLinearGradient(x, 0, x + w, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0.42)')
  grad.addColorStop(0.18, 'rgba(255,255,255,0.08)')
  grad.addColorStop(0.5, 'rgba(255,255,255,0.02)')
  grad.addColorStop(0.82, 'rgba(255,255,255,0.1)')
  grad.addColorStop(1, 'rgba(255,255,255,0.35)')
  return grad
}

export function liquidGradient(ctx: CanvasRenderingContext2D, color: string, top: number, bottom: number) {
  const grad = ctx.createLinearGradient(0, top, 0, bottom)
  grad.addColorStop(0, color)
  grad.addColorStop(1, shadeHex(color, -26))
  return grad
}

export function shade(hex: string, amount: number): string {
  return shadeHex(hex, amount)
}

export function drawSelection(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, active: boolean) {
  if (!active) return
  ctx.save()
  ctx.strokeStyle = 'rgba(94, 196, 255, 0.95)'
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 4])
  roundedRect(ctx, x - 8, y - 8, w + 16, h + 16, 10)
  ctx.stroke()
  ctx.restore()
}
