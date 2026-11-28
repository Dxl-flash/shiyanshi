import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { loadRuleSet } from '../../src/domain/rules'
import { DEFAULT_INDEX } from '../../src/data/defaultPack'

const here = dirname(fileURLToPath(import.meta.url))

describe('示例规则文件可运行（出口条件 4）', () => {
  it('docs/rules/example-rules.json 通过加载与试剂校验', () => {
    const raw = JSON.parse(readFileSync(join(here, '../../docs/rules/example-rules.json'), 'utf8'))
    const known = new Set(DEFAULT_INDEX.reagents.keys())
    const result = loadRuleSet(raw, known)
    expect(result.errors).toEqual([])
    expect(result.ruleSet.rules.length).toBeGreaterThanOrEqual(2)
    expect(result.ruleSet.ruleSetVersion).toBeTruthy()
  })

  it('测试夹具 rules-demo.json / rules-invalid.json 结构合法', () => {
    const demo = JSON.parse(readFileSync(join(here, '../fixtures/rules-demo.json'), 'utf8'))
    const known = new Set(DEFAULT_INDEX.reagents.keys())
    const demoResult = loadRuleSet(demo, known)
    expect(demoResult.errors).toEqual([])
    expect(demoResult.ruleSet.rules.map((r) => r.id)).toEqual(['demo-a-into-b', 'demo-water-note'])

    const invalid = JSON.parse(readFileSync(join(here, '../fixtures/rules-invalid.json'), 'utf8'))
    const invResult = loadRuleSet(invalid, known)
    // 坏规则被跳过，好规则保留
    expect(invResult.ruleSet.rules.map((r) => r.id)).toEqual(['good-open-note'])
    expect(invResult.errors.length).toBeGreaterThanOrEqual(3)
  })
})
