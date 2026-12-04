import { useEffect, useRef, useState } from 'react'
import { Toolbar } from './components/Toolbar'
import { ItemLibrary } from './components/ItemLibrary'
import { LabCanvas } from './components/LabCanvas'
import { Inspector } from './components/Inspector'
import { Timeline } from './components/Timeline'
import { ToolBar } from './components/ToolRail'
import { FloatingHint } from './components/FloatingHint'
import { ToolCursor } from './components/ToolCursor'
import { StepDialogs, type DialogState } from './components/StepDialogs'
import { labStore, useLabState, type StoreFeedback } from './engine/store'
import { itemBounds } from './canvas/drawItems'
import { dockLayout, type DockKey } from './canvas/dock'
import { colorChangeState, textState } from './canvas/effects'
import { ITEM_MAP } from './data/items'
import { mixHexColors } from './domain/color'
import { formatVolume } from './domain/units'
import type { ItemInstance } from './types'
import {
  activePipette,
  aspirate,
  cancelGesture,
  createSession,
  currentHeld,
  discardSerological,
  discardSyringe,
  discardTip,
  dispensed,
  EPS,
  pickPourSource,
  selectPipette,
  selectTool,
  setRange,
  setToolVolume,
  solutionSignature,
  takeFilter,
  takeSerological,
  takeSyringe,
  takeTip,
  type Session,
  type ToolId,
} from './interaction/toolSession'

function isError(message: string): boolean {
  return /请先|请更换|不能|没有|已使用|不足|未知|不合法|已满/.test(message)
}

