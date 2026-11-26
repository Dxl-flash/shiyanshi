import type { Action, ContentPackIndex, DomainState } from './types'

/**
 * 规则引擎骨架（spec 6.6、第 6 步）。
 *
 * 第 2 步只搭骨架：规则文件可以加载、校验、带版本；规则表为空时
 * 行为与没有规则完全一致。真正的匹配与表现执行在第 6 步实现。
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

export const EMPTY_RULE_SET: RuleSet = {
  formatVersion: 1,
  ruleSetVersion: 'none',
  rules: [],
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function loadRuleSet(raw: unknown): RuleSetLoadResult {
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
    if (!isRecord(rule.trigger) || !Array.isArray(rule.effects) || rule.effects.length === 0) {
      errors.push(`E-005 规则 "${id}" 缺少 trigger/effects，已跳过`)
      return
    }
    seen.add(id)
    rules.push({
      id,
      name,
      enabled: rule.enabled !== false,
      trigger: rule.trigger,
      effects: rule.effects,
    })
  })

  return {
    ruleSet: { formatVersion: 1, ruleSetVersion, rules },
    errors,
  }
}

/**
 * 第 2 步没有规则实现，返回原状态；接口保留给第 6 步。
 * 返回 matchedRuleIds 供时间线标注使用。
 */
export function applyRuleSet(
  _action: Action,
  state: DomainState,
  _index: ContentPackIndex,
  _ruleSet: RuleSet,
): { state: DomainState; matchedRuleIds: string[] } {
  return { state, matchedRuleIds: [] }
}

/**
 * 从站点固定路径读取规则文件（spec 6.6、7.6）。
 * 文件缺失或无法解析时以空规则集运行并提示，不阻断实验（BR-20）。
 */
export async function loadRuleSetFromUrl(url = '/rules/rules.json'): Promise<RuleSetLoadResult> {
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
