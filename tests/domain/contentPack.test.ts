import { describe, expect, it } from 'vitest'
import { loadContentPack } from '../../src/domain/contentPack'
import { TRANSITIONAL_PACK } from '../../src/domain/transitionalPack'

describe('第 2 步过渡内容包（TC-API-CP-001～005 的基础）', () => {
  it('合法：v0.1 的器材、试剂、封口、工具都能加载', () => {
    const result = loadContentPack(TRANSITIONAL_PACK)
    expect(result.errors).toEqual([])
    expect(result.pack).not.toBeNull()

    const pack = result.pack!
    expect(pack.reagents).toHaveLength(7)
    // spec US-01：器材库有 125/250/500/1000/3000/5000 mL 六种摇瓶（第 4 步补全）
    expect(pack.containers.filter((item) => item.kind === 'flask')).toHaveLength(6)
    expect(pack.containers.filter((item) => item.stock)).toHaveLength(7)
    expect(pack.equipment.length).toBeGreaterThanOrEqual(7)
    expect(pack.seals).toHaveLength(5)
    expect(pack.tools).toHaveLength(5)
  })

  it('缺少必填字段：返回错误并指出字段', () => {
    const bad = structuredClone(TRANSITIONAL_PACK) as unknown as Record<string, unknown>
    delete bad.packId
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('packId'))).toBe(true)
  })

  it('重复 id：返回错误', () => {
    const bad = structuredClone(TRANSITIONAL_PACK)
    bad.containers[1].id = bad.containers[0].id
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('id 重复'))).toBe(true)
  })

  it('几何不单调：返回错误', () => {
    const bad = structuredClone(TRANSITIONAL_PACK)
    bad.containers[0].geometry.segments[1].heightMm = 0
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('高度必须严格递增'))).toBe(true)
  })

  it('引用不存在的封口或试剂：返回错误', () => {
    const bad = structuredClone(TRANSITIONAL_PACK)
    bad.containers[0].defaultSealId = 'missing-seal'
    const stock = bad.containers.find((item) => item.stock)!
    stock.reagentId = 'missing-reagent'
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('defaultSealId'))).toBe(true)
    expect(result.errors.some((message) => message.includes('reagentId'))).toBe(true)
  })
})
