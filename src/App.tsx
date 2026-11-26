import { useRef, useState } from 'react'
import { Toolbar } from './components/Toolbar'
import { ItemLibrary } from './components/ItemLibrary'
import { LabCanvas } from './components/LabCanvas'
import { Inspector } from './components/Inspector'
import { Timeline } from './components/Timeline'
import { labStore, useLabState } from './engine/store'
import { itemBounds } from './canvas/drawItems'

export default function App() {
  const state = useLabState()
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [externalDragItem, setExternalDragItem] = useState<string | null>(null)
  const [playheadTime, setPlayheadTime] = useState(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  const dropItem = (itemId: string, x: number, y: number) => {
    const bounds = itemBounds({ itemId } as never)
    const px = Math.max(8, Math.min(x - bounds.w / 2, 900 - bounds.w))
    const py = Math.max(8, Math.min(y - bounds.h / 2, 600 - bounds.h))
    const uid = labStore.place(itemId, px, py)
    setSelectedUid(uid)
    setExternalDragItem(null)
  }

  const quickAdd = (itemId: string) => {
    const count = state.instances.length
    const col = count % 5
    const row = Math.floor(count / 5)
    dropItem(itemId, 120 + col * 110, 120 + row * 130)
  }

  const moveItem = (uid: string, x: number, y: number) => {
    const item = state.instances.find((i) => i.uid === uid)
    if (!item || (Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5)) return
    labStore.move(uid, x, y)
  }

  return (
    <div className="app">
      <Toolbar canvasRef={canvasRef} />
      <div className="workspace">
        <ItemLibrary
          onDragStartItem={setExternalDragItem}
          onDragEndItem={() => setExternalDragItem(null)}
          onQuickAdd={quickAdd}
        />
        <main className="stage">
          <LabCanvas
            state={state}
            selectedUid={selectedUid}
            onSelect={setSelectedUid}
            onDropItem={dropItem}
            onMoveItem={moveItem}
            externalDragItem={externalDragItem}
            canvasRef={canvasRef}
            playheadTime={playheadTime}
          />
          <div className="time-slider">
            <span>回放位置</span>
            <input
              type="range"
              min={0}
              max={state.actions.length}
              value={state.cursor}
              onChange={(e) => {
                const step = Number(e.target.value)
                labStore.seek(step)
                setPlayheadTime(step * 1000)
              }}
              aria-label="回放位置"
            />
            <span className="mono">{state.cursor} / {state.actions.length}</span>
          </div>
        </main>
        <Inspector
          state={state}
          selectedUid={selectedUid}
          onObserve={(note) => labStore.observe(selectedUid ?? undefined, note)}
          onWait={(sec) => labStore.wait(sec * 1000)}
        />
      </div>
      <Timeline />
    </div>
  )
}
