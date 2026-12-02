import type { Action, ContentPackIndex, ContentPart, DomainState, InstanceState } from './types'
import { containerDefOf, findInstance, isContainer, replaceInstance } from './state'
import { validateEffect, type EffectSpec } from '../canvas/effects'

/**
 * 规则引擎（spec 6.6、data-formats §3、第 6 步）。
 *
 * - 规则是配置数据：加载时校验（E-001～E-012），单条错误只跳过自身（BR-12）。
 * - 匹配用动作执行前的状态（discard 时对象还在）；状态类表现写回执行后的
 *   DomainState；纯视觉表现返回给调用方 startEffect（BR-19：不进存档）。
 * - 确定性：同一步、同一批规则，每次回放结果相同（无随机）。
 */

export interface RuleDef {
  id: string
  name: string
  enabled?: boolean
  trigger: Record<string, unknown>
  effects: Array<Record<string, unknown>>
}

export interface RuleSet {
  formatVersion: 1
  ruleSetVersion: string
  rules: RuleDef[]
}

export interface RuleSetLoadResult {
  ruleSet: RuleSet
  errors: string[]
}

/** 纯视觉表现请求：由 store 写入 effects 状态机。 */
export interface VisualEffectRequest {
  uid: string
  spec: EffectSpec
}

export interface RuleApplyResult {
  state: DomainState
  matchedRuleIds: string[]
  visualEffects: VisualEffectRequest[]
}

export const EMPTY_RULE_SET: RuleSet = {
  formatVersion: 1,
  ruleSetVersion: 'none',
  rules: [],
}

/** 首版 7 种可触发操作（spec 6.6、data-formats 3.3）。 */
export const TRIGGER_OPERATIONS = [
  'addLiquid',
  'pour',
  'open',
  'close',
  'loadDevice',
  'startDevice',
  'discard',
] as const

export type TriggerOperation = (typeof TRIGGER_OPERATIONS)[number]

const OPERATION_BY_ACTION: Partial<Record<Action['type'], TriggerOperation>> = {
  ADD_LIQUID: 'addLiquid',
  POUR: 'pour',
  OPEN: 'open',
  CLOSE: 'close',
  LOAD_DEVICE: 'loadDevice',
  START_DEVICE: 'startDevice',
  DISCARD: 'discard',
}

/** addLiquid / pour 必须带 added。 */
const REQUIRES_ADDED: ReadonlySet<TriggerOperation> = new Set<TriggerOperation>(['addLiquid', 'pour'])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

// ---------------------------------------------------------------------------
// 加载与校验（E-001～E-012）
// ---------------------------------------------------------------------------

function validateTriggerShape(ruleId: string, trigger: unknown): string | null {
  if (!isRecord(trigger)) return `E-005 规则 "${ruleId}" 的 trigger 不是对象，已跳过`
  const operation = trigger.operation
  if (typeof operation !== 'string' || !(TRIGGER_OPERATIONS as readonly string[]).includes(operation)) {
    return `E-006 规则 "${ruleId}" 的 operation 不在 7 种可触发操作内，已跳过`
  }
  const op = operation as TriggerOperation

  if (REQUIRES_ADDED.has(op)) {
    const added = trigger.added
    if (!isRecord(added)) {
      return `E-007 规则 "${ruleId}" 的 ${op} 缺少 added，已跳过`
    }
    if (added.kind === 'reagent') {
      if (typeof added.reagentId !== 'string' || !added.reagentId.trim()) {
        return `E-007 规则 "${ruleId}" 的 added.kind=reagent 缺少 reagentId，已跳过`
      }
    } else if (added.kind === 'mixture') {
      if (!isStringArray(added.allOf) || added.allOf.length === 0) {
        return `E-007 规则 "${ruleId}" 的 added.kind=mixture 需要非空 allOf 字符串数组，已跳过`
      }
    } else {
      return `E-007 规则 "${ruleId}" 的 added.kind 必须是 reagent 或 mixture，已跳过`
    }
  }

  if ('target' in trigger && trigger.target !== undefined) {
    const target = trigger.target
    if (!isRecord(target)) return `E-008 规则 "${ruleId}" 的 target 不是对象，已跳过`
    for (const key of ['allOf', 'anyOf', 'noneOf', 'everAdded'] as const) {
      if (key in target && target[key] !== undefined && !isStringArray(target[key])) {
        return `E-008 规则 "${ruleId}" 的 target.${key} 不是字符串数组，已跳过`
      }
    }
  }
  return null
}