export default function App() {
  const index = labStore.getIndex()
  const state = useLabState()
  const [selectedUid, setSelectedUid] = useState<string | null>(null)
  const [externalDragItem, setExternalDragItem] = useState<string | null>(null)
  const [playheadTime, setPlayheadTime] = useState(0)
  const [session, setSession] = useState<Session>(() => createSession(index))
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  const [dialog, setDialog] = useState<DialogState>(null)
  const [contextMenu, setContextMenu] = useState<{ uid: string; x: number; y: number } | null>(null)
  const [message, setMessage] = useState('')
  const [replayStep, setReplayStep] = useState<number | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sessionRef = useRef(session)
  const messageTimer = useRef<number | null>(null)
  sessionRef.current = session

  const shownState = replayStep === null ? state : labStore.stateAt(replayStep)
  const readOnly = replayStep !== null
  const dialogInstance: ItemInstance | undefined = dialog && 'uid' in dialog
    ? state.instances.find((item) => item.uid === dialog.uid)
    : undefined

  const notice = (text: string) => {
    if (!text) return
    setMessage(text)
    if (messageTimer.current) window.clearTimeout(messageTimer.current)
    messageTimer.current = window.setTimeout(() => setMessage(''), 3200)
  }

  const apply = (result: StoreFeedback): StoreFeedback => {
    if (result.message) notice(result.message)
    return result
  }

  const commitSession = (next: Session) => {
    setSession(next)
    if (next.message && isError(next.message)) notice(next.message)
  }

  useEffect(() => () => {
    if (messageTimer.current) window.clearTimeout(messageTimer.current)
  }, [])

  useEffect(() => {
    if (!(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) return
    ;(window as unknown as Record<string, unknown>).__labTest = {
      instances: () => labStore.getSnapshot().instances,
      actions: () => labStore.getAllActions(),
      timeline: () => labStore.timelineSteps(),
      cursor: () => labStore.getCursor(),
      place: (itemId: string, x: number, y: number) => labStore.place(itemId, x, y),
      dock: () => {
        const rect = canvasRef.current?.getBoundingClientRect()
        return rect ? dockLayout(rect.width, rect.height) : []
      },
      // 视觉基线搭景（S4-08）：直接驱动领域命令，不走 UI 手势。
      // toolId=legacy-panel 走面板精确输入路径，无量程限制（spec US-18）。
      addLiquid: (targetUid: string, reagentId: string, ml: number) => labStore.addLiquid({
        targetUid, sourceKind: 'stock', reagentId, volumeUl: ml * 1000,
        toolId: 'legacy-panel', freshTool: true,
      }),
      toggleSeal: (uid: string, sealId?: string) => labStore.toggleSeal(uid, sealId),
      label: (uid: string, text: string) => labStore.label(uid, text),
      loadDevice: (deviceUid: string, containerUid: string, slotId: string) =>
        labStore.loadDevice(deviceUid, containerUid, slotId),
      startDevice: (uid: string) => labStore.startDevice(uid),
      setParam: (uid: string, key: string, value: number) => labStore.setParam(uid, key, value),
      setDisplayScale: (uid: string, scale: number) => labStore.setDisplayScale(uid, scale),
      find: (itemId: string) =>
        labStore.getSnapshot().instances.find((i) => i.itemId === itemId)?.uid ?? null,
      findAll: (itemId: string) =>
        labStore.getSnapshot().instances.filter((i) => i.itemId === itemId).map((i) => i.uid),
      // 规则验收（剧本四 / TC-E2E-004）：读视觉表现、删除/恢复步骤。
      colorOf: (uid: string) => colorChangeState(uid, performance.now()),
      textOf: (uid: string) => textState(uid, performance.now()),
      deleteStep: (id: string) => labStore.deleteStep(id),
      restoreStep: (id: string) => labStore.restoreStep(id),
      // 第 7 步：字幕、导入导出、移动（剧本三 / TC-VIDEO / TC-E2E-003）。
      move: (uid: string, x: number, y: number) => labStore.move(uid, x, y),
      setCaption: (id: string, text: string) => labStore.setCaption(id, text),
      captions: () => labStore.getCaptions(),
      exportJson: () => labStore.exportData(),
      importJson: (raw: unknown) => labStore.importArchive(raw),
      clearAll: () => labStore.clear(),
      saveReagent: (input: {
        id?: string; name: string; color: string
        appearance: 'clear' | 'slightlyTurbid' | 'turbid' | 'viscous'
        bottleVolumeUl: number; desc?: string
      }) => labStore.saveCustomReagent(input),
      customReagents: () => labStore.customReagents(),
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = target && (
        target.tagName === 'INPUT'
        || target.tagName === 'TEXTAREA'
        || target.tagName === 'SELECT'
        || target.isContentEditable
      )
      if (event.key === 'Escape') {
        if (dialog) { setDialog(null); return }
        if (readOnly) { setReplayStep(null); return }
        commitSession(cancelGesture(sessionRef.current))
        setPointer(null)
        return
      }
      if (typing) return
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        if (readOnly) return
        event.preventDefault()
        if (event.shiftKey) labStore.redo()
        else labStore.undo()
        return
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        if (readOnly) return
        event.preventDefault()
        labStore.redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dialog, readOnly])

  const dropItem = (itemId: string, x: number, y: number) => {
    if (readOnly) { notice('回放查看中，请先退出回放'); return }
    const bounds = itemBounds({ itemId } as never)
    const px = Math.max(8, Math.min(x - bounds.w / 2, 900 - bounds.w))
    const py = Math.max(8, Math.min(y - bounds.h / 2, 600 - bounds.h))
    const uid = labStore.place(itemId, px, py)
    setSelectedUid(uid || null)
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
    apply(labStore.move(uid, x, y))
  }

  const findInstance = (uid: string | undefined) => (
    uid ? state.instances.find((item) => item.uid === uid) : undefined
  )

  const hostRunning = (instance: ItemInstance | undefined): boolean => {
    if (!instance?.hostId) return false
    return Boolean(state.instances.find((item) => item.uid === instance.hostId)?.running)
  }

  const markOf = (contents: { reagentId: string; volumeUl: number }[], fallback: string) => {
    const names = contents
      .filter((part) => part.volumeUl > 0)
      .map((part) => ITEM_MAP[part.reagentId]?.shortName ?? part.reagentId)
    const label = names.length > 0 ? [...new Set(names)].join(' + ') : fallback
    const entries = contents
      .filter((part) => part.volumeUl > 0)
      .map((part) => {
        const def = ITEM_MAP[part.reagentId]
        return def ? { color: def.color, weight: Math.max(0.01, part.volumeUl) } : null
      })
      .filter((entry): entry is { color: string; weight: number } => entry !== null)
    return {
      solutionKey: solutionSignature(contents) || label,
      solutionLabel: label,
      solutionColor: entries.length > 0 ? mixHexColors(entries) : '#cfe6f2',
    }
  }

  const sourceInfo = (instance: ItemInstance) => {
    const defId = instance.defId
    const containerDef = defId ? index.containers.get(defId) : undefined
    if (!containerDef) return null
    if (containerDef.stock) {
      if (!containerDef.reagentId) return null
      const contents = [{ reagentId: containerDef.reagentId, volumeUl: 1 }]
      const label = index.reagents.get(containerDef.reagentId)?.shortName ?? containerDef.reagentId
      return {
        sourceKind: 'stock' as const,
        sourceUid: instance.uid,
        reagentId: containerDef.reagentId,
        contents,
        availableUl: Number.POSITIVE_INFINITY,
        mark: markOf(contents, label),
      }
    }
    return {
      sourceKind: 'container' as const,
      sourceUid: instance.uid,
      contents: instance.contents,
      availableUl: instance.volumeUl,
      mark: markOf(instance.contents, '液体'),
    }
  }

  const onAspirate = (uid: string) => {
    const instance = findInstance(uid)
    if (!instance) return
    if (instance.capped) { notice('来源已封口，请先开盖'); return }
    if (hostRunning(instance)) { notice('设备运行中，请先停止'); return }
    const source = sourceInfo(instance)
    if (!source) { notice('不能从这个器材取液'); return }
    if (source.sourceKind === 'container' && source.availableUl <= 0) { notice('源容器没有液体'); return }
    commitSession(aspirate(sessionRef.current, source))
  }

  const toolIdForSession = (current: Session): string => {
    if (current.tool === 'pipette') return activePipette(current).id
    if (current.tool === 'serological') return 'serological-pipette'
    if (current.tool === 'syringe') return 'syringe'
    return ''
  }

  const onDispense = (uid: string) => {
    const current = sessionRef.current
    const held = currentHeld(current)
    if (!held) return
    const target = findInstance(uid)
    if (!target) return
    const targetDef = target.defId ? index.containers.get(target.defId) : undefined
    if (!targetDef) { notice('只能把液体排进容器'); return }
    if (target.capped) { notice('请先开盖'); return }
    if (held.sourceUid === target.uid) { notice('来源和目标不能是同一个容器'); return }
    if (hostRunning(target)) { notice('设备运行中，请先停止'); return }
    const filter = [...index.consumables.values()].find((item) => item.kind === 'filter')
    const result = labStore.addLiquid({
      targetUid: target.uid,
      sourceKind: held.sourceKind,
      sourceUid: held.sourceUid,
      reagentId: held.reagentId,
      volumeUl: held.volumeUl,
      toolId: toolIdForSession(current),
      freshTool: held.freshIntake,
      filterId: current.tool === 'syringe' && current.syringe.filter !== 'none' ? filter?.id : undefined,
      freshFilter: current.tool === 'syringe' && current.syringe.filter !== 'none',
    })
    if (!result.ok) { notice(result.message ?? '操作被拒绝'); return }
    const actual = result.transferredUl ?? held.volumeUl
    commitSession(dispensed(current, actual))
    if (result.message) notice(result.message)
  }

  const onDispenseWaste = () => {
    const current = sessionRef.current
    const held = currentHeld(current)
    if (!held) return
    const result = labStore.addLiquid({
      sourceKind: held.sourceKind,
      sourceUid: held.sourceUid,
      reagentId: held.reagentId,
      volumeUl: held.volumeUl,
      toolId: toolIdForSession(current),
      freshTool: held.freshIntake,
      toWaste: true,
    })
    if (!result.ok) { notice(result.message ?? '操作被拒绝'); return }
    commitSession(dispensed(current, result.transferredUl ?? held.volumeUl))
    if (result.message) notice(result.message)
  }

  const onPickPour = (uid: string) => {
    const instance = findInstance(uid)
    if (!instance) return
    const def = instance.defId ? index.containers.get(instance.defId) : undefined
    if (!def) { notice('只能倾倒容器里的液体'); return }
    if (instance.capped) { notice('来源已封口，请先开盖'); return }
    // 库存瓶（试剂瓶）是无限源：volumeUl 恒 0，不按「没有液体」拒绝
    if (def.stock) {
      if (!def.reagentId) { notice('试剂瓶缺少试剂定义'); return }
    } else if (instance.volumeUl <= 0) {
      notice('源容器没有液体'); return
    }
    commitSession(pickPourSource(sessionRef.current, uid))
    // 成功也要有明确反馈：画布高亮 + floating hint 文字变化都太容易被忽略
    notice('已拿起源容器，点击目标容器输入倾倒体积')
  }

  const onPour = (sourceUid: string, targetUid: string, volumeUl: number): boolean => {
    const result = apply(labStore.pour(sourceUid, targetUid, volumeUl))
    // 成功反馈：store 的 feedback 只带拒绝/警告，倾倒完成本身也要有提示
    if (result.ok) {
      const head = `倾倒 ${formatVolume(result.transferredUl ?? volumeUl)}`
      notice(result.message ? `${head}；${result.message}` : head)
      return true
    }
    return false
  }

  const requestSeal = (uid: string) => {
    const instance = findInstance(uid)
    if (!instance) return
    const def = instance.defId ? index.containers.get(instance.defId) : undefined
    if (!def) { notice('只有容器可以开合盖'); return }
    if (instance.capped) {
      apply(labStore.toggleSeal(uid))
      return
    }
    if (instance.sealId) {
      apply(labStore.toggleSeal(uid, instance.sealId))
      return
    }
    setDialog({ kind: 'seal', uid })
  }

  const requestLabel = (uid: string) => {
    const instance = findInstance(uid)
    const def = instance?.defId ? index.containers.get(instance.defId) : undefined
    if (!def) { notice('只有容器可以贴标签'); return }
    setDialog({ kind: 'label', uid })
  }

  const requestDiscard = (uid: string) => {
    if (!findInstance(uid)) return
    setDialog({ kind: 'discard', uid })
  }

  const onTool = (tool: ToolId) => {
    if (readOnly) return
    setContextMenu(null)
    setSession(selectTool(sessionRef.current, tool))
  }

  const onPipette = (id: string) => commitSession(selectPipette(sessionRef.current, id))
  const onDock = (key: DockKey) => {
    if (readOnly) return
    const current = sessionRef.current
    if (key === 'tip') {
      commitSession(takeTip(selectTool(current, 'pipette')))
      return
    }
    if (key === 'serological') {
      commitSession(takeSerological(selectTool(current, 'serological'), index))
      return
    }
    if (key === 'syringe') {
      commitSession(takeSyringe(selectTool(current, 'syringe'), index))
      return
    }
    if (current.tool !== 'syringe') {
      notice('请先从操作台底部取一支注射器')
      return
    }
    commitSession(takeFilter(current))
  }
  const onRange = (value: number) => setSession(setRange(sessionRef.current, value, index))
  const onVolume = (value: number) => setSession(setToolVolume(sessionRef.current, value, index))
  const onDiscardTool = () => {
    const current = sessionRef.current
    if (current.tool === 'pipette') { commitSession(discardTip(current)); return }
    if (current.tool !== 'serological' && current.tool !== 'syringe') return
    const held = currentHeld(current)
    if (held && held.volumeUl > EPS) {
      // 带余液一键弃去（D-83）：先把余液排入弃去区（与 onDispenseWaste 同款，记排液守恒），成功后再弃整支。
      const result = labStore.addLiquid({
        sourceKind: held.sourceKind,
        sourceUid: held.sourceUid,
        reagentId: held.reagentId,
        volumeUl: held.volumeUl,
        toolId: toolIdForSession(current),
        freshTool: held.freshIntake,
        toWaste: true,
      })
      if (!result.ok) { notice(result.message ?? '操作被拒绝'); return }
      const emptied = dispensed(current, result.transferredUl ?? held.volumeUl)
      commitSession(current.tool === 'serological' ? discardSerological(emptied) : discardSyringe(emptied))
      if (result.message) notice(result.message)
      return
    }
    commitSession(current.tool === 'serological' ? discardSerological(current) : discardSyringe(current))
  }

  const startReplay = (step: number) => {
    setReplayStep(step)
    setSession(selectTool(sessionRef.current, 'select'))
    setPointer(null)
    setDialog(null)
  }

  const exitReplay = () => {
    setReplayStep(null)
    setPlayheadTime(labStore.getCursor() * 1000)
  }

  const cursorPoint = pointer && canvasRef.current
    ? (() => {
        const rect = canvasRef.current.getBoundingClientRect()
        return { x: rect.left + pointer.x, y: rect.top + pointer.y }
      })()
    : null
  const hintPoint = cursorPoint
    ? {
        x: Math.min(cursorPoint.x + 16, window.innerWidth - 240),
        y: Math.min(cursorPoint.y + 16, window.innerHeight - 250),
      }
    : null

  return (
    <div className="app">
      <Toolbar canvasRef={canvasRef} />
      <div className="workspace">
        <ItemLibrary
          onDragStartItem={setExternalDragItem}
          onDragEndItem={() => setExternalDragItem(null)}
          onQuickAdd={quickAdd}
        />
        <ToolBar
          session={session}
          index={index}
          disabled={readOnly}
          onTool={onTool}
          onPipette={onPipette}
        />
        <main className="stage">
          <LabCanvas
            state={shownState}
            index={index}
            session={session}
            selectedUid={selectedUid}
            readOnly={readOnly}
            onSelect={setSelectedUid}
            onDropItem={dropItem}
            onMoveItem={moveItem}
            onLoadDevice={(deviceUid, containerUid, slotId) => apply(labStore.loadDevice(deviceUid, containerUid, slotId))}
            onUnloadDevice={(deviceUid, containerUid, slotId) => apply(labStore.unloadDevice(deviceUid, containerUid, slotId))}
            onAspirate={onAspirate}
            onDispense={onDispense}
            onDispenseWaste={onDispenseWaste}
            onDiscardTool={onDiscardTool}
            onDock={onDock}
            onPickPour={onPickPour}
            onPour={onPour}
            onRequestSeal={requestSeal}
            onRequestLabel={requestLabel}
            onRequestDiscard={requestDiscard}
            onItemContextMenu={(uid, x, y) => setContextMenu({ uid, x, y })}
            onSession={setSession}
            onRange={onRange}
            onVolume={onVolume}
            onNotice={notice}
            onPointer={setPointer}
            externalDragItem={externalDragItem}
            canvasRef={canvasRef}
            playheadTime={playheadTime}
          />
          {replayStep !== null && (
            <div className="replay-banner">
              <span>回放查看 · 第 {replayStep} 步（只读）</span>
              <button className="btn tiny primary" onClick={exitReplay}>退出回放</button>
            </div>
          )}
          {hintPoint && cursorPoint && !readOnly && session.tool !== 'select' && !dialog && (
            <>
              <ToolCursor session={session} x={cursorPoint.x} y={cursorPoint.y} />
              <FloatingHint
                session={session}
                index={index}
                x={hintPoint.x}
                y={hintPoint.y}
                onRange={onRange}
                onVolume={onVolume}
                onDiscardTool={onDiscardTool}
              />
            </>
          )}
          <div className="time-slider">
            <span>回放位置</span>
            <input
              type="range"
              min={0}
              max={state.actions.length}
              value={state.cursor}
              disabled={readOnly}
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
          state={shownState}
          selectedUid={selectedUid}
          readOnly={readOnly}
          onObserve={(note) => labStore.observe(selectedUid ?? undefined, note)}
          onWait={(sec) => labStore.wait(sec * 1000)}
          onRequestSeal={requestSeal}
          onRequestLabel={requestLabel}
          onNotice={notice}
          onRequestDiscard={requestDiscard}
        />
      </div>
      <Timeline
        readOnly={readOnly}
        onReplayView={startReplay}
        onAddWait={() => { if (!readOnly) setDialog({ kind: 'wait' }) }}
      />
      <StepDialogs
        dialog={dialog}
        index={index}
        instance={dialogInstance}
        onClose={() => setDialog(null)}
        onSeal={(uid, sealId) => { apply(labStore.toggleSeal(uid, sealId)); setDialog(null) }}
        onLabel={(uid, text, color) => { apply(labStore.label(uid, text, color)); setDialog(null) }}
        onWait={(durationSec, text) => { apply(labStore.waitNote(durationSec, text)); setDialog(null) }}
        onDiscard={(uid) => { apply(labStore.remove(uid)); setDialog(null); setSelectedUid(null) }}
      />
      {contextMenu && (() => {
        const item = state.instances.find((entry) => entry.uid === contextMenu.uid)
        const def = item?.defId ? index.containers.get(item.defId) : undefined
        if (!item) return null
        return (
          <>
            <div className="context-backdrop" onClick={() => setContextMenu(null)} />
            <div
              className="context-menu"
              style={{
                left: Math.min(contextMenu.x, window.innerWidth - 170),
                top: Math.min(contextMenu.y, window.innerHeight - 150),
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {def && (
                <>
                  <button onClick={() => { requestSeal(item.uid); setContextMenu(null) }}>
                    {item.capped ? '开盖' : '盖盖'}
                  </button>
                  <button onClick={() => { requestLabel(item.uid); setContextMenu(null) }}>贴标签</button>
                </>
              )}
              <button onClick={() => { requestDiscard(item.uid); setContextMenu(null) }}>弃去</button>
            </div>
          </>
        )
      })()}
      {message && <div className="toast">{message}</div>}
    </div>
  )
}
