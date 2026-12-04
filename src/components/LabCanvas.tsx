import { useEffect, useRef, useState } from 'react'
import type { LabState } from '../types'
import type { ContentPackIndex } from '../domain/types'
import { ITEM_MAP } from '../data/items'
import { hitTest, renderLab, wasteRect } from '../canvas/render'
import { dockHit, type DockKey } from '../canvas/dock'
import { equipmentBox, nearestSlot } from '../domain/layout'
import { recordingFlag } from '../recorder/recordingFlag'
import { currentHeld, finishPour, selectTool, type Session } from '../interaction/toolSession'
import { formatVolume, parseMlInput } from '../domain/units'
import { fillLimitMessage, fillLimitUl } from '../domain/validation'

/** 确认倾倒后的连线/液流视觉持续时长（BR-19、D-85）。 */
const POUR_TRACE_MS = 2000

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
  onPour: (sourceUid: string, targetUid: string, volumeUl: number) => boolean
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

/** 点目标后弹出的体积输入（无长按/定时倒液）。 */
interface PourDialog {
  sourceUid: string
  targetUid: string
  maxUl: number
  /** 输入框草稿，单位 mL（与面板加液一致）。 */
  draftMl: string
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
  const [pourDialog, setPourDialog] = useState<PourDialog | null>(null)
  const [pourError, setPourError] = useState('')
  // 确认倾倒后的短暂连线（源→目标），只影响画面，不阻塞其它操作。
  const [pourTrace, setPourTrace] = useState<{ sourceUid: string; targetUid: string } | null>(null)
  const pourTraceRef = useRef<{ sourceUid: string; targetUid: string; start: number } | null>(null)
  const pourTraceTimer = useRef<number | null>(null)
  // 拖动预览与槽位高亮是纯画布视图（不进 JSX）：用 ref 每帧喂给渲染循环，
  // mousemove 时不触发 React 重渲染（重渲染本身也会加剧拖动卡顿）。
  const movePreviewRef = useRef<{ uid: string; x: number; y: number } | null>(null)
  const hoverSlotRef = useRef<{ deviceUid: string; slotId: string } | null>(null)
  const draggingRef = useRef<{
    uid: string; dx: number; dy: number; startX: number; startY: number; moved: boolean
  } | null>(null)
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
  const pourDialogRef = useRef(pourDialog)

  stateRef.current = state
  sessionRef.current = session
  selectedRef.current = selectedUid
  hoverRef.current = hoverUid
  previewRef.current = dragPreview
  timeRef.current = playheadTime
  readOnlyRef.current = readOnly
  indexRef.current = index
  hoverDockRef.current = hoverDock
  pourDialogRef.current = pourDialog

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

  /** 源可倒体积：库存瓶无限（用目标剩余上限），普通容器取 volumeUl。 */
  const sourceAvailableUl = (sourceUid: string): number => {
    const source = stateRef.current.instances.find((item) => item.uid === sourceUid)
    if (!source) return 0
    const def = source.defId ? indexRef.current.containers.get(source.defId) : undefined
    if (def?.stock) return Number.POSITIVE_INFINITY
    return source.volumeUl
  }

  const cancelPour = (notice: boolean) => {
    setPourDialog(null)
    setPourError('')
    if (sessionRef.current.pourSourceUid) {
      // 弹框打开时已切回选择；这里再显式保证取消/确认后都不会残留倾倒工具态。
      onSession(selectTool(finishPour(sessionRef.current).session, 'select'))
    }
    if (notice) onNotice('已取消倾倒')
  }

  /** 点目标：校验后打开体积输入弹框（不再长按/定时倒液）。 */
  const openPourDialog = (sourceUid: string, targetUid: string) => {
    const source = stateRef.current.instances.find((item) => item.uid === sourceUid)
    const target = stateRef.current.instances.find((item) => item.uid === targetUid)
    if (!source || !target) return
    if (!target.defId || !indexRef.current.containers.has(target.defId)) {
      onNotice('只能倾倒进容器')
      return
    }
    const targetContainer = indexRef.current.containers.get(target.defId)!
    if (targetContainer.stock) {
      onNotice('不能倒入库存瓶')
      return
    }
    if (target.capped) {
      onNotice('请先开盖')
      return
    }
    const sourceAvailable = sourceAvailableUl(sourceUid)
    if (sourceAvailable <= 0) {
      onNotice('源容器没有液体')
      return
    }
    const remaining = Math.max(0, fillLimitUl(targetContainer) - target.volumeUl)
    if (remaining <= 0) {
      onNotice(fillLimitMessage(targetContainer))
      return
    }
    const maxUl = Math.min(sourceAvailable, remaining)
    setPourError('')
    setPourDialog({
      sourceUid,
      targetUid,
      maxUl,
      draftMl: String(Math.round((maxUl / 1000) * 100) / 100),
    })
    // 弹框打开即回「选择」：倾倒光标/拿起高亮消失，确认或取消后保持选择（用户要求 1）。
    onSession(selectTool(sessionRef.current, 'select'))
  }

