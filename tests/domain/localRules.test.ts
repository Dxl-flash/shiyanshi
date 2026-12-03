import { beforeEach, describe, expect, it } from 'vitest'
import {
  RULES_STORAGE_KEY,
  clearLocalRuleSet,
  hasLocalRuleSet,
  loadLocalRuleSet,
  nextLocalRuleSetVersion,
  saveLocalRuleSet,
} from '../../src/domain/localRules'
import { LabStore } from '../../src/engine/store'
import { createMemoryAdapter } from '../../src/domain/storage'
import { DEFAULT_INDEX } from '../../src/data/defaultPack'
import type { RuleDef, RuleSet } from '../../src/domain/rules'

/** TC-V11-RULE：本地规则覆盖（US-55/65、D-77、BR-22）。 */

const sampleRule: RuleDef = {
  id: 'v11-demo',
  name: '测试：加入变红',
  enabled: true,
  trigger: {
    operation: 'addLiquid',
    added: { kind: 'reagent', reagentId: 'lb-broth' },
    target: { allOf: ['pbs'] },
  },
  effects: [{ type: 'colorChange', color: '#ff0000', durationSec: 2 }],
}

function sampleSet(version = 'local-1'): RuleSet {
  return { formatVersion: 1, ruleSetVersion: version, rules: [sampleRule] }
}

describe('本地规则存储', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(RULES_STORAGE_KEY)
  })

  it('空键返回 null；保存后可读', () => {
    expect(loadLocalRuleSet()).toBeNull()
    expect(hasLocalRuleSet()).toBe(false)
    saveLocalRuleSet(sampleSet())
    expect(hasLocalRuleSet()).toBe(true)
    expect(loadLocalRuleSet()?.rules).toHaveLength(1)
    clearLocalRuleSet()
    expect(loadLocalRuleSet()).toBeNull()
  })

  it('损坏 JSON 返回 null', () => {
    localStorage.setItem(RULES_STORAGE_KEY, '{not json')
    expect(loadLocalRuleSet()).toBeNull()
  })

  it('版本递增 local-1 → local-2', () => {
    expect(nextLocalRuleSetVersion('local-0')).toBe('local-1')
    expect(nextLocalRuleSetVersion('local-1')).toBe('local-2')
    expect(nextLocalRuleSetVersion('none')).toBe('local-1')
  })
})

describe('store 规则保存/恢复（TC-V11-RULE-001/003/005）', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(RULES_STORAGE_KEY)
  })

  function newStore(): LabStore {
    const index = DEFAULT_INDEX
    return new LabStore({ index, adapter: createMemoryAdapter(index, () => '2026-12-03T10:00:00+08:00') })
  }

  it('保存合法规则集：写入本地、source=local、版本递增', () => {
    const store = newStore()
    const r1 = store.saveRuleSetFromEditor([sampleRule])
    expect(r1.ok).toBe(true)
    expect(store.getRuleSource()).toBe('local')
    expect(store.getRawRuleSet().ruleSetVersion).toBe('local-1')
    expect(store.getRawRuleSet().rules).toHaveLength(1)

    const r2 = store.saveRuleSetFromEditor([sampleRule, { ...sampleRule, id: 'b', name: '第二条' }])
    expect(r2.ok).toBe(true)
    expect(store.getRawRuleSet().ruleSetVersion).toBe('local-2')
    expect(store.getRawRuleSet().rules).toHaveLength(2)
  })

  it('校验失败不写盘（TC-V11-RULE-005）', () => {
    const store = newStore()
    const bad = { ...sampleRule, id: '', name: 'x' } as RuleDef
    // 缺 id/name → E-005
    const result = store.saveRuleSetFromEditor([bad])
    expect(result.ok).toBe(false)
    expect(hasLocalRuleSet()).toBe(false)
    expect(store.getRuleSource()).not.toBe('local')
  })

  it('引用不存在试剂：保存时按 E-009 拒绝（known 表过滤）', () => {
    const store = newStore()
    const ghost: RuleDef = {
      ...sampleRule,
      id: 'ghost-rule',
      trigger: {
        operation: 'addLiquid',
        added: { kind: 'reagent', reagentId: 'no-such-reagent-xyz' },
      },
    }
    const result = store.saveRuleSetFromEditor([ghost])
    expect(result.ok).toBe(false)
    expect(result.errors?.some((e) => e.includes('E-009'))).toBe(true)
    expect(hasLocalRuleSet()).toBe(false)
  })

  it('恢复默认清本地（TC-V11-RULE-003）', async () => {
    const store = newStore()
    store.saveRuleSetFromEditor([sampleRule])
    expect(hasLocalRuleSet()).toBe(true)
    const result = await store.restoreDefaultRules()
    expect(result.ok).toBe(true)
    expect(hasLocalRuleSet()).toBe(false)
    expect(store.getRuleSource()).not.toBe('local')
  })

  it('导出 JSON 可再解析（TC-V11-RULE-004）', () => {
    const store = newStore()
    store.saveRuleSetFromEditor([sampleRule])
    const text = store.exportRulesJson()
    const parsed = JSON.parse(text) as RuleSet
    expect(parsed.rules).toHaveLength(1)
    expect(parsed.formatVersion).toBe(1)
  })
})
