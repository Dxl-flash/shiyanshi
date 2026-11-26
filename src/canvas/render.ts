import type { LabState } from '../types'
import type { ContentPackIndex } from '../domain/types'
import { ITEM_MAP } from '../data/items'
import { slotLayouts } from '../domain/layout'
import { dockLayout, dockShelf, type DockKey } from './dock'
import { drawItem, itemBounds } from './drawItems'
import { roundedRect, type DrawContext } from './palette'

export interface SceneOverlay {
  hoverSlot?: { deviceUid: string; slotId: string } | null
  hoverDock?: DockKey | null
  pour?: { sourceUid: string; targetUid: string } | null
  index?: ContentPackIndex
}

export function wasteRect(width: number, height: number): { x: number; y: number; w: number; h: number } {
  return { x: Math.max(20, width - 148), y: Math.max(20, height - 118), w: 118, h: 88 }
}

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#16242e')
  bg.addColorStop(1, '#101c24')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  ctx.strokeStyle = 'rgba(150, 190, 215, 0.055)'
  ctx.lineWidth = 1
  for (let x = 0; x <= w; x += 28) {
    ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke()
  }
  for (let y = 0; y <= h; y += 28) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(160, 205, 230, 0.11)'
  ctx.lineWidth = 2
  ctx.strokeRect(14, 14, w - 28, h - 28)

  ctx.fillStyle = 'rgba(180, 215, 235, 0.28)'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('实验台面 · 拖入器材开始', 26, 36)
}

function isDeviceRunning(state: LabState, uid: string, _time: number): boolean {
  const instance = state.instances.find((i) => i.uid === uid)
  if (!instance) return false
  const def = ITEM_MAP[instance.itemId]
  if (!def || def.category !== 'equipment') return false

  // 新命令的 START_DEVICE / STOP_DEVICE 已经把运行状态写进领域层，
  // 视图实例上直接带 running；旧设备按钮（第 2 步兼容动作）仍按动作回看。
  if (instance.running) return true

  const lastRelevant = [...state.actions.slice(0, state.cursor)].reverse().find(
    (a) => ('targetUid' in a && a.targetUid === uid)
      || ('payload' in a && typeof a.payload === 'object' && a.payload !== null && 'containerUid' in a.payload && a.payload.containerUid === uid),
  )
  return Boolean(
    lastRelevant
      && (lastRelevant.type === 'SHAKE' || lastRelevant.type === 'CENTRIFUGE' || lastRelevant.type === 'INCUBATE'),
  )
}

function drawWaste(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const rect = wasteRect(width, height)
  ctx.save()
  ctx.fillStyle = 'rgba(214, 120, 120, 0.06)'
  ctx.strokeStyle = 'rgba(214, 120, 120, 0.42)'
  ctx.setLineDash([6, 5])
  ctx.lineWidth = 1.2
  roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8)
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = 'rgba(235, 160, 160, 0.72)'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('弃去区', rect.x + rect.w / 2, rect.y + rect.h / 2 + 4)
  ctx.restore()
}

