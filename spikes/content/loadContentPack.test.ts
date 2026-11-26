import { describe, expect, it } from 'vitest'
import raw from './content-pack.json'
import { loadContentPack } from './loadContentPack'

type MutablePack = Record<string, any>

function clonePack(): MutablePack {
  return structuredClone(raw) as MutablePack
}

describe('内容包加载与校验（TC-API-CP-001～005）', () => {
  it('合法内容包可以加载', () => {
    const result = loadContentPack(raw)
    expect(result.errors).toEqual([])
    expect(result.pack).not.toBeNull()

    const pack = result.pack!
    expect(pack.reagents).toHaveLength(4)
    expect(pack.containers.filter((item) => item.kind === 'flask')).toHaveLength(6)
    expect(pack.containers.filter((item) => item.stock)).toHaveLength(4)
    expect(pack.equipment).toHaveLength(1)
    expect(pack.tools).toHaveLength(5)
    expect(pack.consumableBoxes).toHaveLength(5)
  })

  it('缺少 packId 时返回错误', () => {
    const pack = clonePack()
    delete pack.packId
    const result = loadContentPack(pack)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('packId'))).toBe(true)
  })

  it('id 重复时返回错误', () => {
    const pack = clonePack()
    pack.containers[1].id = pack.containers[0].id
    const result = loadContentPack(pack)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('id 重复'))).toBe(true)
  })

  it('几何高度不递增时返回错误', () => {
    const pack = clonePack()
    pack.containers[0].geometry.segments[1].heightMm = 0
    const result = loadContentPack(pack)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('高度必须严格递增'))).toBe(true)
  })

  it('引用了不存在的封口或试剂时返回错误', () => {
    const pack = clonePack()
    pack.containers[0].defaultSealId = 'missing-seal'
    const stock = pack.containers.find((item: MutablePack) => item.stock === true)
    stock.reagentId = 'missing-reagent'
    const result = loadContentPack(pack)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('defaultSealId'))).toBe(true)
    expect(result.errors.some((message) => message.includes('reagentId'))).toBe(true)
  })

  it('取用点引用了不存在的耗材时返回错误', () => {
    const pack = clonePack()
    pack.consumableBoxes[0].providesId = 'missing-consumable'
    const result = loadContentPack(pack)
    expect(result.pack).toBeNull()
    expect(result.errors.some((message) => message.includes('提供的耗材'))).toBe(true)
  })
})
