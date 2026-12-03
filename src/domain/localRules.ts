import type { RuleSet } from './rules'

/**
 * 用户规则本地覆盖（US-55/65、D-77、BR-22）。
 * 键：`localStorage["biolab-rules-user-v1"]`，结构与 rules.json 同构。
 * 启动优先级：本地 → 站点 rules.json → 空规则集。
 */

export const RULES_STORAGE_KEY = 'biolab-rules-user-v1'

export function loadLocalRuleSet(): RuleSet | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const raw = localStorage.getItem(RULES_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as RuleSet
    if (!parsed || !Array.isArray(parsed.rules)) return null
    return parsed
  } catch {
    return null
  }
}

export function saveLocalRuleSet(ruleSet: RuleSet): void {
  if (typeof localStorage === 'undefined') return
  localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(ruleSet, null, 2))
}

export function clearLocalRuleSet(): void {
  if (typeof localStorage === 'undefined') return
  localStorage.removeItem(RULES_STORAGE_KEY)
}

export function hasLocalRuleSet(): boolean {
  return loadLocalRuleSet() !== null
}

/** 本地规则集版本：每次成功保存递增 local-<n>。 */
export function nextLocalRuleSetVersion(previous: string): string {
  const match = /^local-(\d+)$/.exec(previous)
  const n = match ? Number(match[1]) + 1 : 1
  return `local-${n}`
}