function drawLabelTag(ctx: CanvasRenderingContext2D, instance: LabState['instances'][number], x: number, y: number) {
  const bounds = itemBounds(instance)
  const text = instance.label!.slice(0, 10)
  ctx.save()
  ctx.font = '10px system-ui, sans-serif'
  const width = Math.min(96, Math.max(34, ctx.measureText(text).width + 12))
  const left = x + bounds.w / 2 - width / 2
  const top = y - 18
  ctx.fillStyle = instance.labelColor ?? 'rgba(246, 250, 252, 0.92)'
  roundedRect(ctx, left, top, width, 17, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(90, 110, 125, 0.45)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#253039'
  ctx.textAlign = 'center'
  ctx.fillText(text, left + width / 2, top + 12)
  ctx.restore()
}

function drawDock(ctx: CanvasRenderingContext2D, width: number, height: number, hover: DockKey | null | undefined) {
  const shelf = dockShelf(width, height)
  if (shelf.w <= 0) return
  ctx.save()
  ctx.fillStyle = 'rgba(20, 38, 48, 0.72)'
  ctx.strokeStyle = 'rgba(140, 185, 210, 0.22)'
  ctx.lineWidth = 1
  roundedRect(ctx, shelf.x, shelf.y, shelf.w, shelf.h, 10)
  ctx.fill()
  ctx.stroke()

  for (const item of dockLayout(width, height)) {
    const active = hover === item.key
    ctx.fillStyle = active ? 'rgba(94, 196, 255, 0.12)' : 'rgba(255,255,255,0.025)'
    roundedRect(ctx, item.x, item.y, item.w, item.h, 6)
    ctx.fill()
    if (active) {
      ctx.strokeStyle = 'rgba(94, 196, 255, 0.7)'
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(item.x, item.y)
    if (item.key === 'tip') {
      ctx.fillStyle = '#5b7589'; roundedRect(ctx, 5, 4, 68, 38, 4); ctx.fill()
      ctx.fillStyle = '#3f5668'; roundedRect(ctx, 8, 8, 62, 30, 3); ctx.fill()
      ctx.fillStyle = '#d6e7f0'
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 7; col += 1) {
          ctx.beginPath(); ctx.arc(15 + col * 8, 15 + row * 8, 2.1, 0, Math.PI * 2); ctx.fill()
        }
      }
    } else if (item.key === 'serological') {
      ctx.fillStyle = '#536d80'; roundedRect(ctx, 6, 5, 74, 36, 4); ctx.fill()
      ctx.fillStyle = '#2f4553'; roundedRect(ctx, 9, 8, 68, 30, 3); ctx.fill()
      for (let index = 0; index < 3; index += 1) {
        const x = 20 + index * 22
        ctx.fillStyle = 'rgba(210, 232, 246, .55)'
        roundedRect(ctx, x, 11, 6, 24, 2); ctx.fill()
        ctx.beginPath(); ctx.arc(x + 3, 11, 5, 0, Math.PI * 2); ctx.fill()
      }
    } else if (item.key === 'syringe') {
      ctx.fillStyle = '#394f5e'; roundedRect(ctx, 4, 4, 56, 38, 5); ctx.fill()
      ctx.fillStyle = 'rgba(210, 232, 246, .28)'; roundedRect(ctx, 12, 10, 40, 18, 3); ctx.fill()
      ctx.fillStyle = '#cfdfe9'; roundedRect(ctx, 15, 12, 5, 14, 2); ctx.fill()
      ctx.fillStyle = 'rgba(210, 232, 246, .8)'; roundedRect(ctx, 50, 18, 10, 3, 1); ctx.fill()
    } else {
      ctx.fillStyle = '#5a7a68'; roundedRect(ctx, 5, 5, 58, 36, 4); ctx.fill()
      ctx.fillStyle = '#35513f'; roundedRect(ctx, 8, 8, 52, 30, 3); ctx.fill()
      ctx.fillStyle = 'rgba(127, 227, 192, .6)'
      for (let index = 0; index < 3; index += 1) {
        ctx.beginPath(); ctx.arc(18 + index * 16, 23, 5, 0, Math.PI * 2); ctx.fill()
      }
    }
    ctx.restore()
    ctx.fillStyle = active ? '#dff1ff' : 'rgba(200, 225, 240, 0.68)'
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(item.label, item.x + item.w / 2, item.y + item.h + 13)
  }
  ctx.restore()
}

function drawPourHint(
  ctx: CanvasRenderingContext2D,
  state: LabState,
  pour: { sourceUid: string; targetUid: string },
) {
  const source = state.instances.find((item) => item.uid === pour.sourceUid)
  const target = state.instances.find((item) => item.uid === pour.targetUid)
  if (!source || !target) return
  const from = itemBounds(source)
  const to = itemBounds(target)
  ctx.save()
  ctx.strokeStyle = 'rgba(127, 227, 192, 0.85)'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.moveTo(source.x + from.w / 2, source.y + from.h / 3)
  ctx.quadraticCurveTo(
    (source.x + target.x) / 2,
    Math.min(source.y, target.y) - 30,
    target.x + to.w / 2,
    target.y + to.h / 3,
  )
  ctx.stroke()
  ctx.strokeStyle = 'rgba(127, 227, 192, 0.9)'
  ctx.lineWidth = 2
  ctx.setLineDash([5, 4])
  roundedRect(ctx, target.x - 6, target.y - 6, to.w + 12, to.h + 12, 8)
  ctx.stroke()
  ctx.restore()
}

