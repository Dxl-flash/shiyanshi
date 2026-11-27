import { beforeEach, describe, expect, it } from 'vitest'
import {
  BUBBLE_COUNT,
  TURBIDITY_ALPHA,
  activeEffects,
  bubbleState,
  clearAllEffects,
  clearEffects,
  colorChangeState,
  mistState,
  startEffect,
  temperatureState,
  textState,
  turbidityState,
  validateEffect,
  type EffectSpec,
} from '../../src/canvas/effects'

beforeEach(() => clearAllEffects())

describe('表现库状态查询（S4-07，data-formats §3.4）', () => {
  it('noChange：不产生任何可视状态', () => {
    startEffect('u1', { type: 'noChange' }, 0)
    expect(colorChangeState('u1', 0)).toBeNull()
    expect(turbidityState('u1', 0)).toBeNull()
    expect(bubbleState('u1', 0)).toBeNull()
    expect(mistState('u1', 0)).toBeNull()
    expect(temperatureState('u1', 0)).toBeNull()
    expect(textState('u1', 0)).toBeNull()
    // 但规则命中本身仍可查询（时间线标注用）
    expect(activeEffects('u1', 0)).toHaveLength(1)
  })

  it('colorChange：durationSec=0 立即变（progress=1）且持续', () => {
    startEffect('u1', { type: 'colorChange', color: '#FF0000', durationSec: 0 }, 1000)
    const state = colorChangeState('u1', 99999)
    expect(state).not.toBeNull()
    expect(state!.color).toBe('#FF0000')
    expect(state!.progress).toBe(1)
  })

  it('colorChange：2 秒渐变 → 进度随时间上升，过期回原状', () => {
    startEffect('u1', { type: 'colorChange', color: '#00FF00', durationSec: 2 }, 0)
    const early = colorChangeState('u1', 500)
    const late = colorChangeState('u1', 1800)
    expect(early!.progress).toBeGreaterThan(0)
    expect(early!.progress).toBeLessThan(late!.progress)
    expect(late!.progress).toBeCloseTo(1, 1)
    expect(colorChangeState('u1', 2500)).toBeNull()
  })

  it('turbidity：级别映射到叠加透明度，过期回澄清', () => {
    startEffect('u1', { type: 'turbidity', level: 'heavy', durationSec: 1 }, 0)
    expect(turbidityState('u1', 500)!.level).toBe('heavy')
    expect(TURBIDITY_ALPHA.heavy).toBeGreaterThan(TURBIDITY_ALPHA.slight)
    expect(turbidityState('u1', 1500)).toBeNull()
  })

  it('bubbles：强度映射到粒子数 3/8/16', () => {
    expect(BUBBLE_COUNT.low).toBe(3)
    expect(BUBBLE_COUNT.medium).toBe(8)
    expect(BUBBLE_COUNT.high).toBe(16)
    startEffect('u1', { type: 'bubbles', intensity: 'medium' }, 0)
    expect(bubbleState('u1', 100)!.intensity).toBe('medium')
  })

  it('mist 与 temperatureHint 携带参数', () => {
    startEffect('u1', { type: 'mist', color: '#AABBCC', intensity: 'high' }, 0)
    expect(mistState('u1', 0)).toMatchObject({ color: '#AABBCC', intensity: 'high' })
    startEffect('u2', { type: 'temperatureHint', mode: 'cold' }, 0)
    expect(temperatureState('u2', 0)!.mode).toBe('cold')
  })

  it('text：持续秒数内可见，过期消失', () => {
    startEffect('u1', { type: 'text', text: '甲与乙接触', durationSec: 4 }, 0)
    expect(textState('u1', 2000)!.text).toBe('甲与乙接触')
    expect(textState('u1', 4500)).toBeNull()
  })

  it('同类表现覆盖前一条（spec 6.6）', () => {
    startEffect('u1', { type: 'colorChange', color: '#FF0000' }, 0)
    startEffect('u1', { type: 'colorChange', color: '#0000FF' }, 100)
    const list = activeEffects('u1', 200)
    expect(list).toHaveLength(1)
    expect(colorChangeState('u1', 200)!.color).toBe('#0000FF')
  })

  it('不同类表现共存', () => {
    startEffect('u1', { type: 'colorChange', color: '#FF0000' }, 0)
    startEffect('u1', { type: 'bubbles', intensity: 'low' }, 0)
    expect(activeEffects('u1', 0)).toHaveLength(2)
    clearEffects('u1')
    expect(activeEffects('u1', 0)).toHaveLength(0)
  })
})

describe('validateEffect：11 种表现参数校验', () => {
  const valid: EffectSpec[] = [
    { type: 'noChange' },
    { type: 'colorChange', color: '#FF8800', durationSec: 2 },
    { type: 'turbidity', level: 'slight', durationSec: 0 },
    { type: 'precipitate', color: '#334455', amount: 'medium' },
    { type: 'bubbles', intensity: 'high', durationSec: 5 },
    { type: 'mist', color: '#FFFFFF', intensity: 'low', durationSec: 3 },
    { type: 'temperatureHint', mode: 'hot', durationSec: 2 },
    { type: 'volumeChange', deltaUl: 5000, durationSec: 1 },
    { type: 'addComponent', reagentId: 'lb-broth' },
    { type: 'consumeComponent', reagentId: 'ampicillin' },
    { type: 'text', text: '转染完成', durationSec: 4 },
  ]

  it('11 种合法表现全部通过', () => {
    expect(valid).toHaveLength(11)
    for (const spec of valid) {
      expect(validateEffect(spec), spec.type).toBeNull()
    }
  })

  it('非法参数被指出', () => {
    expect(validateEffect({ type: 'colorChange' })).toContain('颜色')
    expect(validateEffect({ type: 'colorChange', color: 'red' })).toContain('颜色')
    expect(validateEffect({ type: 'turbidity', level: 'x' as never })).toContain('level')
    expect(validateEffect({ type: 'bubbles', intensity: 'x' as never })).toContain('intensity')
    expect(validateEffect({ type: 'temperatureHint', mode: 'x' as never })).toContain('mode')
    expect(validateEffect({ type: 'volumeChange' })).toContain('deltaUl')
    expect(validateEffect({ type: 'addComponent' })).toContain('reagentId')
    expect(validateEffect({ type: 'text' })).toContain('文字')
    expect(validateEffect({ type: 'colorChange', color: '#FF0000', durationSec: -1 })).toContain('durationSec')
    expect(validateEffect({ type: 'unknown' as never })).toContain('未知')
  })
})
