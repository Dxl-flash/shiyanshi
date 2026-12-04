import type { LabState } from '../types'
import type { ContentPackIndex } from '../domain/types'
import { ITEM_MAP } from '../data/items'
import { fitInSlot, slotLayouts } from '../domain/layout'
import { dockLayout, dockShelf, type DockKey } from './dock'
import { drawItem, itemBounds } from './drawItems'
import { itemSizePx } from './geometry'
import { drawSelection, roundedRect, type DrawContext, type DrawLayer } from './palette'

export type { DrawLayer }

export interface SceneOverlay {
  hoverSlot?: { deviceUid: string; slotId: string } | null
  hoverDock?: DockKey | null
  /** alpha < 1 表示确认倾倒后的短暂淡出连线；flow 表示沿连线流动的液滴。 */
  pour?: { sourceUid: string; targetUid: string; alpha?: number; flow?: boolean } | null
  /** 已选中的倾倒源（尚未点目标/弹框未关）：画布上给出「拿起」高亮反馈。 */
  pourSource?: string | null
  index?: ContentPackIndex
}

export function wasteRect(width: number, height: number): { x: number; y: number; w: number; h: number } {
  return { x: Math.max(20, width - 148), y: Math.max(20, height - 118), w: 118, h: 88 }
}

function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // 浅色台面径向渐变（visual-style §3）：不要用纯白，否则无色液体看不出液面
  const bg = ctx.createRadialGradient(w / 2, h * 0.48, 40, w / 2, h * 0.48, Math.max(w, h) * 0.72)
  bg.addColorStop(0, '#F4F6F9')
  bg.addColorStop(1, '#EAEEF3')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // 金属拉丝：每 3 px 一条极淡横线
  ctx.strokeStyle = 'rgba(205, 213, 223, 0.28)'
  ctx.lineWidth = 1
  for (let y = 0; y <= h; y += 3) {
    ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke()
  }

  ctx.strokeStyle = '#CDD5DF'
  ctx.lineWidth = 1.5
  ctx.strokeRect(10, 10, w - 20, h - 20)

  ctx.fillStyle = 'rgba(108, 120, 137, 0.75)'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('实验台面 · 拖入器材开始', 22, 32)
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
  ctx.fillStyle = 'rgba(214, 69, 69, 0.06)'
  ctx.strokeStyle = 'rgba(214, 69, 69, 0.55)'
  ctx.setLineDash([6, 5])
  ctx.lineWidth = 1.2
  roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8)
  ctx.fill()
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#D64545'
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('弃去区', rect.x + rect.w / 2, rect.y + rect.h / 2 + 4)
  ctx.restore()
}

/**
 * 容器在设备槽位内的显示框：自然尺寸放不下时等比缩小（fitInSlot，与领域落点同源）。
 * 返回 null = 不在槽内（或无索引），按自然尺寸处理。
 *
 * 槽内滑条语义（D-84）：fit 只按**定义尺寸**算（不含 displayScale），
 * 有效缩放 = fit.scale × displayScale；领域落点 x/y 不变，允许放大后视觉溢出槽位。
 */
function hostedFit(
  state: LabState,
  index: ContentPackIndex | undefined,
  instance: LabState['instances'][number],
): { x: number; y: number; w: number; h: number; scale: number } | null {
  if (!index || !instance.hostId || !instance.slotId) return null
  const device = state.instances.find((item) => item.uid === instance.hostId)
  const def = device?.defId ? index.equipment.get(device.defId) : undefined
  if (!device || !def) return null
  const layout = slotLayouts(device, def).find(({ slot }) => slot.id === instance.slotId)
  if (!layout) return null
  const natural = itemSizePx(instance.itemId)
  const ds = instance.displayScale ?? 1
  const fit = fitInSlot(layout.rect, natural)
  const scale = fit.scale * ds
  return { x: fit.x, y: fit.y, w: natural.w * scale, h: natural.h * scale, scale }
}

/** 显示包围盒：槽内容器用缩放后的框，其余用自然尺寸（位置取实例存储值）。 */
function instanceBounds(
  state: LabState,
  index: ContentPackIndex | undefined,
  instance: LabState['instances'][number],
): { x: number; y: number; w: number; h: number } {
  const fit = hostedFit(state, index, instance)
  if (fit) return fit
  const natural = itemBounds(instance)
  return { x: instance.x, y: instance.y, w: natural.w, h: natural.h }
}

