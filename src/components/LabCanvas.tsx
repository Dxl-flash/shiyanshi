import { useEffect, useRef, useState } from 'react'
import type { LabState } from '../types'
import type { ContentPackIndex } from '../domain/types'
import { ITEM_MAP } from '../data/items'
import { hitTest, renderLab, wasteRect } from '../canvas/render'
import { dockHit, type DockKey } from '../canvas/dock'
import { equipmentBox, nearestSlot } from '../domain/layout'
import { recordingFlag } from '../recorder/recordingFlag'
import {
  currentHeld,
  finishPour,
  updatePour,
  type Session,
} from '../interaction/toolSession'

interface Props {
  state: LabState
  index: ContentPackIndex
  session: Session
  selectedUid: string | null
  readOnly: boolean
  onSelect: (uid: string | null) => void
  onDropItem: (itemId: string, x: number, y: number) => void
  onMoveItem: (uid: string, x: number, y: number) => void
  onLoadDevice: (deviceUid: string, containerUid: string, slotId: string) => void
  onUnloadDevice: (deviceUid: string, containerUid: string, slotId: string) => void
  onAspirate: (uid: string) => void
  onDispense: (uid: string) => void
  onDispenseWaste: () => void
  onDiscardTool: () => void
  onDock: (key: DockKey) => void
  onPickPour: (uid: string) => void
  onPour: (sourceUid: string, targetUid: string, volumeUl: number) => void
  onRequestSeal: (uid: string) => void
  onRequestLabel: (uid: string) => void
  onRequestDiscard: (uid: string) => void
  onItemContextMenu: (uid: string, x: number, y: number) => void
  onSession: (session: Session) => void
  onRange: (valueUl: number) => void
  onVolume: (valueUl: number) => void
  onNotice: (message: string) => void
  onPointer: (point: { x: number; y: number } | null) => void
  externalDragItem: string | null
  canvasRef: React.RefObject<HTMLCanvasElement>
  playheadTime: number
}

interface PourState {
  sourceUid: string
  targetUid: string
  startedAt: number
  volumeUl: number
}

const POUR_RATE_UL_PER_SEC = 2500
/** 最短有效按压：低于此时长视为快速单击——提示按住而不是静默丢弃（也不提交）。 */
const MIN_POUR_HOLD_MS = 100

/** 按压时长 → 最终体积（与 startPour 定时器同源）；不足最短按压返回 0。 */
function pouredVolume(
  startedAt: number,
  sourceUl: number,
  remainingUl: number,
  now = performance.now(),
): number {
  const elapsedMs = now - startedAt
  if (elapsedMs < MIN_POUR_HOLD_MS) return 0
  return Math.round(Math.min((elapsedMs / 1000) * POUR_RATE_UL_PER_SEC, sourceUl, remainingUl))
}