  /** 确认倾倒后画 2 秒源→目标连线；数据已在 onPour 中立即结算。 */
  const startPourTrace = (sourceUid: string, targetUid: string) => {
    if (pourTraceTimer.current !== null) window.clearTimeout(pourTraceTimer.current)
    pourTraceRef.current = { sourceUid, targetUid, start: performance.now() }
    setPourTrace({ sourceUid, targetUid })
    pourTraceTimer.current = window.setTimeout(() => {
      pourTraceRef.current = null
      setPourTrace(null)
      pourTraceTimer.current = null
    }, POUR_TRACE_MS)
  }

  useEffect(() => () => {
    if (pourTraceTimer.current !== null) window.clearTimeout(pourTraceTimer.current)
  }, [])

  const confirmPour = () => {
    const dialog = pourDialogRef.current
    if (!dialog) return
    const ul = parseMlInput(dialog.draftMl)
    if (ul === null) {
      setPourError('请输入大于 0 的体积（mL）')
      return
    }
    if (ul > dialog.maxUl + 1e-9) {
      setPourError(`最多可倒 ${formatVolume(dialog.maxUl)}`)
      return
    }
    const ok = onPour(dialog.sourceUid, dialog.targetUid, ul)
    if (ok) {
      setPourDialog(null)
      setPourError('')
      onSession(selectTool(finishPour(sessionRef.current).session, 'select'))
      startPourTrace(dialog.sourceUid, dialog.targetUid)
    } else {
      // 领域拒绝：保留弹框，错误经 toast + 弹框内提示
      setPourError('倾倒被拒绝，请调整体积或检查开盖状态')
    }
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
        const dialog = pourDialogRef.current
        const currentSession = sessionRef.current
        // 确认倾倒后的短时连线：按已过时间淡出；定时器到点清状态（不逐帧 setState）。
        const trace = pourTraceRef.current
        const traceOverlay = trace
          ? {
              sourceUid: trace.sourceUid,
              targetUid: trace.targetUid,
              alpha: Math.max(0, 1 - (ts - trace.start) / POUR_TRACE_MS),
              flow: true,
            }
          : null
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
          // 弹框打开：源→目标连线预览；确认后改为 2 秒淡出的液流连线（用户要求 2）
          pour: dialog ? { sourceUid: dialog.sourceUid, targetUid: dialog.targetUid } : traceOverlay,
          // 已选源（含弹框打开时）：源容器「拿起」青蓝高亮
          pourSource: currentSession.tool === 'pour' ? currentSession.pourSourceUid : null,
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
      // 弹框打开时忽略画布点击（焦点在输入框/按钮）
      if (pourDialogRef.current) return
      if (current.pourSourceUid) {
        if (uid) {
          if (uid === current.pourSourceUid) onNotice('不能倒进自己')
          else openPourDialog(current.pourSourceUid, uid)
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
    // 倾倒弹框打开：点画布空白处取消（清源）
    if (pourDialogRef.current) {
      const { x, y } = toLocal(e.clientX, e.clientY)
      const uid = hitTest(stateRef.current, x, y, index)
      if (!uid) cancelPour(true)
      return
    }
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
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 倾倒弹框：Esc 取消（清源 + 提示）
      if (pourDialogRef.current) {
        cancelPour(true)
        return
      }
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

  // 弹框定位：目标实例旁（canvas-wrap 内绝对定位）
  const dialogTarget = pourDialog
    ? state.instances.find((item) => item.uid === pourDialog.targetUid)
    : undefined
  const dialogLeft = dialogTarget
    ? Math.min(dialogTarget.x + 56, canvasSize().width - 220)
    : 120
  const dialogTop = dialogTarget
    ? Math.min(dialogTarget.y + 8, Math.max(8, canvasSize().height - 180))
    : 80

  return (
    <div
      className="canvas-wrap"
      ref={wrapRef}
      data-pour-trace={pourTrace ? `${pourTrace.sourceUid}>${pourTrace.targetUid}` : undefined}
    >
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
        style={{ cursor: hoverDock ? 'pointer' : session.tool === 'select' ? 'default' : 'none' }}
      />
      {pourDialog && !readOnly && (
        <div
          className="pour-dialog"
          style={{ left: dialogLeft, top: dialogTop }}
          role="dialog"
          aria-label="倾倒体积"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div className="hint-title">倾倒体积</div>
          <div className="hint-line">
            最多 {formatVolume(pourDialog.maxUl)}
          </div>
          <div className="hint-row">
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={pourDialog.draftMl}
              aria-label="倾倒体积"
              autoFocus
              onChange={(e) => {
                setPourDialog(pourDialog ? { ...pourDialog, draftMl: e.target.value } : pourDialog)
                setPourError('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmPour()
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  cancelPour(true)
                }
              }}
            />
            <span>mL</span>
          </div>
          {pourError && <div className="hint-message">{pourError}</div>}
          <div className="hint-row">
            <button className="btn tiny primary" onClick={confirmPour}>确认</button>
            <button className="btn tiny ghost" onClick={() => cancelPour(true)}>取消</button>
          </div>
        </div>
      )}
      <div className="canvas-hint">
        {readOnly ? '回放查看中 · 只读' : '拖动器材移动 · 拖入摇床槽位 · 双击开合盖'}
      </div>
    </div>
  )
}
