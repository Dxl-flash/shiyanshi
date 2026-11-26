import { useState } from 'react'
import type { ContentPackIndex } from '../domain/types'
import type { ItemInstance } from '../types'
import { ITEM_MAP } from '../data/items'
import { formatVolume } from '../domain/units'

export type DialogState =
  | { kind: 'seal'; uid: string }
  | { kind: 'label'; uid: string }
  | { kind: 'wait' }
  | { kind: 'discard'; uid: string }
  | null

interface Props {
  dialog: DialogState
  index: ContentPackIndex
  instance?: ItemInstance
  onClose: () => void
  onSeal: (uid: string, sealId: string) => void
  onLabel: (uid: string, text: string, color: string) => void
  onWait: (durationSec: number, text: string) => void
  onDiscard: (uid: string) => void
}

export function StepDialogs({
  dialog, index, instance, onClose, onSeal, onLabel, onWait, onDiscard,
}: Props) {
  if (!dialog) return null
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {dialog.kind === 'seal' && (
          <SealDialog uid={dialog.uid} index={index} instance={instance} onClose={onClose} onConfirm={onSeal} />
        )}
        {dialog.kind === 'label' && (
          <LabelDialog uid={dialog.uid} instance={instance} onClose={onClose} onConfirm={onLabel} />
        )}
        {dialog.kind === 'wait' && <WaitDialog onClose={onClose} onConfirm={onWait} />}
        {dialog.kind === 'discard' && (
          <DiscardDialog uid={dialog.uid} instance={instance} onClose={onClose} onConfirm={onDiscard} />
        )}
      </div>
    </div>
  )
}

function SealDialog({
  uid, index, instance, onClose, onConfirm,
}: {
  uid: string
  index: ContentPackIndex
  instance?: ItemInstance
  onClose: () => void
  onConfirm: (uid: string, sealId: string) => void
}) {
  const containerDef = instance?.defId ? index.containers.get(instance.defId) : undefined
  const [sealId, setSealId] = useState(instance?.sealId ?? containerDef?.defaultSealId ?? 'screw-cap')
  return (
    <>
      <div className="modal-title">选择封口类型</div>
      <p className="modal-desc">一次性封口（透气膜、封口膜、铝箔）揭开即作废，重新封口会用新的一份。</p>
      <div className="modal-row">
        <label htmlFor="seal-select">封口</label>
        <select id="seal-select" value={sealId} onChange={(e) => setSealId(e.target.value)}>
          {[...index.seals.values()].map((seal) => (
            <option key={seal.id} value={seal.id}>{seal.name}{seal.singleUse ? '（一次性）' : ''}</option>
          ))}
        </select>
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={() => onConfirm(uid, sealId)}>确定</button>
      </div>
    </>
  )
}

function LabelDialog({
  uid, instance, onClose, onConfirm,
}: {
  uid: string
  instance?: ItemInstance
  onClose: () => void
  onConfirm: (uid: string, text: string, color: string) => void
}) {
  const [text, setText] = useState(instance?.label ?? '')
  const [color, setColor] = useState('#f0b96b')
  return (
    <>
      <div className="modal-title">贴标签</div>
      <p className="modal-desc">标签会显示在容器上，并随容器移动。文字留空表示清除标签。</p>
      <div className="modal-row">
        <label htmlFor="label-text">文字</label>
        <input id="label-text" value={text} maxLength={12} onChange={(e) => setText(e.target.value)} placeholder="实验组 1" />
      </div>
      <div className="modal-row">
        <label htmlFor="label-color">颜色</label>
        <input id="label-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={() => onConfirm(uid, text, color)}>确定</button>
      </div>
    </>
  )
}

function WaitDialog({ onClose, onConfirm }: {
  onClose: () => void
  onConfirm: (durationSec: number, text: string) => void
}) {
  const [amount, setAmount] = useState('12')
  const [unit, setUnit] = useState('3600')
  const [text, setText] = useState('37 ℃ 摇床培养')
  return (
    <>
      <div className="modal-title">添加等待说明</div>
      <p className="modal-desc">这只是给观众看的说明步骤，软件不计算实验时间、不倒计时。</p>
      <div className="modal-row">
        <label htmlFor="wait-amount">时长</label>
        <input id="wait-amount" type="number" min="0.1" step="0.5" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <select value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="时长单位">
          <option value="1">秒</option>
          <option value="60">分钟</option>
          <option value="3600">小时</option>
        </select>
      </div>
      <div className="modal-row">
        <label htmlFor="wait-text">说明</label>
        <input id="wait-text" value={text} onChange={(e) => setText(e.target.value)} placeholder="37 ℃ 摇床培养" />
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button
          className="btn primary"
          onClick={() => {
            const value = Number(amount) * Number(unit)
            if (Number.isFinite(value) && value > 0) onConfirm(Math.round(value), text.trim() || '等待')
          }}
        >
          确定
        </button>
      </div>
    </>
  )
}

function DiscardDialog({
  uid, instance, onClose, onConfirm,
}: {
  uid: string
  instance?: ItemInstance
  onClose: () => void
  onConfirm: (uid: string) => void
}) {
  const def = instance ? ITEM_MAP[instance.itemId] : undefined
  const hasContent = Boolean(instance && (instance.volumeUl > 0 || instance.contents.length > 0))
  return (
    <>
      <div className="modal-title">弃去器材</div>
      <p className="modal-desc">
        确定把「{def?.shortName ?? '这个器材'}」放进弃去区吗？
        {hasContent && instance ? ` 里面还有 ${formatVolume(instance.volumeUl)} 液体。` : ''}
        弃去后不能找回。
      </p>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose}>取消</button>
        <button className="btn primary" onClick={() => onConfirm(uid)}>弃去</button>
      </div>
    </>
  )
}
