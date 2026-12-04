import { useState } from 'react'
import { labStore, useLabState } from '../engine/store'
import type { RuleDef } from '../domain/rules'
import { downloadBlob } from '../recorder/recorder'
import { ReagentPicker } from './ReagentPicker'

/**
 * 反应规则管理（US-55/65、spec 5.3）：
 * 列表 / 新建编辑 / 校验保存到本地覆盖 / 恢复默认 / 导出。
 * 只产出规则数据，不执行用户代码（D-77）。
 *
 * v1.1 规则 UX：
 * - 试剂选择统一用可搜索选择器，显示「名称（id）」；可手动输入未知 id。
 * - 加入物两种语义：恰好只有这一种（kind=reagent）/ 至少含全部组分（kind=mixture）。
 * - 目标主条件是「操作前已含（全部）」（target.allOf）；anyOf/noneOf/everAdded
 *   保留在高级折叠中，编辑旧规则时原样保存。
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

const TARGET_KEYS = ['allOf', 'anyOf', 'noneOf', 'everAdded'] as const

interface EditorState {
  id: string
  name: string
  enabled: boolean
  operation: string
  addedKind: 'reagent' | 'mixture'
  addedReagentId: string
  addedAllOf: string[]
  targetAllOf: string[]
  /** null = 旧规则没有该字段；数组 = 原样保留（含空数组）。 */
  targetAnyOf: string[] | null
  targetNoneOf: string[] | null
  targetEverAdded: string[] | null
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
    addedAllOf: [],
    targetAllOf: [],
    targetAnyOf: null,
    targetNoneOf: null,
    targetEverAdded: null,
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
      : { kind: 'mixture', allOf: [...state.addedAllOf] }
  }

  // 无损保留目标高级字段：null 表示原文没有该键，不写出。
  const target: Record<string, unknown> = {}
  if (state.targetAllOf.length > 0) target.allOf = [...state.targetAllOf]
  if (state.targetAnyOf !== null) target.anyOf = [...state.targetAnyOf]
  if (state.targetNoneOf !== null) target.noneOf = [...state.targetNoneOf]
  if (state.targetEverAdded !== null) target.everAdded = [...state.targetEverAdded]
  if (Object.keys(target).length > 0) trigger.target = target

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

function asStringArray(value: unknown): string[] | null {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
    ? [...value]
    : null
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
    addedAllOf: asStringArray(added?.allOf) ?? [],
    targetAllOf: asStringArray(target?.allOf) ?? [],
    targetAnyOf: asStringArray(target?.anyOf),
    targetNoneOf: asStringArray(target?.noneOf),
    targetEverAdded: asStringArray(target?.everAdded),
    effectType: typeof effect?.type === 'string' ? effect.type : 'colorChange',
    effectColor: typeof effect?.color === 'string' ? effect.color : '#d64545',
    effectText: typeof effect?.text === 'string' ? effect.text : '',
    effectDuration: typeof effect?.durationSec === 'number' ? effect.durationSec : 2,
  }
}

/** 规则引用的全部试剂 id（列表展示用）。 */
function ruleReferenceIds(rule: RuleDef): string[] {
  const ids = new Set<string>()
  const added = rule.trigger.added as Record<string, unknown> | undefined
  if (typeof added?.reagentId === 'string') ids.add(added.reagentId)
  const addedAllOf = asStringArray(added?.allOf)
  if (addedAllOf) addedAllOf.forEach((id) => ids.add(id))
  const target = rule.trigger.target as Record<string, unknown> | undefined
  for (const key of TARGET_KEYS) {
    const list = asStringArray(target?.[key])
    if (list) list.forEach((id) => ids.add(id))
  }
  return [...ids]
}

