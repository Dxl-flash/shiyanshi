import { useEffect, useState } from 'react'
import type { ItemInstance, LabState } from '../types'
import { ITEM_MAP } from '../data/items'
import { liquidColor } from '../canvas/palette'
import { labStore } from '../engine/store'
import { formatVolume } from '../domain/units'
import {
  DISPLAY_SCALE_UI_MAX,
  DISPLAY_SCALE_UI_MIN,
  DISPLAY_SCALE_UI_STEP,
} from '../domain/types'

interface Props {
  state: LabState
  selectedUid: string | null
  readOnly: boolean
  onObserve: (note: string) => void
  onWait: (seconds: number) => void
  onRequestSeal: (uid: string) => void
  onRequestLabel: (uid: string) => void
  onNotice: (message: string) => void
  onRequestDiscard: (uid: string) => void
}

function ParamSlider(props: {
  label: string
  unit: string
  min: number
  max: number
  step: number
  value: number
  disabled: boolean
  onCommit: (value: number) => void
}) {
  const { label, unit, min, max, step, value, disabled, onCommit } = props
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
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={local}
        disabled={disabled}
        onChange={(e) => setLocal(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
    </div>
  )
}

export function Inspector({
  state, selectedUid, readOnly, onObserve, onWait, onRequestSeal, onRequestLabel, onNotice, onRequestDiscard,
}: Props) {
  const index = labStore.getIndex()
  const [addMl, setAddMl] = useState('10')
  const [note, setNote] = useState('')
  const [waitSec, setWaitSec] = useState('5')
  const [reagentId, setReagentId] = useState('lb-broth')

  const instance: ItemInstance | undefined = state.instances.find((i) => i.uid === selectedUid)
  const def = instance ? ITEM_MAP[instance.itemId] : undefined
  const reagents = Object.values(ITEM_MAP).filter((i) => i.category === 'reagent')
  const equipmentDef = instance?.defId ? index.equipment.get(instance.defId) : undefined
  const containerDef = instance?.defId ? index.containers.get(instance.defId) : undefined
  const seal = instance?.sealId ? index.seals.get(instance.sealId) : undefined

  const showFeedback = (result: { ok: boolean; message?: string }) => {
    if (result.message) onNotice(result.message)
  }

  const toggleSeal = () => {
    if (!instance) return
    onRequestSeal(instance.uid)
  }

  if (instance && !def) {
    // 定义被删后的未知实例（US-57、BR-21）：可选中、可弃去，依赖操作被阻止。
    return (
      <aside className="inspector panel">
        <div className="panel-title">属性与操作</div>
        <div className="inspector-empty">
          <div className="empty-icon">⚠</div>
          <p>未知器材</p>
          <span>该定义已被删除；可弃去，不能加液/开盖等</span>
          <div style={{ marginTop: 14 }}>
            <button
              className="btn ghost"
              disabled={readOnly}
              onClick={() => onRequestDiscard(instance.uid)}
            >
              弃去
            </button>
          </div>
        </div>
      </aside>
    )
  }

  if (!instance || !def) {
    return (
      <aside className="inspector panel">
        <div className="panel-title">属性与操作</div>
        <div className="inspector-empty">
          <div className="empty-icon">◎</div>
          <p>点击实验台上的器材</p>
          <span>查看属性并执行操作</span>
        </div>
      </aside>
    )
  }

  const hostedContainers = equipmentDef
    ? state.instances.filter((item) => item.hostId === instance.uid)
    : []

  return (
    <aside className="inspector panel">
      <div className="panel-title">属性与操作</div>
      <div className="inspector-body">
        <div className="selected-head">
          <div>
            <div className="selected-name">{def.name}</div>
            <div className="selected-desc">{def.desc}</div>
          </div>
        </div>

        {containerDef && (
          <>
            <div className="prop-grid">
              <div className="prop"><span>液面</span><strong>{formatVolume(instance.volumeUl)}</strong></div>
              <div className="prop"><span>容量</span><strong>{formatVolume(containerDef.capacityUl)}</strong></div>
              <div className="prop span2">
                <span>液体颜色</span>
                <div
                  className="color-chip"
                  style={{ background: instance.volumeUl > 0 ? liquidColor(instance) : 'transparent' }}
                  title={instance.volumeUl > 0 ? undefined : '空'}
                />
              </div>
              <div className="prop"><span>封口</span><strong>{instance.capped ? (seal?.name ?? '已盖盖') : '开口'}</strong></div>
              <div className="prop"><span>标签</span><strong>{instance.label || '无'}</strong></div>
              <div className="prop"><span>位置</span><strong>{Math.round(instance.x)}, {Math.round(instance.y)}</strong></div>
            </div>

            <ParamSlider
              label="显示大小"
              unit="×"
              min={DISPLAY_SCALE_UI_MIN}
              max={DISPLAY_SCALE_UI_MAX}
              step={DISPLAY_SCALE_UI_STEP}
              value={instance.displayScale ?? 1}
              disabled={readOnly}
              onCommit={(value) => showFeedback(labStore.setDisplayScale(instance.uid, value))}
            />

            <div className="action-grid">
              <button className="btn ghost" onClick={toggleSeal} disabled={readOnly}>
                {instance.capped ? '开盖' : '盖盖'}
              </button>
              <button className="btn ghost" onClick={() => onRequestLabel(instance.uid)} disabled={readOnly}>
                贴标签
              </button>
            </div>

            {instance.contents.length > 0 && (
              <div className="contents">
                <div className="sub-title">内容物</div>
                {instance.contents.map((part) => (
                  <div key={part.reagentId} className="content-row">
                    <span>{ITEM_MAP[part.reagentId]?.shortName ?? part.reagentId}</span>
                    <strong>{formatVolume(part.volumeUl)}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="sub-title">面板加液（精确输入）</div>
            <div className="add-row">
              <select value={reagentId} onChange={(e) => setReagentId(e.target.value)} aria-label="选择试剂" disabled={readOnly}>
                {reagents.map((r) => (
                  <option key={r.id} value={r.id}>{r.shortName}（{r.id}）</option>
                ))}
              </select>
              <input
                type="number"
                min="0.1"
                step="0.5"
                value={addMl}
                onChange={(e) => setAddMl(e.target.value)}
                aria-label="体积"
                disabled={readOnly}
              />
              <button
                className="btn primary"
                disabled={readOnly}
                onClick={() => showFeedback(labStore.add(instance.uid, reagentId, Number(addMl)))}
              >
                加入
              </button>
            </div>
          </>
        )}

        {equipmentDef && (
          <>
            <div className="prop-grid">
              <div className="prop"><span>状态</span><strong className={instance.running ? 'running-text' : ''}>{instance.running ? '运行中' : '待机'}</strong></div>
              <div className="prop"><span>已装</span><strong>{hostedContainers.length} / {equipmentDef.slots.length}</strong></div>
            </div>
            {equipmentDef.params.map((param) => (
              <ParamSlider
                key={param.key}
                label={param.label}
                unit={param.unit}
                min={param.min}
                max={param.max}
                step={param.step}
                value={instance.params[param.key] ?? param.default}
                disabled={readOnly}
                onCommit={(value) => showFeedback(labStore.setParam(instance.uid, param.key, value))}
              />
            ))}
            <div className="action-grid">
              <button
                className="btn primary"
                disabled={readOnly || instance.running}
                onClick={() => showFeedback(labStore.startDevice(instance.uid))}
              >
                启动
              </button>
              <button
                className="btn ghost"
                disabled={readOnly || !instance.running}
                onClick={() => showFeedback(labStore.stopDevice(instance.uid))}
              >
                停止
              </button>
            </div>
            <div className="sub-title">槽位</div>
            <div className="slot-list">
              {equipmentDef.slots.map((slot) => {
                const occupant = hostedContainers.find((item) => item.slotId === slot.id)
                return (
                  <div key={slot.id} className="slot-row">
                    <span className="slot-name">{slot.id}</span>
                    <span className="slot-occupant">
                      {occupant ? (ITEM_MAP[occupant.itemId]?.shortName ?? occupant.itemId) : '空'}
                    </span>
                    {occupant && (
                      <button
                        className="btn tiny ghost"
                        disabled={readOnly || instance.running}
                        onClick={() => showFeedback(labStore.unloadDevice(instance.uid, occupant.uid, slot.id))}
                      >
                        取出
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="inspector-tip">把容器拖到槽位即可装入；运行中不能取出或移动。</div>
          </>
        )}

        <div className="sub-title">观察记录</div>
        <div className="note-row">
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="写下观察到的现象…"
            disabled={readOnly}
            onKeyDown={(e) => { if (e.key === 'Enter' && !readOnly) { onObserve(note.trim() || `${def.shortName}：液面 ${formatVolume(instance.volumeUl)}`); setNote('') } }}
          />
          <button
            className="btn ghost"
            disabled={readOnly}
            onClick={() => { onObserve(note.trim() || `${def.shortName}：液面 ${formatVolume(instance.volumeUl)}`); setNote('') }}
          >
            记录
          </button>
        </div>
        <div className="note-row">
          <input
            type="number"
            min="1"
            value={waitSec}
            onChange={(e) => setWaitSec(e.target.value)}
            aria-label="等待秒数"
            disabled={readOnly}
          />
          <button className="btn ghost" disabled={readOnly} onClick={() => { const sec = Number(waitSec); if (sec > 0) onWait(sec) }}>
            等待秒
          </button>
        </div>
      </div>
    </aside>
  )
}