export function renderLab(
  args: DrawContext & SceneOverlay & {
    dragPreview?: { itemId: string; x: number; y: number }
    movePreview?: { uid: string; x: number; y: number }
  },
) {
  const { ctx, state, width, height, time, selectedUid, hoverUid, dragPreview, movePreview, index } = args
  ctx.clearRect(0, 0, width, height)
  drawBackground(ctx, width, height)
  drawWaste(ctx, width, height)

  const sorted = [...state.instances].sort((a, b) => {
    const da = ITEM_MAP[a.itemId]?.category === 'equipment' ? 0 : 1
    const db = ITEM_MAP[b.itemId]?.category === 'equipment' ? 0 : 1
    return da - db
  })

  if (index) {
    for (const instance of state.instances) {
      if (!instance.defId || !index.equipment.has(instance.defId)) continue
      const def = index.equipment.get(instance.defId)!
      for (const { slot, rect } of slotLayouts(instance, def)) {
        const active = args.hoverSlot?.deviceUid === instance.uid && args.hoverSlot.slotId === slot.id
        ctx.save()
        ctx.strokeStyle = active ? 'rgba(127, 227, 192, 0.95)' : 'rgba(160, 200, 220, 0.28)'
        ctx.fillStyle = active ? 'rgba(127, 227, 192, 0.16)' : 'rgba(160, 200, 220, 0.04)'
        ctx.setLineDash(active ? [] : [4, 4])
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 5)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  const drawOne = (instance: typeof sorted[number], x: number, y: number) => {
    const def = ITEM_MAP[instance.itemId]
    if (!def) return
    drawItem({
      ctx, instance, x, y,
      selected: selectedUid === instance.uid,
      hovered: hoverUid === instance.uid,
      time,
      runningDevice: isDeviceRunning(state, instance.uid, time),
    })
    if (instance.label) drawLabelTag(ctx, instance, x, y)
  }

  for (const instance of sorted) {
    if (movePreview?.uid === instance.uid) continue
    drawOne(instance, instance.x, instance.y)
  }

  if (movePreview) {
    const moved = sorted.find((instance) => instance.uid === movePreview.uid)
    if (moved) drawOne(moved, movePreview.x, movePreview.y)
  }

  drawDock(ctx, width, height, args.hoverDock)
  if (args.pour) drawPourHint(ctx, state, args.pour)

  if (dragPreview) {
    const def = ITEM_MAP[dragPreview.itemId]
    if (def) {
      ctx.save()
      ctx.globalAlpha = 0.6
      drawItem({
        ctx,
        instance: {
          uid: 'preview', itemId: dragPreview.itemId, x: dragPreview.x, y: dragPreview.y,
          volumeUl: 0, contents: [], capped: false, params: {}, hostId: null,
        },
        x: dragPreview.x, y: dragPreview.y,
        selected: false, hovered: false, time, runningDevice: false,
      })
      ctx.restore()
      ctx.save()
      ctx.strokeStyle = 'rgba(120, 205, 255, 0.7)'
      ctx.setLineDash([4, 4])
      ctx.lineWidth = 1
      roundedRect(ctx, dragPreview.x - 6, dragPreview.y - 6, 90, 90, 6)
      ctx.stroke()
      ctx.restore()
    }
  }
}

export function hitTest(state: LabState, x: number, y: number): string | null {
  for (let i = state.instances.length - 1; i >= 0; i -= 1) {
    const item = state.instances[i]
    const def = ITEM_MAP[item.itemId]
    if (!def) continue
    const { w, h } = itemBounds(item)
    if (x >= item.x - 4 && x <= item.x + w + 4 && y >= item.y - 4 && y <= item.y + h + 4) {
      return item.uid
    }
  }
  return null
}