function validateEffectsShape(ruleId: string, effects: unknown): string | null {
  if (!Array.isArray(effects) || effects.length === 0) {
    return `E-010 规则 "${ruleId}" 的 effects 为空，已跳过`
  }
  for (let i = 0; i < effects.length; i += 1) {
    const effect = effects[i]
    if (!isRecord(effect)) {
      return `E-010 规则 "${ruleId}" 第 ${i + 1} 项表现不是对象，已跳过`
    }
    if (typeof effect.type !== 'string') {
      return `E-010 规则 "${ruleId}" 第 ${i + 1} 项表现缺少 type，已跳过`
    }
    const message = validateEffect(effect as unknown as EffectSpec)
    if (message) {
      const code = message.startsWith('未知表现类型') ? 'E-010' : 'E-011'
      return `${code} 规则 "${ruleId}" 第 ${i + 1} 项表现参数不合法：${message}，已跳过`
    }
  }
  return null
}

/** 收集规则引用的全部试剂 id（trigger + effects），供 D-63 校验。 */
export function collectReferencedReagentIds(rule: RuleDef): string[] {
  const ids = new Set<string>()
  const trigger = rule.trigger
  const added = trigger.added
  if (isRecord(added)) {
    if (typeof added.reagentId === 'string') ids.add(added.reagentId)
    if (isStringArray(added.allOf)) added.allOf.forEach((id) => ids.add(id))
  }
  const target = trigger.target
  if (isRecord(target)) {
    for (const key of ['allOf', 'anyOf', 'noneOf', 'everAdded'] as const) {
      if (isStringArray(target[key])) target[key].forEach((id) => ids.add(id))
    }
  }
  for (const effect of rule.effects) {
    if (typeof effect.reagentId === 'string') ids.add(effect.reagentId)
    if (typeof effect.componentId === 'string') ids.add(effect.componentId)
  }
  return [...ids]
}

/**
 * D-63：试剂表 = 内容包 + 当前存档自定义试剂；两边都不存在 → 跳过（E-009）。
 * 打开不同存档后重新调用。
 */
export function validateRuleReagents(
  ruleSet: RuleSet,
  knownReagentIds: ReadonlySet<string>,
): RuleSetLoadResult {
  const errors: string[] = []
  const rules: RuleDef[] = []
  for (const rule of ruleSet.rules) {
    const missing = collectReferencedReagentIds(rule).filter((id) => !knownReagentIds.has(id))
    if (missing.length > 0) {
      errors.push(`E-009 规则 "${rule.id}" 引用了不存在的试剂（${missing.join('、')}），已跳过`)
      continue
    }
    rules.push(rule)
  }
  return { ruleSet: { ...ruleSet, rules }, errors }
}

/**
 * 加载规则文件：结构与枚举校验（E-001～E-008、E-010～E-012）。
 * knownReagentIds 提供时一并做 E-009；否则由 validateRuleReagents 补跑。
 */