function drawLabelTag(
  ctx: CanvasRenderingContext2D,
  instance: LabState['instances'][number],
  x: number,
  y: number,
  boundsW = itemBounds(instance).w,
) {
  const bounds = { w: boundsW }
  const text = instance.label!.slice(0, 10)
  ctx.save()
  ctx.font = '10px system-ui, sans-serif'
  const width = Math.min(96, Math.max(34, ctx.measureText(text).width + 12))
  const left = x + bounds.w / 2 - width / 2
  // 封口时盖子向上突出，标签再上移避免与盖重叠（TC-VIS-009）
  const top = y - 18 - (instance.capped ? 10 : 0)
  ctx.fillStyle = instance.labelColor ?? 'rgba(255, 255, 255, 0.95)'
  roundedRect(ctx, left, top, width, 17, 4)
  ctx.fill()
  ctx.strokeStyle = 'rgba(90, 110, 125, 0.55)'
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
  // 浅色台面上的取用点置物架（S4-01 浅色化补遗）
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
  ctx.strokeStyle = '#CDD5DF'
  ctx.lineWidth = 1
  roundedRect(ctx, shelf.x, shelf.y, shelf.w, shelf.h, 10)
  ctx.fill()
  ctx.stroke()

  for (const item of dockLayout(width, height)) {
    const active = hover === item.key
    ctx.fillStyle = active ? '#EAF1FE' : '#F6F8FA'
    roundedRect(ctx, item.x, item.y, item.w, item.h, 6)
    ctx.fill()
    if (active) {
      ctx.strokeStyle = '#2F6FED'
      ctx.lineWidth = 1.2
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(item.x, item.y)
    if (item.key === 'tip') {
      ctx.fillStyle = '#9AAAB8'; roundedRect(ctx, 5, 4, 68, 38, 4); ctx.fill()
      ctx.fillStyle = '#C9D2DC'; roundedRect(ctx, 8, 8, 62, 30, 3); ctx.fill()
      ctx.fillStyle = '#4A5563'
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 7; col += 1) {
          ctx.beginPath(); ctx.arc(15 + col * 8, 15 + row * 8, 2.1, 0, Math.PI * 2); ctx.fill()
        }
      }
    } else if (item.key === 'serological') {
      ctx.fillStyle = '#9AAAB8'; roundedRect(ctx, 6, 5, 74, 36, 4); ctx.fill()
      ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, 9, 8, 68, 30, 3); ctx.fill()
      for (let index = 0; index < 3; index += 1) {
        const x = 20 + index * 22
        ctx.fillStyle = '#6C7889'
        roundedRect(ctx, x, 11, 6, 24, 2); ctx.fill()
        ctx.beginPath(); ctx.arc(x + 3, 11, 5, 0, Math.PI * 2); ctx.fill()
      }
    } else if (item.key === 'syringe') {
      ctx.fillStyle = '#9AAAB8'; roundedRect(ctx, 4, 4, 56, 38, 5); ctx.fill()
      ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, 12, 10, 40, 18, 3); ctx.fill()
      ctx.fillStyle = '#6C7889'; roundedRect(ctx, 15, 12, 5, 14, 2); ctx.fill()
      ctx.fillStyle = '#4A5563'; roundedRect(ctx, 50, 18, 10, 3, 1); ctx.fill()
    } else {
      ctx.fillStyle = '#9AAAB8'; roundedRect(ctx, 5, 5, 58, 36, 4); ctx.fill()
      ctx.fillStyle = '#E4F4EC'; roundedRect(ctx, 8, 8, 52, 30, 3); ctx.fill()
      ctx.fillStyle = '#1E9C6B'
      for (let index = 0; index < 3; index += 1) {
        ctx.beginPath(); ctx.arc(18 + index * 16, 23, 5, 0, Math.PI * 2); ctx.fill()
      }
    }
    ctx.restore()
    ctx.fillStyle = active ? '#2F6FED' : '#4A5563'
    ctx.font = '10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(item.label, item.x + item.w / 2, item.y + item.h + 13)
  }
  ctx.restore()
}

