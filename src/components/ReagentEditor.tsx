import { useEffect, useState } from 'react'
import type { ReagentDef } from '../domain/types'
import { labStore, REAGENT_ID_PATTERN } from '../engine/store'
import { CopyIdButton } from './ReagentPicker'

interface Props {
  /** null=新建；否则编辑该自定义试剂。 */
  editing: ReagentDef | null
  onClose: () => void
}

const APPEARANCES: { value: ReagentDef['appearance']; label: string }[] = [
  { value: 'clear', label: '澄清' },
  { value: 'slightlyTurbid', label: '微浑' },
  { value: 'turbid', label: '浑浊' },
  { value: 'viscous', label: '黏稠' },
]

/**
 * 试剂编辑器（US-03/04、TC-API-CUSTOM-001）：
 * 名称、颜色、瓶装量、外观，带实时预览；保存后器材库与台上引用同步更新。
 */
export function ReagentEditor({ editing, onClose }: Props) {
  const [name, setName] = useState(editing?.name ?? '')
  const [code, setCode] = useState('')
  const [color, setColor] = useState(editing?.color ?? '#7fb3e0')
  const [volumeMl, setVolumeMl] = useState(String((editing?.bottleVolumeUl ?? 500_000) / 1000))
  const [appearance, setAppearance] = useState<ReagentDef['appearance']>(editing?.appearance ?? 'clear')
  const [desc, setDesc] = useState(editing?.desc ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    setName(editing?.name ?? '')
    setCode('')
    setColor(editing?.color ?? '#7fb3e0')
    setVolumeMl(String((editing?.bottleVolumeUl ?? 500_000) / 1000))
    setAppearance(editing?.appearance ?? 'clear')
    setDesc(editing?.desc ?? '')
    setError('')
  }, [editing])

  const save = () => {
    const ruleCode = editing ? '' : code.trim()
    if (ruleCode) {
      if (!REAGENT_ID_PATTERN.test(ruleCode)) {
        setError('规则代号只能包含小写字母、数字和短横线（例如 my-reagent-1）')
        return
      }
      if (!labStore.isReagentIdAvailable(ruleCode)) {
        setError(`规则代号「${ruleCode}」已被占用，请换一个`)
        return
      }
    }
    const volumeMlNumber = Number(volumeMl)
    const explicitId = editing ? editing.id : (ruleCode || undefined)
    const result = labStore.saveCustomReagent({
      id: explicitId,
      name,
      color,
      appearance,
      bottleVolumeUl: Math.round(volumeMlNumber * 1000),
      desc,
    })
    if (!result.ok) {
      setError(result.message)
      return
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-title">{editing ? '编辑自定义试剂' : '新建试剂'}</div>

        <div className="modal-row">
          <label htmlFor="reagent-name">名称</label>
          <input
            id="reagent-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：溴酚蓝指示剂"
            autoFocus
          />
        </div>

        {editing ? (
          <div className="modal-row">
            <label>规则 id</label>
            <span className="mono" id="reagent-id">{editing.id}</span>
            <span className="hint">编辑既有试剂不改 id（避免旧规则失效）</span>
            <CopyIdButton id={editing.id} />
          </div>
        ) : (
          <div className="modal-row">
            <label htmlFor="reagent-code">规则代号</label>
            <input
              id="reagent-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="可选，留空自动生成"
            />
            <span className="hint">写规则时使用的 id；限小写字母/数字/短横线</span>
          </div>
        )}

        <div className="modal-row">
          <label htmlFor="reagent-color">颜色</label>
          <input
            id="reagent-color"
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            style={{ width: 48, height: 28, padding: 0, border: 'none', background: 'none' }}
          />
          <span className="hint">{color}</span>
          {/* 实时预览：瓶身与液体同色（US-03 瓶身与液体颜色一致） */}
          <span
            aria-label="颜色预览"
            style={{
              marginLeft: 'auto', width: 34, height: 44, borderRadius: '6px 6px 8px 8px',
              background: `linear-gradient(180deg, ${color} 30%, ${color} 100%)`,
              border: '1px solid rgba(45,70,90,0.35)', boxShadow: 'inset 0 0 0 3px rgba(255,255,255,0.35)',
            }}
          />
        </div>

        <div className="modal-row">
          <label htmlFor="reagent-volume">瓶装量（mL）</label>
          <input
            id="reagent-volume"
            type="number"
            min={1}
            max={10000}
            value={volumeMl}
            onChange={(e) => setVolumeMl(e.target.value)}
          />
        </div>

        <div className="modal-row">
          <label htmlFor="reagent-appearance">外观</label>
          <select
            id="reagent-appearance"
            value={appearance}
            onChange={(e) => setAppearance(e.target.value as ReagentDef['appearance'])}
          >
            {APPEARANCES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>

        <div className="modal-row">
          <label htmlFor="reagent-desc">说明</label>
          <input
            id="reagent-desc"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="可选"
          />
        </div>

        {error && <div className="modal-hint" style={{ color: '#B42318' }}>{error}</div>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn primary" onClick={save} disabled={!name.trim()}>保存</button>
        </div>
      </div>
    </div>
  )
}
