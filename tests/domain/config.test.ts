import { describe, expect, it } from 'vitest'
import { loadConfig } from '../../src/domain/config'
import { DEFAULT_CONFIG, DEFAULT_RECORDING } from '../../src/domain/types'

describe('全局配置（data-formats 4、BR-20、US-64）', () => {
  it('缺失或非法时用默认值并提示', () => {
    const missing = loadConfig(null)
    expect(missing.config.constraintMode).toBe(DEFAULT_CONFIG.constraintMode)
    expect(missing.config.overflowPolicy).toBe(DEFAULT_CONFIG.overflowPolicy)
    expect(missing.config.recording).toEqual(DEFAULT_RECORDING)
    expect(missing.errors.length).toBeGreaterThan(0)

    const invalid = loadConfig({ constraintMode: 'x', overflowPolicy: 'y' })
    expect(invalid.config.constraintMode).toBe(DEFAULT_CONFIG.constraintMode)
    expect(invalid.config.overflowPolicy).toBe(DEFAULT_CONFIG.overflowPolicy)
    expect(invalid.errors).toHaveLength(2)
  })

  it('合法值被采用', () => {
    const result = loadConfig({ constraintMode: 'warn', overflowPolicy: 'overflow' })
    expect(result.config.constraintMode).toBe('warn')
    expect(result.config.overflowPolicy).toBe('overflow')
    expect(result.config.recording).toEqual(DEFAULT_RECORDING)
    expect(result.errors).toEqual([])
  })

  it('recording.holdSec 接入（US-64）', () => {
    const result = loadConfig({
      constraintMode: 'block',
      overflowPolicy: 'partial',
      recording: { speed: 2, holdSec: 3, captions: false },
    })
    expect(result.config.recording).toEqual({ speed: 2, holdSec: 3, captions: false })
    expect(result.errors).toEqual([])
  })

  it('recording 非法字段回退默认并提示', () => {
    const result = loadConfig({
      constraintMode: 'block',
      overflowPolicy: 'partial',
      recording: { holdSec: -1, speed: 99 },
    })
    expect(result.config.recording).toEqual(DEFAULT_RECORDING)
    expect(result.errors.some((e) => e.includes('holdSec'))).toBe(true)
    expect(result.errors.some((e) => e.includes('speed'))).toBe(true)
  })
})
