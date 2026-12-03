import { useState } from 'react'
import { labStore } from '../engine/store'
import type { RuleDef } from '../domain/rules'
import { downloadBlob } from '../recorder/recorder'

/**
 * 反应规则管理（US-55/65、spec 5.3）：
 * 列表 / 新建编辑 / 校验保存到本地覆盖 / 恢复默认 / 导出。
 * 只产出规则数据，不执行用户代码（D-77）。
 */

interface Props {
  onClose: () => void
}

const OPERATIONS = [
  { value: 'addLiquid', label: '加入液体', needsAdded: true },
  { value: 'pour', label: '倾倒', needsAdded: true },
  { value: 'open', label: '开盖', needsAdded: false },
  { value: 'close', label: '封口', needsAdded: false },
  { value: 'loadDevice', label: '放入设备', needsAdded: false },
  { value: 'startDevice', label: '启动设备', needsAdded: false },
  { value: 'discard', label: '弃去', needsAdded: false },
] as const

const EFFECT_TYPES = [
  { value: 'noChange', label: '无变化' },
  { value: 'colorChange', label: '变色' },
  { value: 'bubbles', label: '气泡' },
  { value: 'text', label: '文字提示' },
] as const

interface EditorState {
  id: string
  name: string
  enabled: boolean
  operation: string
  addedKind: 'reagent' | 'mixture'
  addedReagentId: string
  addedAllOf: string
  targetAllOf: string
  effectType: string
  effectColor: string
  effectText: string
  effectDuration: number
}

function emptyEditor(): EditorState {
  return {
    id: '',
    name: '',
    enabled: true,
    operation: 'addLiquid',
    addedKind: 'reagent',
    addedReagentId: 'lb-broth',
    addedAllOf: '',
    targetAllOf: '',
    effectType: 'colorChange',
    effectColor: '#d64545',
    effectText: '',
    effectDuration: 2,
  }
}

function toRuleDef(state: EditorState): RuleDef {
  const trigger: Record<string, unknown> = { operation: state.operation }
  const op = OPERATIONS.find((item) => item.value === state.operation)
  if (op?.needsAdded) {
    trigger.added = state.addedKind === 'reagent'
      ? { kind: 'reagent', reagentId: state.addedReagentId.trim() }
      : {
          kind: 'mixture',
          allOf: state.addedAllOf.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean),
        }
  }
  const allOf = state.targetAllOf.split(/[,，\s]+/).map((s) => s.trim()).filter(Boolean)
  if (allOf.length > 0) trigger.target = { allOf }

  const effect: Record<string, unknown> = { type: state.effectType, durationSec: state.effectDuration }
  if (state.effectType === 'colorChange') effect.color = state.effectColor
  if (state.effectType === 'text') effect.text = state.effectText || '（无文字）'
  if (state.effectType === 'noChange') delete effect.durationSec

  return {
    id: state.id.trim() || `rule-${Date.now().toString(36)}`,
    name: state.name.trim(),
    enabled: state.enabled,
    trigger,
    effects: [effect],
  }
}

function fromRuleDef(rule: RuleDef): EditorState {
  const trigger = rule.trigger
  const operation = typeof trigger.operation === 'string' ? trigger.operation : 'addLiquid'
  const added = trigger.added as Record<string, unknown> | undefined
  const target = trigger.target as Record<string, unknown> | undefined
  const effect = rule.effects[0] as Record<string, unknown> | undefined
  return {
    id: rule.id,
    name: rule.name,
    enabled: rule.enabled !== false,
    operation,
    addedKind: added?.kind === 'mixture' ? 'mixture' : 'reagent',
    addedReagentId: typeof added?.reagentId === 'string' ? added.reagentId : 'lb-broth',
    addedAllOf: Array.isArray(added?.allOf) ? (added.allOf as string[]).join(', ') : '',
    targetAllOf: Array.isArray(target?.allOf) ? (target.allOf as string[]).join(', ') : '',
    effectType: typeof effect?.type === 'string' ? effect.type : 'colorChange',
    effectColor: typeof effect?.color === 'string' ? effect.color : '#d64545',
    effectText: typeof effect?.text === 'string' ? effect.text : '',
    effectDuration: typeof effect?.durationSec === 'number' ? effect.durationSec : 2,
  }
}

