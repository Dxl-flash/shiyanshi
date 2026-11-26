import type { LabState } from '../types'
import { ITEM_MAP } from '../data/items'
import { drawItem } from './drawItems'
import { roundedRect, type DrawContext } from './palette'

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

export function renderLab(
  args: DrawContext & {
    dragPreview?: { itemId: string; x: number; y: number }
    movePreview?: { uid: string; x: number; y: number }
  },
) {
  const { ctx, state, width, height, time, selectedUid, hoverUid, dragPreview, movePreview } = args
  ctx.clearRect(0, 0, width, height)
  drawBackground(ctx, width, height)

  const sorted = [...state.instances].sort((a, b) => {
    const da = ITEM_MAP[a.itemId]?.category === 'equipment' ? 0 : 1
    const db = ITEM_MAP[b.itemId]?.category === 'equipment' ? 0 : 1
    return da - db
  })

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
  }

  for (const instance of sorted) {
    if (movePreview?.uid === instance.uid) continue
    drawOne(instance, instance.x, instance.y)
  }

  if (movePreview) {
    const moved = sorted.find((instance) => instance.uid === movePreview.uid)
    if (moved) drawOne(moved, movePreview.x, movePreview.y)
  }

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
    const visual = def.visual
    let w = 80; let h = 90
    if (visual === 'flask') { w = 74; h = 96 }
    else if (visual === 'tube') { w = 34; h = 88 }
    else if (visual === 'dish') { w = 88; h = 30 }
    else if (visual === 'beaker') { w = 64; h = 76 }
    else if (visual === 'bottle') { w = 52; h = 88 }
    else if (visual === 'pipette') { w = 26; h = 108 }
    else if (visual === 'tipbox') { w = 68; h = 44 }
    else if (visual === 'wellplate') { w = 98; h = 64 }
    else if (visual === 'shaker') { w = 190; h = 108 }
    else if (visual === 'centrifuge') { w = 150; h = 100 }
    else if (visual === 'incubator') { w = 146; h = 148 }
    else if (visual === 'hood') { w = 168; h = 116 }
    else if (visual === 'microscope') { w = 96; h = 112 }
    if (x >= item.x - 4 && x <= item.x + w + 4 && y >= item.y - 4 && y <= item.y + h + 4) {
      return item.uid
    }
  }
  return null
}
