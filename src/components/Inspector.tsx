import { useEffect, useState } from 'react'
import type { ActionType, ItemInstance, LabState } from '../types'
import { ACTION_LABELS, ITEM_MAP } from '../data/items'
import { liquidColor } from '../canvas/palette'
import { labStore } from '../engine/store'
import { formatVolume } from '../domain/units'

interface Props {
  state: LabState
  selectedUid: string | null
  onObserve: (note: string) => void
  onWait: (seconds: number) => void
}

/**
 * 参数滑块：拖动过程中只改本地预览，松手才提交一条 SET_PARAM（BR-06）。
 */
function ParamSlider(props: {
  label: string
  unit: string
  min: number
  max: number
  step: number
  value: number
  onCommit: (value: number) => void
}) {
  const { label, unit, min, max, step, value, onCommit } = props
  const [local, setLocal] = useState(value)

  useEffect(() => { setLocal(value) }, [value])

  const commit = () => {
    if (local !== value) onCommit(local)
  }

  return (
    <div className="param-row">
      <div className="param-head">
        <span>{label}</span>
        <strong>{local} {unit}</strong>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={local}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  )
}

export function Inspector({ state, selectedUid, onObserve, onWait }: Props) {
  const [addMl, setAddMl] = useState('10')
  const [note, setNote] = useState('')
  const [waitSec, setWaitSec] = useState('5')
  const [reagentId, setReagentId] = useState('lb-broth')

  const instance: ItemInstance | undefined = state.instances.find((i) => i.uid === selectedUid)
  const def = instance ? ITEM_MAP[instance.itemId] : undefined
  const reagents = Object.values(ITEM_MAP).filter((i) => i.category === 'reagent')

  const showFeedback = (result: { ok: boolean; message?: string }) => {
    if (!result.ok) alert(result.message ?? '操作被拒绝')
    else if (result.message) alert(result.message)
  }

  const runAction = (type: ActionType) => {
    if (!instance || !def) return
    if (type === 'ADD') {
      // 只把输入交给命令层；合法性和原因都由命令层统一给出（BR-11）。
      showFeedback(labStore.add(instance.uid, reagentId, Number(addMl)))
      return
    }
    if (type === 'CAP') { showFeedback(labStore.toggleCap(instance.uid)); return }
    if (type === 'PARAM') return
    if (type === 'OBSERVE') {
      const text = note.trim() || `${def.shortName}：液面 ${formatVolume(instance.volumeUl)}`
      onObserve(text)
      setNote('')
      return
    }
    if (type === 'WAIT') {
      const sec = Number(waitSec)
      if (sec > 0) onWait(sec)
      return
    }
    if (type === 'REMOVE') { showFeedback(labStore.remove(instance.uid)); return }
    if (type === 'SHAKE' || type === 'CENTRIFUGE' || type === 'INCUBATE') {
      const deviceType = type
      const container = state.instances.find(
        (i) => ITEM_MAP[i.itemId]?.category === 'consumable' && i.uid !== instance.uid,
      )
      if (container) showFeedback(labStore.useDevice(deviceType, instance.uid, container.uid))
      else alert('实验台上还没有可放入的容器（如摇瓶或离心管）')
      return
    }
  }

  return (
    <aside className="inspector panel">
      <div className="panel-title">属性与操作</div>
      {!instance || !def ? (
        <div className="inspector-empty">
          <div className="empty-icon">◎</div>
          <p>点击实验台上的器材</p>
          <span>查看属性并执行操作</span>
        </div>
      ) : (
        <div className="inspector-body">
          <div className="selected-head">
            <div>
              <div className="selected-name">{def.name}</div>
              <div className="selected-desc">{def.desc}</div>
            </div>
          </div>

          <div className="prop-grid">
            {def.capacityUl !== undefined && (
              <>
                <div className="prop"><span>液面</span><strong>{formatVolume(instance.volumeUl)}</strong></div>
                <div className="prop"><span>容量</span><strong>{formatVolume(def.capacityUl)}</strong></div>
                <div className="prop span2">
                  <span>液体颜色</span>
                  <div className="color-chip" style={{ background: liquidColor(instance) }} />
                </div>
              </>
            )}
            <div className="prop"><span>状态</span><strong>{instance.capped ? '已盖盖' : '开口'}</strong></div>
            <div className="prop"><span>位置</span><strong>{Math.round(instance.x)}, {Math.round(instance.y)}</strong></div>
          </div>

          {instance.contents.length > 0 && (
            <div className="contents">
              <div className="sub-title">内容物</div>
              {instance.contents.map((c) => (
                <div key={c.reagentId} className="content-row">
                  <span>{ITEM_MAP[c.reagentId]?.shortName ?? c.reagentId}</span>
                  <strong>{formatVolume(c.volumeUl)}</strong>
                </div>
              ))}
            </div>
          )}

          {def.params?.map((p) => (
            <ParamSlider
              key={p.key}
              label={p.label}
              unit={p.unit}
              min={p.min}
              max={p.max}
              step={p.step}
              value={instance.params[p.key] ?? p.default}
              onCommit={(value) => showFeedback(labStore.setParam(instance.uid, p.key, value))}
            />
          ))}

          <div className="sub-title">加液</div>
          <div className="add-row">
            <select value={reagentId} onChange={(e) => setReagentId(e.target.value)} aria-label="选择试剂">
              {reagents.map((r) => <option key={r.id} value={r.id}>{r.shortName}</option>)}
            </select>
            <input
              type="number"
              min="0.1"
              step="0.5"
              value={addMl}
              onChange={(e) => setAddMl(e.target.value)}
              aria-label="体积"
            />
            <button className="btn primary" onClick={() => runAction('ADD')}>加入</button>
          </div>

          <div className="sub-title">操作</div>
          <div className="action-grid">
            {def.actions.filter((a) => a !== 'ADD' && a !== 'PARAM' && a !== 'MOVE').map((a) => (
              <button key={a} className="btn ghost" onClick={() => runAction(a)}>{ACTION_LABELS[a]}</button>
            ))}
          </div>

          <div className="sub-title">观察记录</div>
          <div className="note-row">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="写下观察到的现象…"
              onKeyDown={(e) => { if (e.key === 'Enter') runAction('OBSERVE') }}
            />
            <button className="btn ghost" onClick={() => runAction('OBSERVE')}>记录</button>
          </div>
          <div className="note-row">
            <input
              type="number"
              min="1"
              value={waitSec}
              onChange={(e) => setWaitSec(e.target.value)}
              aria-label="等待秒数"
            />
            <button className="btn ghost" onClick={() => runAction('WAIT')}>等待秒</button>
          </div>
        </div>
      )}
    </aside>
  )
}