export function loadRuleSet(raw: unknown, knownReagentIds?: ReadonlySet<string>): RuleSetLoadResult {
  if (!isRecord(raw)) {
    return { ruleSet: { ...EMPTY_RULE_SET }, errors: ['E-001 规则文件无法解析'] }
  }
  if (raw.formatVersion !== 1) {
    return { ruleSet: { ...EMPTY_RULE_SET }, errors: ['E-002 缺少或不支持 formatVersion'] }
  }
  if (!Array.isArray(raw.rules)) {
    return { ruleSet: { ...EMPTY_RULE_SET }, errors: ['E-003 rules 不是数组'] }
  }

  const errors: string[] = []
  const ruleSetVersion = typeof raw.ruleSetVersion === 'string' && raw.ruleSetVersion.trim()
    ? raw.ruleSetVersion
    : 'unversioned'
  if (ruleSetVersion === 'unversioned') errors.push('E-012 缺少 ruleSetVersion，按 unversioned 加载')

  const seen = new Set<string>()
  const rules: RuleDef[] = []
  raw.rules.forEach((rule, index) => {
    if (!isRecord(rule)) {
      errors.push(`E-005 第 ${index + 1} 条规则不是对象，已跳过`)
      return
    }
    const id = rule.id
    const name = rule.name
    if (typeof id !== 'string' || !id.trim() || typeof name !== 'string' || !name.trim()) {
      errors.push(`E-005 第 ${index + 1} 条规则缺少 id/name，已跳过`)
      return
    }
    if (seen.has(id)) {
      errors.push(`E-004 规则 id 重复 "${id}"，已跳过重复项`)
      return
    }
    if (!isRecord(rule.trigger)) {
      errors.push(`E-005 规则 "${id}" 缺少 trigger，已跳过`)
      return
    }
    const triggerError = validateTriggerShape(id, rule.trigger)
    if (triggerError) {
      errors.push(triggerError)
      return
    }
    const effectsError = validateEffectsShape(id, rule.effects)
    if (effectsError) {
      errors.push(effectsError)
      return
    }

    const def: RuleDef = {
      id,
      name,
      enabled: rule.enabled !== false,
      trigger: rule.trigger,
      effects: rule.effects as Array<Record<string, unknown>>,
    }
    if (knownReagentIds) {
      const missing = collectReferencedReagentIds(def).filter((rid) => !knownReagentIds.has(rid))
      if (missing.length > 0) {
        errors.push(`E-009 规则 "${id}" 引用了不存在的试剂（${missing.join('、')}），已跳过`)
        return
      }
    }
    seen.add(id)
    rules.push(def)
  })

  return {
    ruleSet: { formatVersion: 1, ruleSetVersion, rules },
    errors,
  }
}

/** 从站点固定路径读取规则文件；失败 = 空规则集 + 提示（BR-20）。 */
export async function loadRuleSetFromUrl(url = `${import.meta.env.BASE_URL}rules/rules.json`): Promise<RuleSetLoadResult> {
  try {
    const response = await fetch(url, { cache: 'no-cache' })
    if (!response.ok) {
      return {
        ruleSet: { ...EMPTY_RULE_SET },
        errors: [`规则文件读取失败（HTTP ${response.status}），已使用空规则集`],
      }
    }
    return loadRuleSet(await response.json())
  } catch (error) {
    return {
      ruleSet: { ...EMPTY_RULE_SET },
      errors: [`规则文件读取失败：${error instanceof Error ? error.message : '未知错误'}`],
    }
  }
}

// ---------------------------------------------------------------------------
// 匹配
// ---------------------------------------------------------------------------

interface TargetCondition {
  allOf: string[]
  anyOf: string[]
  noneOf: string[]
  everAdded: string[]
}

type AddedCondition =
  | { kind: 'reagent'; reagentId: string }
  | { kind: 'mixture'; allOf: string[] }

function readTargetCondition(trigger: Record<string, unknown>): TargetCondition {
  const target = isRecord(trigger.target) ? trigger.target : {}
  const list = (key: string): string[] => (isStringArray(target[key]) ? target[key] : [])
  return {
    allOf: list('allOf'),
    anyOf: list('anyOf'),
    noneOf: list('noneOf'),
    everAdded: list('everAdded'),
  }
}

function readAddedCondition(trigger: Record<string, unknown>): AddedCondition | null {
  const added = trigger.added
  if (!isRecord(added)) return null
  if (added.kind === 'reagent' && typeof added.reagentId === 'string') {
    return { kind: 'reagent', reagentId: added.reagentId }
  }
  if (added.kind === 'mixture' && isStringArray(added.allOf)) {
    return { kind: 'mixture', allOf: added.allOf }
  }
  return null
}

function contentsIds(parts: ContentPart[]): string[] {
  return parts.filter((part) => part.volumeUl > 0).map((part) => part.reagentId)
}