export function RulesPanel({ onClose }: Props) {
  useLabState()
  const raw = labStore.getRawRuleSet()
  const source = labStore.getRuleSource()
  const reagents = labStore.listReagents()
  const reagentById = new Map(reagents.map((reagent) => [reagent.id, reagent]))
  const [editing, setEditing] = useState<EditorState | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [message, setMessage] = useState('')

  const displayName = (id: string): string => {
    const reagent = reagentById.get(id)
    return reagent ? `${reagent.name}（${id}）` : id
  }

  const describeEffect = (state: EditorState): string => {
    const seconds = `${state.effectDuration} 秒`
    switch (state.effectType) {
      case 'noChange':
        return '无变化'
      case 'colorChange':
        return `变色（${state.effectColor}）${seconds}`
      case 'bubbles':
        return `气泡 ${seconds}`
      case 'text':
        return `文字「${state.effectText || '（无文字）'}」${seconds}`
      default:
        return state.effectType
    }
  }

  const describeAdvanced = (state: EditorState): string => {
    const parts: string[] = []
    if (state.targetAnyOf && state.targetAnyOf.length > 0) {
      parts.push(`任一含 ${state.targetAnyOf.map(displayName).join('、')}`)
    }
    if (state.targetNoneOf && state.targetNoneOf.length > 0) {
      parts.push(`不含 ${state.targetNoneOf.map(displayName).join('、')}`)
    }
    if (state.targetEverAdded && state.targetEverAdded.length > 0) {
      parts.push(`曾经加入过 ${state.targetEverAdded.map(displayName).join('、')}`)
    }
    return parts.join('，')
  }

  const previewSentence = (state: EditorState): string => {
    const op = OPERATIONS.find((item) => item.value === state.operation)
    const targetPhrase = state.targetAllOf.length > 0
      ? `操作前已含 ${state.targetAllOf.map(displayName).join('、')}`
      : '任意目标容器'

    let actionPhrase: string
    if (op?.needsAdded) {
      const verb = state.operation === 'pour' ? '倒入' : '加入'
      if (state.addedKind === 'reagent') {
        const reagent = state.addedReagentId ? displayName(state.addedReagentId) : '（未选择试剂）'
        actionPhrase = `把恰好只有「${reagent}」的液体${verb}`
      } else {
        const parts = state.addedAllOf.length > 0
          ? state.addedAllOf.map(displayName).join('、')
          : '（未选择组分）'
        actionPhrase = `把至少含「${parts}」的液体${verb}`
      }
    } else {
      actionPhrase = op?.label ?? state.operation
    }

    const advanced = describeAdvanced(state)
    return `当【${actionPhrase}】【${targetPhrase}】时 → ${describeEffect(state)}${advanced ? `；另需：${advanced}` : ''}`
  }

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
    const op = OPERATIONS.find((item) => item.value === editing.operation)
    if (op?.needsAdded) {
      if (editing.addedKind === 'reagent' && !editing.addedReagentId.trim()) {
        setErrors(['请选择「加入的液体恰好只有这一种」的试剂'])
        return
      }
      if (editing.addedKind === 'mixture' && editing.addedAllOf.length === 0) {
        setErrors(['请至少选择一种「至少含」的组分'])
        return
      }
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
              {raw.rules.map((rule) => {
                const refs = ruleReferenceIds(rule)
                return (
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
                    <div className="rules-main">
                      <span className="rules-name">{rule.name}</span>
                      {refs.length > 0 && (
                        <span className="rules-refs">引用：{refs.map(displayName).join('、')}</span>
                      )}
                    </div>
                    <span className="hint mono">{rule.id}</span>
                    <button className="btn tiny" onClick={() => startEdit(rule)}>编辑</button>
                    <button className="btn tiny" onClick={() => removeRule(rule.id)}>删除</button>
                  </div>
                )
              })}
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
                <div className="rule-field">
                  <div className="rule-label">加入的液体</div>
                  <label className="radio-line">
                    <input
                      type="radio"
                      name="rule-added-kind"
                      checked={editing.addedKind === 'reagent'}
                      onChange={() => setEditing({ ...editing, addedKind: 'reagent' })}
                    />
                    {' '}恰好只有这一种试剂
                  </label>
                  <label className="radio-line">
                    <input
                      type="radio"
                      name="rule-added-kind"
                      checked={editing.addedKind === 'mixture'}
                      onChange={() => setEditing({ ...editing, addedKind: 'mixture' })}
                    />
                    {' '}至少含以下全部组分
                  </label>
                </div>

                {editing.addedKind === 'reagent' ? (
                  <div className="rule-field">
                    <ReagentPicker
                      options={reagents}
                      selected={editing.addedReagentId ? [editing.addedReagentId] : []}
                      onChange={(ids) => setEditing({ ...editing, addedReagentId: ids[0] ?? '' })}
                      ariaLabel="加入的试剂"
                      placeholder="搜索试剂名称或 id，回车选择"
                    />
                    <p className="field-note">「恰好」= 源里只有这一种；含它的混合物不会命中。</p>
                  </div>
                ) : (
                  <div className="rule-field">
                    <ReagentPicker
                      options={reagents}
                      selected={editing.addedAllOf}
                      onChange={(ids) => setEditing({ ...editing, addedAllOf: ids })}
                      multiple
                      ariaLabel="加入物至少含组分"
                      placeholder="搜索并添加组分，可多选"
                    />
                    <p className="field-note">源里可以多出其他成分，只要这些组分都在就算命中。</p>
                  </div>
                )}
              </>
            )}

            <div className="rule-field">
              <div className="rule-label" id="rule-target-label">操作前，目标容器已含（全部）</div>
              <ReagentPicker
                options={reagents}
                selected={editing.targetAllOf}
                onChange={(ids) => setEditing({ ...editing, targetAllOf: ids })}
                multiple
                ariaLabel="操作前目标已含"
                placeholder="搜索并添加目标已有试剂，可多选"
              />
              <p className="field-note">判断发生在操作前；本次加入的液体不算目标已有成分。</p>
            </div>

            <details className="rules-advanced">
              <summary>高级目标条件（anyOf / noneOf / everAdded）</summary>
              <p className="field-note">
                旧规则或手写文件里的字段；不改动会原样保存。这里的条件与「操作前已含」同时满足才命中。
              </p>
              <div className="rule-field">
                <div className="rule-label">任一含（anyOf）</div>
                <ReagentPicker
                  options={reagents}
                  selected={editing.targetAnyOf ?? []}
                  onChange={(ids) => setEditing({ ...editing, targetAnyOf: ids })}
                  multiple
                  ariaLabel="目标任一含"
                />
              </div>
              <div className="rule-field">
                <div className="rule-label">不含（noneOf）</div>
                <ReagentPicker
                  options={reagents}
                  selected={editing.targetNoneOf ?? []}
                  onChange={(ids) => setEditing({ ...editing, targetNoneOf: ids })}
                  multiple
                  ariaLabel="目标不含"
                />
              </div>
              <div className="rule-field">
                <div className="rule-label">曾经加入过（everAdded）</div>
                <ReagentPicker
                  options={reagents}
                  selected={editing.targetEverAdded ?? []}
                  onChange={(ids) => setEditing({ ...editing, targetEverAdded: ids })}
                  multiple
                  ariaLabel="目标曾经加入"
                />
              </div>
            </details>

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

            <div className="rules-preview" role="status" aria-live="polite">
              <span className="hint">预览：</span>
              {previewSentence(editing)}
            </div>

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