export function LabCanvas({
  state, index, session, selectedUid, readOnly,
  onSelect, onDropItem, onMoveItem, onLoadDevice, onUnloadDevice,
  onAspirate, onDispense, onDispenseWaste, onDiscardTool, onDock, onPickPour, onPour,
  onRequestSeal, onRequestLabel, onRequestDiscard, onItemContextMenu, onSession, onRange, onVolume, onNotice, onPointer,
  externalDragItem, canvasRef, playheadTime,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [hoverUid, setHoverUid] = useState<string | null>(null)
  const [dragPreview, setDragPreview] = useState<{ itemId: string; x: number; y: number } | null>(null)
  const [hoverDock, setHoverDock] = useState<DockKey | null>(null)
  const [pourView, setPourView] = useState<PourState | null>(null)
  // 拖动预览与槽位高亮是纯画布视图（不进 JSX）：用 ref 每帧喂给渲染循环，
  // mousemove 时不触发 React 重渲染（重渲染本身也会加剧拖动卡顿）。
  const movePreviewRef = useRef<{ uid: string; x: number; y: number } | null>(null)
  const hoverSlotRef = useRef<{ deviceUid: string; slotId: string } | null>(null)
  const draggingRef = useRef<{
    uid: string; dx: number; dy: number; startX: number; startY: number; moved: boolean
  } | null>(null)
  const pourRef = useRef<PourState | null>(null)
  const pourTimerRef = useRef<number | null>(null)
  const stateRef = useRef(state)
  const sessionRef = useRef(session)
  const selectedRef = useRef(selectedUid)
  const hoverRef = useRef(hoverUid)
  const previewRef = useRef(dragPreview)
  const timeRef = useRef(playheadTime)
  const readOnlyRef = useRef(readOnly)
  // 渲染循环专用 ref：effect 只挂载一次，这些高频变化的值不进依赖数组，
  // 否则每次 mousemove 都重跑 effect → resize 重设 canvas.width → 清屏闪烁。
  const indexRef = useRef(index)
  const hoverDockRef = useRef(hoverDock)
  const pourViewRef = useRef(pourView)

  stateRef.current = state
  sessionRef.current = session
  selectedRef.current = selectedUid
  hoverRef.current = hoverUid
  previewRef.current = dragPreview
  timeRef.current = playheadTime
  readOnlyRef.current = readOnly
  indexRef.current = index
  hoverDockRef.current = hoverDock
  pourViewRef.current = pourView

  const updateMovePreview = (next: { uid: string; x: number; y: number } | null) => {
    movePreviewRef.current = next
  }

  const canvasSize = () => {
    const rect = canvasRef.current?.getBoundingClientRect()
    return { width: rect?.width ?? 900, height: rect?.height ?? 600 }
  }

  const deviceAt = (x: number, y: number) => {
    for (let i = stateRef.current.instances.length - 1; i >= 0; i -= 1) {
      const instance = stateRef.current.instances[i]
      if (!instance.defId) continue
      const def = index.equipment.get(instance.defId)
      if (!def) continue
      const box = equipmentBox(def)
      if (x >= instance.x && x <= instance.x + box.w && y >= instance.y && y <= instance.y + box.h) {
        return { instance, def }
      }
    }
    return null
  }

  /**
   * 结束倒液手势。三种出口：
   * - commit（松手）/ cancel（移出画布）：现算体积——有效按压（≥最短按压）提交，
   *   不足则提示按住目标并**保留源**（可直接重试）；
   * - escape：主动取消，回滚预览并明确提示。
   */
  const stopPour = (mode: 'commit' | 'cancel' | 'escape') => {
    if (pourTimerRef.current) window.clearInterval(pourTimerRef.current)
    pourTimerRef.current = null
    const pouring = pourRef.current
    pourRef.current = null
    setPourView(null)
    if (!pouring) return
    const latest = sessionRef.current

    if (mode === 'escape') {
      onSession(finishPour(latest).session)
      onNotice('已取消倾倒')
      return
    }

    // 现算最终体积：不依赖 80ms 定时器是否 tick，任意有效按压时长都可提交。
    const source = stateRef.current.instances.find((item) => item.uid === pouring.sourceUid)
    const target = stateRef.current.instances.find((item) => item.uid === pouring.targetUid)
    const targetDef = target ? ITEM_MAP[target.itemId] : undefined
    const remaining = target ? Math.max(0, (targetDef?.capacityUl ?? 0) - target.volumeUl) : 0
    const volumeUl = pouredVolume(pouring.startedAt, source?.volumeUl ?? 0, remaining)

    if (volumeUl > 0) {
      onSession(finishPour(latest).session)
      onPour(pouring.sourceUid, pouring.targetUid, volumeUl)
      return
    }

    // 快速单击（不足最短按压）：提示 + 保留源，用户可立即按住目标重试。
    onNotice('按住目标容器不放才能倾倒')
    onSession(updatePour(latest, 0))
  }

  const startPour = (sourceUid: string, targetUid: string) => {
    const source = stateRef.current.instances.find((item) => item.uid === sourceUid)
    const target = stateRef.current.instances.find((item) => item.uid === targetUid)
    if (!source || !target) return
    // 点到非容器（设备等）：明确提示而不是套用「已满」文案。
    if (!target.defId || !index.containers.has(target.defId)) {
      onNotice('只能倾倒进容器')
      return
    }
    const targetDef = ITEM_MAP[target.itemId]
    const remaining = Math.max(0, (targetDef?.capacityUl ?? 0) - target.volumeUl)
    if (source.volumeUl <= 0) { onNotice('源容器没有液体'); return }
    if (remaining <= 0) { onNotice('目标容器已满'); return }
    const initial: PourState = { sourceUid, targetUid, startedAt: performance.now(), volumeUl: 0 }
    pourRef.current = initial
    setPourView(initial)
    pourTimerRef.current = window.setInterval(() => {
      const current = pourRef.current
      if (!current) return
      const volumeUl = pouredVolume(current.startedAt, source.volumeUl, remaining)
      current.volumeUl = volumeUl
      setPourView({ ...current })
      onSession(updatePour(sessionRef.current, volumeUl))
    }, 80)
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    let raf = 0

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      const w = Math.max(1, Math.floor(rect.width * dpr))
      const h = Math.max(1, Math.floor(rect.height * dpr))
      // 重设 canvas.width 会清空画布（闪烁根因）：尺寸没变就不动它。
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        canvas.style.width = `${rect.width}px`
        canvas.style.height = `${rect.height}px`
      }
      const ctx = canvas.getContext('2d')
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)

    const loop = (ts: number) => {
      const ctx = canvas.getContext('2d')
      if (ctx && !recordingFlag.active) {
        const rect = canvas.getBoundingClientRect()
        // 帧耗时采样（TC-PERF-001）：测试端先设 window.__frameTimes = [] 才记录
        const sample = Boolean((window as unknown as { __frameTimes?: number[] }).__frameTimes)
        const t0 = sample ? performance.now() : 0
        // 高频变化的值全部经 ref 读取：effect 依赖只剩挂载条件，拖动时不再重跑。
        const pour = pourViewRef.current
        const currentSession = sessionRef.current
        renderLab({
          ctx,
          state: stateRef.current,
          selectedUid: selectedRef.current,
          hoverUid: hoverRef.current,
          time: ts + timeRef.current,
          width: rect.width,
          height: rect.height,
          dragPreview: previewRef.current ?? undefined,
          movePreview: movePreviewRef.current ?? undefined,
          index: indexRef.current,
          hoverSlot: hoverSlotRef.current,
          hoverDock: hoverDockRef.current,
          pour: pour ? { sourceUid: pour.sourceUid, targetUid: pour.targetUid } : null,
          // 选中源但尚未按住目标：源容器「拿起」高亮（流程 B 视觉反馈）
          pourSource: !pour && currentSession.tool === 'pour' ? currentSession.pourSourceUid : null,
        })
        if (sample) {
          const frames = (window as unknown as { __frameTimes: number[] }).__frameTimes
          frames.push(performance.now() - t0)
          if (frames.length > 3600) frames.shift()
        }
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [canvasRef])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const onWheel = (event: WheelEvent) => {
      if (readOnlyRef.current) return
      const current = sessionRef.current
      // 移液枪调量程；移液管/注射器调取液量（US-62、D-81）
      if (current.tool === 'pipette') {
        event.preventDefault()
        const step = event.deltaY < 0 ? 10 : -10
        onRange(current.pipettes[current.activePipetteId].rangeUl + step)
        return
      }
      if (current.tool === 'serological' || current.tool === 'syringe') {
        event.preventDefault()
        const step = event.deltaY < 0 ? 100 : -100
        const base = current.tool === 'serological' ? current.serological.volumeUl : current.syringe.volumeUl
        onVolume(base + step)
      }
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [canvasRef, onRange, onVolume])

  useEffect(() => () => {
    if (pourTimerRef.current) window.clearInterval(pourTimerRef.current)
  }, [])

  const toLocal = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  const isWaste = (x: number, y: number) => {
    const size = canvasSize()
    const rect = wasteRect(size.width, size.height)
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h
  }

  const noticeIfReadOnly = () => {
    if (readOnlyRef.current) {
      onNotice('回放查看中，请先退出回放')
      return true
    }
    return false
  }

  const handleToolClick = (x: number, y: number, uid: string | null) => {
    const current = sessionRef.current
    if (current.tool === 'select') {
      onSelect(uid)
      return
    }
    if (current.tool === 'discard') {
      if (isWaste(x, y)) {
        if (currentHeld(current)) onDispenseWaste()
        else onNotice('弃去区只接收液体或拖入的器材')
        return
      }
      if (uid) onRequestDiscard(uid)
      return
    }
    if (current.tool === 'open') {
      if (uid) onRequestSeal(uid)
      return
    }
    if (current.tool === 'label') {
      if (uid) onRequestLabel(uid)
      return
    }
    if (current.tool === 'pour') {
      if (current.pourSourceUid) {
        if (uid) {
          if (uid === current.pourSourceUid) onNotice('不能倒进自己')
          else startPour(current.pourSourceUid, uid)
        } else {
          onNotice('请点击容器')
        }
      } else if (uid) {
        onPickPour(uid)
      } else {
        onNotice('请先点击源容器')
      }
      return
    }
    if (current.tool === 'pipette' || current.tool === 'serological' || current.tool === 'syringe') {
      if (isWaste(x, y)) {
        // 移液管/注射器带余液点弃去区也一键成功（D-83）：App 层先排废再弃；退枪头（移液枪）仍只排液。
        if (current.tool === 'pipette' && currentHeld(current)) onDispenseWaste()
        else onDiscardTool()
        return
      }
      if (!uid) return
      if (currentHeld(current)) onDispense(uid)
      else onAspirate(uid)
    }
  }

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (noticeIfReadOnly()) return
    // 提示框里的输入框失焦时才提交；先让它失焦，再按新值吸液/排液。
    const active = document.activeElement
    if (active instanceof HTMLInputElement && active.closest('.floating-hint')) active.blur()
    const { x, y } = toLocal(e.clientX, e.clientY)
    const size = canvasSize()
    const dock = dockHit(size.width, size.height, x, y)
    if (dock) { onDock(dock); return }
    const current = sessionRef.current
    if (current.tool !== 'select') {
      const uid = hitTest(stateRef.current, x, y, index)
      handleToolClick(x, y, uid)
      return
    }
    const uid = hitTest(stateRef.current, x, y, index)
    onSelect(uid)
    if (uid) {
      const item = stateRef.current.instances.find((i) => i.uid === uid)
      if (item) {
        draggingRef.current = { uid, dx: x - item.x, dy: y - item.y, startX: x, startY: y, moved: false }
        updateMovePreview(null)
      }
    }
  }

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toLocal(e.clientX, e.clientY)
    const size = canvasSize()
    const dock = dockHit(size.width, size.height, x, y)
    setHoverDock(dock)
    if (dock) {
      // 鼠标移到取用点上时，保留上一次画布位置，避免提示框被卸载。
      setHoverUid(null)
      return
    }
    onPointer({ x, y })
    setHoverUid(hitTest(stateRef.current, x, y, index))
    const dragging = draggingRef.current
    if (dragging) {
      if (Math.abs(x - dragging.startX) > 2 || Math.abs(y - dragging.startY) > 2) dragging.moved = true
      updateMovePreview({
        uid: dragging.uid,
        x: Math.max(8, x - dragging.dx),
        y: Math.max(8, y - dragging.dy),
      })
      const dragged = stateRef.current.instances.find((item) => item.uid === dragging.uid)
      if (dragged?.defId && index.containers.has(dragged.defId)) {
        const device = deviceAt(x, y)
        if (device) {
          const slot = nearestSlot(device.instance, device.def, x, y)
          hoverSlotRef.current = slot ? { deviceUid: device.instance.uid, slotId: slot.slot.id } : null
        } else {
          hoverSlotRef.current = null
        }
      }
    }
  }

  const finishDrag = () => {
    const dragging = draggingRef.current
    const preview = movePreviewRef.current
    draggingRef.current = null
    updateMovePreview(null)
    hoverSlotRef.current = null
    if (!dragging?.moved || !preview) return
    const item = stateRef.current.instances.find((instance) => instance.uid === dragging.uid)
    if (!item) return
    const size = canvasSize()
    const waste = wasteRect(size.width, size.height)
    if (preview.x + 30 >= waste.x && preview.y + 30 >= waste.y) {
      onRequestDiscard(item.uid)
      return
    }
    const isContainerItem = Boolean(item.defId && index.containers.has(item.defId))
    if (!isContainerItem) {
      onMoveItem(item.uid, preview.x, preview.y)
      return
    }
    const device = deviceAt(preview.x + 20, preview.y + 20)
    if (device) {
      const slot = nearestSlot(device.instance, device.def, preview.x + 20, preview.y + 20)
      if (slot) {
        const occupant = stateRef.current.instances.find(
          (other) => other.hostId === device.instance.uid && other.slotId === slot.slot.id && other.uid !== item.uid,
        )
        if (occupant) { onNotice('这个槽位已经有容器了'); return }
        if (item.hostId === device.instance.uid && item.slotId === slot.slot.id) return
        if (item.hostId) onUnloadDevice(item.hostId, item.uid, item.slotId ?? '')
        onLoadDevice(device.instance.uid, item.uid, slot.slot.id)
        return
      }
    }
    if (item.hostId && item.slotId) {
      onUnloadDevice(item.hostId, item.uid, item.slotId)
      return
    }
    onMoveItem(item.uid, preview.x, preview.y)
  }

  const onMouseUp = () => {
    finishDrag()
  }

  const cancelDrag = () => {
    draggingRef.current = null
    updateMovePreview(null)
    hoverSlotRef.current = null
    if (pourRef.current) stopPour('cancel')
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (pourRef.current) stopPour('escape')
      draggingRef.current = null
      updateMovePreview(null)
      hoverSlotRef.current = null
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const onDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (noticeIfReadOnly()) return
    if (sessionRef.current.tool !== 'select') return
    const { x, y } = toLocal(e.clientX, e.clientY)
    const uid = hitTest(stateRef.current, x, y, index)
    if (uid) onRequestSeal(uid)
  }

  const onContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (readOnlyRef.current) return
    const { x, y } = toLocal(e.clientX, e.clientY)
    const uid = hitTest(stateRef.current, x, y, index)
    if (!uid) return
    e.preventDefault()
    onSelect(uid)
    onItemContextMenu(uid, e.clientX, e.clientY)
  }

  const onDragOver = (e: React.DragEvent<HTMLCanvasElement>) => {
    if (!externalDragItem) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    const { x, y } = toLocal(e.clientX, e.clientY)
    setDragPreview({ itemId: externalDragItem, x, y })
  }

  const onDragLeave = () => setDragPreview(null)

  const onDrop = (e: React.DragEvent<HTMLCanvasElement>) => {
    e.preventDefault()
    if (noticeIfReadOnly()) return
    const itemId = e.dataTransfer.getData('text/plain') || externalDragItem
    setDragPreview(null)
    if (!itemId || !ITEM_MAP[itemId]) return
    const { x, y } = toLocal(e.clientX, e.clientY)
    onDropItem(itemId, x, y)
  }

  return (
    <div className="canvas-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={() => { cancelDrag(); setHoverUid(null); setHoverDock(null) }}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenu}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        onMouseUpCapture={() => { if (pourRef.current) stopPour('commit') }}
        style={{ cursor: hoverDock ? 'pointer' : session.tool === 'select' ? 'default' : 'none' }}
      />
      <div className="canvas-hint">
        {readOnly ? '回放查看中 · 只读' : '拖动器材移动 · 拖入摇床槽位 · 双击开合盖'}
      </div>
    </div>
  )
}