/** 这一步「加入的是什么」的成分（库存=单试剂；转移/倾倒=源容器现有成分）。 */
function addedComponentIds(action: Action, preState: DomainState): string[] | null {
  if (action.type === 'ADD_LIQUID') {
    if (action.payload.toWaste) return null
    if (action.payload.sourceKind === 'stock') {
      return action.payload.reagentId ? [action.payload.reagentId] : null
    }
    const source = findInstance(preState, action.payload.sourceUid)
    if (!source) return null
    return contentsIds(source.contents)
  }
  if (action.type === 'POUR') {
    const source = findInstance(preState, action.payload.sourceUid)
    if (!source) return null
    return contentsIds(source.contents)
  }
  return null
}

/**
 * 条件/表现针对的实例（用执行前状态取内容物）。
 * - loadDevice → 被装入的容器（不是设备）
 * - startDevice → 设备本身（无成分，非空条件自然不匹配）
 * - discard → 被弃去的对象（尚未删除）
 */
function targetInstanceFor(action: Action, preState: DomainState): InstanceState | undefined {
  switch (action.type) {
    case 'ADD_LIQUID':
      return action.payload.toWaste ? undefined : findInstance(preState, action.targetUid)
    case 'LOAD_DEVICE':
      return findInstance(preState, action.payload.containerUid)
    case 'START_DEVICE':
      return findInstance(preState, action.targetUid)
    case 'POUR':
    case 'OPEN':
    case 'CLOSE':
    case 'DISCARD':
      return findInstance(preState, action.targetUid)
    default:
      return undefined
  }
}

function matchTargetCondition(condition: TargetCondition, instance: InstanceState | undefined): boolean {
  const hasConstraint = condition.allOf.length > 0 || condition.anyOf.length > 0
    || condition.noneOf.length > 0 || condition.everAdded.length > 0
  if (!hasConstraint) return true
  if (!instance) return false

  const present = new Set(contentsIds(instance.contents))
  const ever = new Set(instance.everAdded)

  if (condition.allOf.length > 0 && !condition.allOf.every((id) => present.has(id))) return false
  if (condition.anyOf.length > 0 && !condition.anyOf.some((id) => present.has(id))) return false
  if (condition.noneOf.length > 0 && condition.noneOf.some((id) => present.has(id))) return false
  if (condition.everAdded.length > 0 && !condition.everAdded.every((id) => ever.has(id))) return false
  return true
}

function matchAddedCondition(condition: AddedCondition | null, addedIds: string[] | null): boolean {
  if (!condition) return true
  if (!addedIds) return false
  if (condition.kind === 'reagent') {
    // 「加入的是某一种试剂」= 加入物恰好是这一种（不是含它的混合物）。
    return addedIds.length === 1 && addedIds[0] === condition.reagentId
  }
  const present = new Set(addedIds)
  return condition.allOf.every((id) => present.has(id))
}

function ruleMatches(action: Action, preState: DomainState, rule: RuleDef): boolean {
  if (rule.enabled === false) return false
  const operation = OPERATION_BY_ACTION[action.type]
  if (!operation) return false
  if (rule.trigger.operation !== operation) return false

  const addedCondition = readAddedCondition(rule.trigger)
  if (REQUIRES_ADDED.has(operation) && !addedCondition) return false
  if (addedCondition && !matchAddedCondition(addedCondition, addedComponentIds(action, preState))) {
    return false
  }

  return matchTargetCondition(readTargetCondition(rule.trigger), targetInstanceFor(action, preState))
}

// ---------------------------------------------------------------------------
// 表现执行
// ---------------------------------------------------------------------------

function clampVolume(volumeUl: number, capacityUl: number): number {
  return Math.max(0, Math.min(capacityUl, volumeUl))
}