export function RulesPanel({ onClose }: Props) {
  const raw = labStore.getRawRuleSet()
  const source = labStore.getRuleSource()
  const [editing, setEditing] = useState<EditorState | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [message, setMessage] = useState('')

  const startNew = () => {
    setErrors([])
    setMessage('')
    setEditing(emptyEditor())
  }

  const startEdit = (rule: RuleDef) => {
    setErrors([])
    setMessage('')
    setEditing(fromRuleDef(rule))
  }

  const removeRule = (id: string) => {
    const next = raw.rules.filter((r) => r.id !== id)
    const result = labStore.saveRuleSetFromEditor(next)
    setMessage(result.message)
    if (result.errors) setErrors(result.errors)
  }

  const toggleRule = (rule: RuleDef) => {
    const next = raw.rules.map((r) => (r.id === rule.id ? { ...r, enabled: r.enabled === false } : r))
    const result = labStore.saveRuleSetFromEditor(next)
    setMessage(result.message)
    if (!result.ok && result.errors) setErrors(result.errors)
  }

  const saveEditor = () => {
    if (!editing) return
    if (!editing.name.trim()) {
      setErrors(['请填写规则名称'])
      return
    }
    const def = toRuleDef(editing)
    const exists = raw.rules.some((r) => r.id === def.id)
    const next = exists
      ? raw.rules.map((r) => (r.id === def.id ? def : r))
      : [...raw.rules, def]
    const result = labStore.saveRuleSetFromEditor(next)
    if (result.ok) {
      setEditing(null)
      setErrors([])
      setMessage(result.message)
    } else {
      setErrors(result.errors ?? [result.message])
    }
  }

  const restoreDefault = async () => {
    const result = await labStore.restoreDefaultRules()
    setMessage(result.message)
    setErrors([])
  }

  const exportRules = () => {
    const blob = new Blob([labStore.exportRulesJson()], { type: 'application/json' })
    downloadBlob(blob, `rules-${labStore.getRawRuleSet().ruleSetVersion}.json`)
    setMessage('已导出规则文件')
  }

  const sourceLabel = source === 'local' ? '本地已修改'
    : source === 'file' ? '站点默认' : '空规则集'

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal rules-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="反应规则">
        <div className="modal-title">反应规则</div>
        <p className="modal-desc">
          来源：{sourceLabel}（{raw.ruleSetVersion}）· 规则是数据不是代码，保存后立即生效
        </p>

        {!editing && (
          <>
            <div className="modal-row" style={{ justifyContent: 'space-between' }}>
              <button className="btn primary" onClick={startNew}>＋ 新建规则</button>
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn ghost" onClick={() => void restoreDefault()}>恢复默认</button>
                <button className="btn ghost" onClick={exportRules}>导出规则</button>
              </div>
            </div>

            <div className="rules-list">
              {raw.rules.length === 0 && (
                <div className="empty-hint">还没有规则，点「新建规则」开始</div>
              )}
              {raw.rules.map((rule) => (
                <div key={rule.id} className="rules-row" data-enabled={rule.enabled !== false ? '1' : '0'}>
                  <label className="hint" style={{ width: 'auto', display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={rule.enabled !== false}
                      onChange={() => toggleRule(rule)}
                      aria-label={`启用${rule.name}`}
                    />
                    启用
                  </label>
                  <span className="rules-name">{rule.name}</span>
                  <span className="hint mono">{rule.id}</span>
                  <button className="btn tiny" onClick={() => startEdit(rule)}>编辑</button>
                  <button className="btn tiny" onClick={() => removeRule(rule.id)}>删除</button>
                </div>
              ))}
            </div>
          </>
        )}

        {editing && (
          <div className="rules-editor">
            <div className="modal-row">
              <label htmlFor="rule-name">名称</label>
              <input
                id="rule-name"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="例如：甲加入含乙 → 变红"
              />
            </div>
            <div className="modal-row">
              <label htmlFor="rule-op">操作类型</label>
              <select
                id="rule-op"
                value={editing.operation}
                onChange={(e) => setEditing({ ...editing, operation: e.target.value })}
              >
                {OPERATIONS.map((op) => (
                  <option key={op.value} value={op.value}>{op.label}</option>
                ))}
              </select>
            </div>
            {OPERATIONS.find((op) => op.value === editing.operation)?.needsAdded && (
              <>
                <div className="modal-row">
                  <label>加入的是</label>
                  <label className="hint">
                    <input
                      type="radio"
                      name="added-kind"
                      checked={editing.addedKind === 'reagent'}
                      onChange={() => setEditing({ ...editing, addedKind: 'reagent' })}
                    />
                    {' '}某试剂
                  </label>
                  <label className="hint">
                    <input
                      type="radio"
                      name="added-kind"
                      checked={editing.addedKind === 'mixture'}
                      onChange={() => setEditing({ ...editing, addedKind: 'mixture' })}
                    />
                    {' '}混合物
                  </label>
                </div>
                {editing.addedKind === 'reagent' ? (
                  <div className="modal-row">
                    <label htmlFor="rule-added">试剂 id</label>
                    <input
                      id="rule-added"
                      value={editing.addedReagentId}
                      onChange={(e) => setEditing({ ...editing, addedReagentId: e.target.value })}
                      placeholder="lb-broth"
                    />
                  </div>
                ) : (
                  <div className="modal-row">
                    <label htmlFor="rule-mix">成分 id</label>
                    <input
                      id="rule-mix"
                      value={editing.addedAllOf}
                      onChange={(e) => setEditing({ ...editing, addedAllOf: e.target.value })}
                      placeholder="id1, id2"
                    />
                  </div>
                )}
              </>
            )}
            <div className="modal-row">
              <label htmlFor="rule-target">目标须含</label>
              <input
                id="rule-target"
                value={editing.targetAllOf}
                onChange={(e) => setEditing({ ...editing, targetAllOf: e.target.value })}
                placeholder="试剂 id，逗号分隔；可空"
              />
            </div>
            <div className="modal-row">
              <label htmlFor="rule-effect">表现</label>
              <select
                id="rule-effect"
                value={editing.effectType}
                onChange={(e) => setEditing({ ...editing, effectType: e.target.value })}
              >
                {EFFECT_TYPES.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </div>
            {editing.effectType === 'colorChange' && (
              <div className="modal-row">
                <label htmlFor="rule-color">颜色</label>
                <input
                  id="rule-color"
                  type="color"
                  value={editing.effectColor}
                  onChange={(e) => setEditing({ ...editing, effectColor: e.target.value })}
                />
              </div>
            )}
            {editing.effectType === 'text' && (
              <div className="modal-row">
                <label htmlFor="rule-text">文字</label>
                <input
                  id="rule-text"
                  value={editing.effectText}
                  onChange={(e) => setEditing({ ...editing, effectText: e.target.value })}
                  placeholder="观众看到的提示"
                />
              </div>
            )}
            {editing.effectType !== 'noChange' && (
              <div className="modal-row">
                <label htmlFor="rule-dur">持续秒</label>
                <input
                  id="rule-dur"
                  type="number"
                  min={0}
                  value={editing.effectDuration}
                  onChange={(e) => setEditing({ ...editing, effectDuration: Number(e.target.value) })}
                />
              </div>
            )}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setEditing(null)}>取消</button>
              <button className="btn ghost" onClick={() => { setErrors([]); setMessage('') }}>清空提示</button>
              <button className="btn primary" onClick={saveEditor}>保存</button>
            </div>
          </div>
        )}

        {errors.length > 0 && (
          <div className="rules-errors" role="alert">
            {errors.map((err) => <div key={err}>{err}</div>)}
          </div>
        )}
        {message && <div className="modal-hint" style={{ textAlign: 'left' }}>{message}</div>}

        {!editing && (
          <div className="modal-actions">
            <button className="btn ghost" onClick={onClose}>关闭</button>
          </div>
        )}
      </div>
    </div>
  )
}
