import { useEffect, useRef, useState } from 'react'
import type { LabState } from '../types'
import { ITEM_MAP } from '../data/items'
import { hitTest, renderLab } from '../canvas/render'
import { recordingFlag } from '../recorder/recordingFlag'

interface Props {
  state: LabState
  selectedUid: string | null
  onSelect: (uid: string | null) => void
  onDropItem: (itemId: string, x: number, y: number) => void
  onMoveItem: (uid: string, x: number, y: number) => void
  externalDragItem: string | null
  canvasRef: React.RefObject<HTMLCanvasElement>
  playheadTime: number
}

export function LabCanvas({
  state, selectedUid, onSelect, onDropItem, onMoveItem,
  externalDragItem, canvasRef, playheadTime,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [hoverUid, setHoverUid] = useState<string | null>(null)
  const [dragPreview, setDragPreview] = useState<{ itemId: string; x: number; y: number } | null>(null)
  const draggingRef = useRef<{ uid: string; dx: number; dy: number; moved: boolean } | null>(null)
  const stateRef = useRef(state)
  const selectedRef = useRef(selectedUid)
  const hoverRef = useRef(hoverUid)
  const previewRef = useRef(dragPreview)
  const timeRef = useRef(playheadTime)

  stateRef.current = state
  selectedRef.current = selectedUid
  hoverRef.current = hoverUid
  previewRef.current = dragPreview
  timeRef.current = playheadTime

  useEffect(() => {
    const canvas = canvasRef.current
    const wrap = wrapRef.current
    if (!canvas || !wrap) return
    let raf = 0

    const resize = () => {
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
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
        renderLab({
          ctx,
          state: stateRef.current,
          selectedUid: selectedRef.current,
          hoverUid: hoverRef.current,
          time: ts + timeRef.current,
          width: rect.width,
          height: rect.height,
          dragPreview: previewRef.current ?? undefined,
        })
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [canvasRef])

  const toLocal = (clientX: number, clientY: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    return { x: clientX - rect.left, y: clientY - rect.top }
  }

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toLocal(e.clientX, e.clientY)
    const uid = hitTest(stateRef.current, x, y)
    onSelect(uid)
    if (uid) {
      const item = stateRef.current.instances.find((i) => i.uid === uid)
      if (item) draggingRef.current = { uid, dx: x - item.x, dy: y - item.y, moved: false }
    }
  }

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = toLocal(e.clientX, e.clientY)
    const dragging = draggingRef.current
    if (dragging) {
      dragging.moved = true
      onMoveItem(dragging.uid, Math.max(8, x - dragging.dx), Math.max(8, y - dragging.dy))
      return
    }
    setHoverUid(hitTest(stateRef.current, x, y))
  }

  const onMouseUp = () => { draggingRef.current = null }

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
        onMouseLeave={() => { onMouseUp(); setHoverUid(null) }}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      />
      <div className="canvas-hint">拖动器材可移动位置 · 点击器材查看和操作</div>
    </div>
  )
}