function applyStateEffect(
  state: DomainState,
  index: ContentPackIndex,
  targetUid: string | undefined,
  effect: Record<string, unknown>,
  syntheticId: string,
): DomainState {
  const type = effect.type
  const instance = findInstance(state, targetUid)
  if (!instance) return state

  if (type === 'volumeChange') {
    const delta = typeof effect.deltaUl === 'number' ? effect.deltaUl : 0
    if (!isContainer(index, instance)) return state
    const def = containerDefOf(index, instance)
    if (!def) return state
    return replaceInstance(state, instance.uid, {
      volumeUl: clampVolume(instance.volumeUl + delta, def.capacityUl),
    })
  }

  if (type === 'addComponent') {
    if (!isContainer(index, instance)) return state
    const def = containerDefOf(index, instance)
    if (!def) return state
    const reagentId = typeof effect.reagentId === 'string' && effect.reagentId
      ? effect.reagentId
      : syntheticId
    const volumeUl = typeof effect.volumeUl === 'number' && Number.isFinite(effect.volumeUl)
      ? Math.max(0, effect.volumeUl)
      : 0
    const existing = instance.contents.find((part) => part.reagentId === reagentId)
    const contents: ContentPart[] = existing
      ? instance.contents.map((part) => (
        part.reagentId === reagentId ? { ...part, volumeUl: part.volumeUl + volumeUl } : part
      ))
      : [...instance.contents, { reagentId, volumeUl }]
    const everAdded = instance.everAdded.includes(reagentId)
      ? instance.everAdded
      : [...instance.everAdded, reagentId]
    return replaceInstance(state, instance.uid, {
      contents,
      everAdded,
      volumeUl: clampVolume(instance.volumeUl + volumeUl, def.capacityUl),
    })
  }

  if (type === 'consumeComponent') {
    if (!isContainer(index, instance)) return state
    const reagentId = typeof effect.reagentId === 'string' && effect.reagentId
      ? effect.reagentId
      : typeof effect.componentId === 'string' && effect.componentId
        ? effect.componentId
        : null
    if (!reagentId) return state
    const part = instance.contents.find((item) => item.reagentId === reagentId)
    if (!part) return state
    const contents = instance.contents
      .filter((item) => item.reagentId !== reagentId)
      .map((item) => ({ ...item }))
    return replaceInstance(state, instance.uid, {
      contents,
      volumeUl: Math.max(0, instance.volumeUl - part.volumeUl),
    })
  }

  return state
}

const VISUAL_EFFECT_TYPES = new Set<string>([
  'colorChange',
  'turbidity',
  'precipitate',
  'bubbles',
  'mist',
  'temperatureHint',
  'text',
])

/**
 * 对单个动作执行规则：按 rules 顺序匹配，依次应用表现。
 *
 * @param postState 动作已执行后的状态（状态类表现写在这里的实例上）
 * @param preState  动作执行前的状态（条件匹配用；缺省 = postState）
 */
export function applyRuleSet(
  action: Action,
  postState: DomainState,
  index: ContentPackIndex,
  ruleSet: RuleSet,
  preState?: DomainState,
): RuleApplyResult {
  const matchState = preState ?? postState
  const matchedRuleIds: string[] = []
  const visualEffects: VisualEffectRequest[] = []
  let next = postState

  if (ruleSet.rules.length === 0) {
    return { state: next, matchedRuleIds, visualEffects }
  }

  const targetUid = targetInstanceFor(action, matchState)?.uid

  for (const rule of ruleSet.rules) {
    if (!ruleMatches(action, matchState, rule)) continue
    matchedRuleIds.push(rule.id)

    rule.effects.forEach((effect, effectIndex) => {
      const type = effect.type
      if (type === 'noChange') return
      if (type === 'volumeChange' || type === 'addComponent' || type === 'consumeComponent') {
        const syntheticId = `${rule.id}#${effectIndex}`
        next = applyStateEffect(next, index, targetUid, effect, syntheticId)
        return
      }
      if (typeof type === 'string' && VISUAL_EFFECT_TYPES.has(type)) {
        if (!targetUid) return
        const spec = effect as unknown as EffectSpec
        if (validateEffect(spec)) return
        visualEffects.push({ uid: targetUid, spec })
      }
    })
  }

  return { state: next, matchedRuleIds, visualEffects }
}
