import type { LabState, ItemInstance } from '../types'
import { ITEM_MAP } from '../data/items'
import { mixHexColors, shadeHex } from '../domain/color'

/** 绘制用的颜色与尺寸辅助；颜色混合已迁到领域层（OKLab）。 */

export function liquidColor(instance: ItemInstance): string {
  // 只混 volumeUl>0 的组分；空 contents → 中性色（库存瓶绘制走 def.color，不经此函数）
  const entries = instance.contents
    .map((part) => {
      if (part.volumeUl <= 0) return null
      const def = ITEM_MAP[part.reagentId]
      return def ? { color: def.color, weight: part.volumeUl } : null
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

/** 绘制层（visual-style §4），供测试断言顺序（TC-RENDER-001）。 */
export type DrawLayer =
  | 'background' | 'equipment' | 'container' | 'liquid'
  | 'highlight' | 'label' | 'effect' | 'hint'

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

/** 统一主光源阴影（visual-style §2：左上方，偏移 (+6,+10)，模糊 8，透明度 0.12）。 */
export function applyShadow(ctx: CanvasRenderingContext2D, lift = 0) {
  ctx.shadowColor = `rgba(16, 24, 40, ${0.12 + lift * 0.04})`
  ctx.shadowBlur = 8 + lift * 4
  ctx.shadowOffsetX = 6
  ctx.shadowOffsetY = 10 + lift * 2
}

export function clearShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 0
}

/**
 * 选中：蓝色虚线框 + 柔和外发光；悬停：描边加深，不加发光（visual-style §2）。
 * lifted（倾倒「拿起」源）：青蓝加粗 + 更强发光——与普通选中框区分，
 * 否则 selectedUid 已是该容器时点击前后画布无任何视觉变化（用户实测「无反馈」）。
 */
export function drawSelection(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  selected: boolean, hovered = false, lifted = false,
) {
  if (!selected && !hovered) return
  ctx.save()
  if (selected) {
    ctx.shadowColor = lifted ? 'rgba(56, 189, 248, 0.55)' : 'rgba(47, 111, 237, 0.35)'
    ctx.shadowBlur = lifted ? 16 : 10
    ctx.strokeStyle = lifted ? '#38BDF8' : '#2F6FED'
  } else {
    ctx.strokeStyle = 'rgba(47, 111, 237, 0.55)'
  }
  ctx.lineWidth = lifted && selected ? 2 : 1.5
  ctx.setLineDash([5, 4])
  roundedRect(ctx, x - 8, y - 8, w + 16, h + 16, 10)
  ctx.stroke()
  ctx.restore()
}
