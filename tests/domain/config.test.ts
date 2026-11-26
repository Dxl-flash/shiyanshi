import { describe, expect, it } from 'vitest'
import { loadConfig } from '../../src/domain/config'
import { DEFAULT_CONFIG } from '../../src/domain/types'

describe('全局配置（data-formats 4、BR-20）', () => {
  it('缺失或非法时用默认值并提示', () => {
    const missing = loadConfig(null)
    expect(missing.config).toEqual(DEFAULT_CONFIG)
    expect(missing.errors.length).toBeGreaterThan(0)

    const invalid = loadConfig({ constraintMode: 'x', overflowPolicy: 'y' })
    expect(invalid.config).toEqual(DEFAULT_CONFIG)
    expect(invalid.errors).toHaveLength(2)
  })

  it('合法值被采用', () => {
    const result = loadConfig({ constraintMode: 'warn', overflowPolicy: 'overflow' })
    expect(result.config).toEqual({ constraintMode: 'warn', overflowPolicy: 'overflow' })
    expect(result.errors).toEqual([])
  })
})
