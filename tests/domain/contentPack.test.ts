import { describe, expect, it } from 'vitest'
import { buildIndexWithLegacy, loadContentPack } from '../../src/domain/contentPack'
import { DEFAULT_PACK } from '../../src/data/defaultPack'

/** TC-API-CP-001～005：针对正式首版内容包（public/content/content-pack.json）。 */

describe('内容包首版数据（TC-API-CP-001）', () => {
  const result = loadContentPack(DEFAULT_PACK)

  it('合法完整包可加载', () => {
    expect(result.errors).toEqual([])
    expect(result.pack).not.toBeNull()
  })

  it('6 摇瓶、7 试剂、摇床、3 支移液枪全部可查', () => {
    const pack = result.pack!
    expect(pack.containers.filter((item) => item.kind === 'flask')).toHaveLength(6)
    expect(pack.reagents).toHaveLength(7)
    expect(pack.equipment.some((item) => item.id === 'shaker')).toBe(true)
    expect(pack.tools.filter((item) => item.kind === 'pipette')).toHaveLength(3)
  })

  it('7 类一次性用品全部可查（D-07）', () => {
    const pack = result.pack!
    // 1 枪头 + 1 滤器（耗材定义）
    expect(pack.consumables.some((item) => item.id === 'tip-universal' && item.kind === 'pipetteTip')).toBe(true)
    expect(pack.consumables.some((item) => item.id === 'filter-025' && item.kind === 'filter')).toBe(true)
    // 移液管、注射器（工具类一次性）
    expect(pack.tools.some((item) => item.id === 'serological-pipette' && item.bodySingleUse)).toBe(true)
    expect(pack.tools.some((item) => item.id === 'syringe' && item.bodySingleUse)).toBe(true)
    // 封口膜类（一次性封口）
    expect(pack.seals.filter((item) => item.singleUse).length).toBeGreaterThanOrEqual(1)
    expect(pack.seals.some((item) => item.id === 'sealing-film')).toBe(true)
    // 离心管、培养皿（容器类一次性）
    expect(pack.containers.some((item) => item.id === 'tube-15' && item.singleUse === 'container')).toBe(true)
    expect(pack.containers.some((item) => item.id === 'dish-90' && item.singleUse === 'container')).toBe(true)
  })

  it('枪头只有一种通用规格、只有一个枪头盒（D-70）', () => {
    const pack = result.pack!
    const tips = pack.consumables.filter((item) => item.kind === 'pipetteTip')
    expect(tips).toHaveLength(1)
    expect(tips[0].id).toBe('tip-universal')
    const boxes = pack.consumableBoxes.filter((box) => box.providesId === 'tip-universal')
    expect(boxes).toHaveLength(1)
  })

  it('库存瓶默认已盖（D-49）', () => {
    const stock = DEFAULT_PACK.containers.filter((item) => item.stock)
    expect(stock.length).toBe(7)
    for (const bottle of stock) expect(bottle.initialSealState).toBe('closed')
  })

  it('bottleSize 三档缩放 outer，容量与内腔不变（US-61、D-82）', () => {
    const index = buildIndexWithLegacy(DEFAULT_PACK)
    const small = index.containers.get('bottle-ampicillin')!
    const medium = index.containers.get('bottle-pbs')!
    const large = index.containers.get('bottle-lb-broth')!
    // 守恒语义不变
    expect(small.capacityUl).toBe(100_000)
    expect(medium.capacityUl).toBe(500_000)
    expect(large.capacityUl).toBe(500_000)
    expect(small.geometry.segments).toEqual(DEFAULT_PACK.containers.find((c) => c.id === 'bottle-ampicillin')!.geometry.segments)
    // 视觉尺寸有档差
    const h = (b: typeof small) => b.geometry.outer!.heightMm
    expect(h(small)).toBeLessThan(h(medium))
    expect(h(large)).toBeGreaterThan(h(medium))
  })
})

describe('内容包校验（TC-API-CP-002～005）', () => {
  it('缺少必填字段：错误指出条目与字段（CP-002）', () => {
    const bad = structuredClone(DEFAULT_PACK) as unknown as Record<string, unknown>
    delete bad.packId
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('packId'))).toBe(true)
  })

  it('重复 id：错误指出重复（CP-003）', () => {
    const bad = structuredClone(DEFAULT_PACK)
    bad.containers[1].id = bad.containers[0].id
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('id 重复'))).toBe(true)
  })

  it('几何不单调：错误提示修正几何（CP-004）', () => {
    const bad = structuredClone(DEFAULT_PACK)
    bad.containers[0].geometry.segments[1].heightMm = 0
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('高度必须严格递增'))).toBe(true)
  })

  it('容量与几何无法校准一致：错误提示运行校准（CP-004）', () => {
    const bad = structuredClone(DEFAULT_PACK)
    bad.containers[0].capacityUl = 1e15
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('请运行校准或修正几何'))).toBe(true)
  })

  it('引用不存在的封口或试剂：错误列出引用（CP-005）', () => {
    const bad = structuredClone(DEFAULT_PACK)
    bad.containers[0].defaultSealId = 'missing-seal'
    const stock = bad.containers.find((item) => item.stock)!
    stock.reagentId = 'missing-reagent'
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('defaultSealId'))).toBe(true)
    expect(result.errors.some((message) => message.includes('reagentId'))).toBe(true)
  })

  it('槽位 accepts 引用不存在的容器类型：错误列出引用（CP-005）', () => {
    const bad = structuredClone(DEFAULT_PACK)
    const shaker = bad.equipment.find((item) => item.id === 'shaker')!
    shaker.slots[0].accepts = ['spaceship']
    const result = loadContentPack(bad)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('spaceship'))).toBe(true)
  })
})
