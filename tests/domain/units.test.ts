import { describe, expect, it } from 'vitest'
import { approxEqual, formatVolume, mlToUl, parseMlInput, ulToMl } from '../../src/domain/units'

describe('单位与量纲（TC-UNIT-UNIT-001～008）', () => {
  it('1 mL / 0.5 mL 转为内部 μL', () => {
    expect(mlToUl(1)).toBe(1000)
    expect(mlToUl(0.5)).toBe(500)
    expect(ulToMl(1000)).toBe(1)
  })

  it('0.001 μL 容差', () => {
    expect(approxEqual(1000.0004, 1000)).toBe(true)
    expect(approxEqual(1000.002, 1000)).toBe(false)
  })

  it('显示单位按量级切换', () => {
    expect(formatVolume(0)).toBe('0 mL')
    expect(formatVolume(500)).toBe('500 μL')
    expect(formatVolume(1000)).toBe('1 mL')
    expect(formatVolume(1250)).toBe('1.25 mL')
    expect(formatVolume(1234.56)).toBe('1.23 mL')
  })

  it('负数和非法输入被拒绝', () => {
    expect(parseMlInput(-1)).toBeNull()
    expect(parseMlInput('abc')).toBeNull()
    expect(parseMlInput(0)).toBeNull()
    expect(parseMlInput(0.5)).toBe(500)
  })
})