function drawPourHint(
  ctx: CanvasRenderingContext2D,
  state: LabState,
  pour: { sourceUid: string; targetUid: string; alpha?: number; flow?: boolean },
  index?: ContentPackIndex,
  time = 0,
) {
  const source = state.instances.find((item) => item.uid === pour.sourceUid)
  const target = state.instances.find((item) => item.uid === pour.targetUid)
  if (!source || !target) return
  const from = instanceBounds(state, index, source)
  const to = instanceBounds(state, index, target)
  const p0 = { x: source.x + from.w / 2, y: source.y + from.h / 3 }
  const cp = { x: (source.x + target.x) / 2, y: Math.min(source.y, target.y) - 30 }
  const p1 = { x: target.x + to.w / 2, y: target.y + to.h / 3 }
  const pointAt = (t: number) => {
    const u = 1 - t
    return {
      x: u * u * p0.x + 2 * u * t * cp.x + t * t * p1.x,
      y: u * u * p0.y + 2 * u * t * cp.y + t * t * p1.y,
    }
  }

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, pour.alpha ?? 1))
  ctx.beginPath()
  ctx.moveTo(p0.x, p0.y)
  ctx.quadraticCurveTo(cp.x, cp.y, p1.x, p1.y)
  if (pour.flow) {
    // 确认倾倒后的液流：青蓝粗线 + 沿线滚动的液滴，约 2 秒内淡出（BR-24 相关的确认反馈）。
    ctx.strokeStyle = 'rgba(127, 227, 192, 0.95)'
    ctx.lineWidth = 4.5
    ctx.setLineDash([12, 7])
    ctx.lineDashOffset = -((time / 16) % 19)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = 'rgba(127, 227, 192, 0.95)'
    for (let i = 0; i < 5; i += 1) {
      const t = ((time / 500) + i / 5) % 1
      const point = pointAt(t)
      ctx.beginPath()
      ctx.arc(point.x, point.y, 2.4, 0, Math.PI * 2)
      ctx.fill()
    }
  } else {
    ctx.strokeStyle = 'rgba(127, 227, 192, 0.85)'
    ctx.lineWidth = 3
    ctx.stroke()
  }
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
    /** 层序回调：测试用（TC-RENDER-001），生产路径不传。 */
    onLayer?: (layer: DrawLayer) => void
  },
) {
  const { ctx, state, width, height, time, selectedUid, hoverUid, dragPreview, movePreview, index } = args
  const emit = args.onLayer ?? (() => {})
  ctx.clearRect(0, 0, width, height)
  emit('background')
  drawBackground(ctx, width, height)
  drawWaste(ctx, width, height)

  // 层序（visual-style §4）：设备 → 容器 → 标签 → 特效 → 提示；同层内按 y（远→近）
  const sorted = [...state.instances].sort((a, b) => {
    const da = ITEM_MAP[a.itemId]?.category === 'equipment' ? 0 : 1
    const db = ITEM_MAP[b.itemId]?.category === 'equipment' ? 0 : 1
    return da - db || a.y - b.y
  })

  const drawOne = (instance: typeof sorted[number], x: number, y: number, lift = false) => {
    const def = ITEM_MAP[instance.itemId]
    if (!def) return
    emit(def.category === 'equipment' ? 'equipment' : 'container')
    // 槽内容器：定义尺寸 fit + displayScale（D-84）；抬起拖动（lift）按自由物体，只套 displayScale。
    const ds = instance.displayScale ?? 1
    const fit = lift ? null : hostedFit(state, index, instance)
    if (fit) {
      ctx.save()
      ctx.translate(fit.x, fit.y)
      ctx.scale(fit.scale, fit.scale)
      drawItem({
        ctx, instance, x: 0, y: 0, time, lift, onLayer: emit,
        selected: selectedUid === instance.uid,
        hovered: hoverUid === instance.uid,
        runningDevice: isDeviceRunning(state, instance.uid, time),
      })
      ctx.restore()
      return
    }
    if (ds !== 1) {
      ctx.save()
      ctx.translate(x, y)
      ctx.scale(ds, ds)
      drawItem({
        ctx, instance, x: 0, y: 0, time, lift, onLayer: emit,
        selected: selectedUid === instance.uid,
        hovered: hoverUid === instance.uid,
        runningDevice: isDeviceRunning(state, instance.uid, time),
      })
      ctx.restore()
      return
    }
    drawItem({
      ctx, instance, x, y, time, lift, onLayer: emit,
      selected: selectedUid === instance.uid,
      hovered: hoverUid === instance.uid,
      runningDevice: isDeviceRunning(state, instance.uid, time),
    })
  }

  // ① 设备层：先画设备（台面）
  for (const instance of sorted) {
    if (ITEM_MAP[instance.itemId]?.category !== 'equipment') continue
    if (movePreview?.uid === instance.uid) continue
    drawOne(instance, instance.x, instance.y)
  }

  // ② 槽位轮廓：画在台面之上、容器之下——瓶子放上去会自然盖住一部分（S4-08 二次修订）；
  //    拖拽高亮仍属交互提示层，最后画
  if (index) {
    for (const instance of sorted) {
      if (ITEM_MAP[instance.itemId]?.category !== 'equipment') continue
      if (!instance.defId || !index.equipment.has(instance.defId)) continue
      const def = index.equipment.get(instance.defId)!
      const active = args.hoverSlot?.deviceUid === instance.uid
      if (active) continue
      for (const { rect } of slotLayouts(instance, def)) {
        ctx.save()
        ctx.strokeStyle = 'rgba(108, 120, 137, 0.35)'
        ctx.fillStyle = 'rgba(108, 120, 137, 0.05)'
        ctx.setLineDash([4, 4])
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 5)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }

  // ③ 容器层：瓶子画在台面与槽位轮廓之上（可与轮廓自然重叠）
  for (const instance of sorted) {
    if (ITEM_MAP[instance.itemId]?.category === 'equipment') continue
    if (movePreview?.uid === instance.uid) continue
    drawOne(instance, instance.x, instance.y)
  }

  // 被拖动的物体抬起并画在最上
  if (movePreview) {
    const moved = sorted.find((instance) => instance.uid === movePreview.uid)
    if (moved) drawOne(moved, movePreview.x, movePreview.y - 4, true)
  }

  // 标签层：所有贴纸在物体之后统一画
  emit('label')
  for (const instance of sorted) {
    if (!instance.label) continue
    const isMoved = movePreview?.uid === instance.uid
    const bounds = isMoved
      ? { x: movePreview!.x, y: movePreview!.y - 4, w: itemBounds(instance).w }
      : instanceBounds(state, index, instance)
    drawLabelTag(ctx, instance, bounds.x, bounds.y, bounds.w)
  }

  drawDock(ctx, width, height, args.hoverDock)

  // 交互提示层：槽位高亮、选中/悬停框、倾倒提示、拖拽预览
  emit('hint')
  if (index) {
    for (const instance of sorted) {
      if (ITEM_MAP[instance.itemId]?.category !== 'equipment') continue
      if (!instance.defId || !index.equipment.has(instance.defId)) continue
      if (args.hoverSlot?.deviceUid !== instance.uid) continue
      const def = index.equipment.get(instance.defId)!
      for (const { slot, rect } of slotLayouts(instance, def)) {
        const active = args.hoverSlot.slotId === slot.id
        if (!active) continue
        ctx.save()
        ctx.strokeStyle = '#2F6FED'
        ctx.fillStyle = 'rgba(47, 111, 237, 0.12)'
        ctx.lineWidth = 1.5
        roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 5)
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }
  for (const instance of sorted) {
    const isMoved = movePreview?.uid === instance.uid
    const bounds = isMoved
      ? { x: movePreview!.x, y: movePreview!.y - 4, ...itemBounds(instance) }
      : instanceBounds(state, index, instance)
    const selected = selectedUid === instance.uid
    const hovered = hoverUid === instance.uid
    // 倾倒源画「拿起」高亮（lifted 样式与普通选中区分——同框重画无视觉增量时也能看出变化）
    const pourSource = args.pourSource === instance.uid
    if (selected || hovered || pourSource) {
      drawSelection(ctx, bounds.x, bounds.y, bounds.w, bounds.h, selected || pourSource, hovered, pourSource)
    }
  }
  if (args.pour) drawPourHint(ctx, state, args.pour, index, time)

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

/**
 * 命中检测：按**绘制层序倒查**（后画的先查），保证「点到的就是看到的」。
 * 层序与 renderLab 一致：设备在下、容器在上，同层按 y（远→近）——
 * 数组倒序在「容器先入数组、设备后入数组」时会先查到被容器盖住的设备。
 */
export function hitTest(state: LabState, x: number, y: number, index?: ContentPackIndex): string | null {
  const drawOrder = [...state.instances].sort((a, b) => {
    const da = ITEM_MAP[a.itemId]?.category === 'equipment' ? 0 : 1
    const db = ITEM_MAP[b.itemId]?.category === 'equipment' ? 0 : 1
    return da - db || a.y - b.y
  })
  for (let i = drawOrder.length - 1; i >= 0; i -= 1) {
    const item = drawOrder[i]
    const def = ITEM_MAP[item.itemId]
    if (!def) continue
    const box = instanceBounds(state, index, item)
    if (x >= box.x - 4 && x <= box.x + box.w + 4 && y >= box.y - 4 && y <= box.y + box.h + 4) {
      return item.uid
    }
  }
  return null
}
