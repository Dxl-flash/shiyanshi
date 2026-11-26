import { describe, expect, it } from 'vitest'
import { EMPTY_RULE_SET, loadRuleSet } from '../../src/domain/rules'

describe('规则文件骨架（TC-RULE-012/013/014 的基础）', () => {
  it('空规则集可以加载，版本写入', () => {
    const result = loadRuleSet({ formatVersion: 1, ruleSetVersion: 'none', rules: [] })
    expect(result.errors).toEqual([])
    expect(result.ruleSet.ruleSetVersion).toBe('none')
    expect(result.ruleSet.rules).toEqual([])
  })

  it('缺少 rules 数组时返回整个文件失败', () => {
    const result = loadRuleSet({ formatVersion: 1 })
    expect(result.ruleSet).toEqual(EMPTY_RULE_SET)
    expect(result.errors.some((message) => message.startsWith('E-003'))).toBe(true)
  })

  it('单条规则缺少 effects 时只跳过该条', () => {
    const result = loadRuleSet({
      formatVersion: 1,
      ruleSetVersion: 'v1',
      rules: [
        { id: 'bad', name: '坏规则', trigger: {}, effects: [] },
        { id: 'good', name: '好规则', trigger: {}, effects: [{ type: 'noChange' }] },
      ],
    })
    expect(result.ruleSet.rules.map((rule) => rule.id)).toEqual(['good'])
    expect(result.errors.some((message) => message.includes('bad'))).toBe(true)
  })

  it('缺少版本号时按 unversioned 加载并提示', () => {
    const result = loadRuleSet({ formatVersion: 1, rules: [] })
    expect(result.ruleSet.ruleSetVersion).toBe('unversioned')
    expect(result.errors.some((message) => message.startsWith('E-012'))).toBe(true)
  })
})
