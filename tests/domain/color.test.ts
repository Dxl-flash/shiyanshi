import { describe, expect, it } from 'vitest'
import { liquidColor, mixHexColors } from '../../src/domain/color'
import { TRANSITIONAL_INDEX } from '../../src/domain/transitionalPack'

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]
}

describe('颜色混合（TC-UNIT-COLOR-001～005）', () => {
  it('黄色与蓝色 1:1 混合偏绿', () => {
    const mixed = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 1 },
    ])
    const [r, g, b] = hexToRgb(mixed)
    expect(g).toBeGreaterThan(r * 0.7)
    expect(g).toBeGreaterThan(b * 0.7)
    expect(mixed).not.toBe('#ffd400')
    expect(mixed).not.toBe('#0044ff')
  })

  it('比例不同结果不同', () => {
    const mostlyBlue = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 9 },
    ])
    const mostlyYellow = mixHexColors([
      { color: '#ffd400', weight: 9 },
      { color: '#0044ff', weight: 1 },
    ])
    expect(mostlyBlue).not.toBe(mostlyYellow)
  })

  it('按体积加权，不因体积为 0 而除零', () => {
    expect(() => mixHexColors([{ color: '#ffffff', weight: 0 }])).not.toThrow()
    expect(liquidColor([], TRANSITIONAL_INDEX)).toBe('#cfe6f2')
  })

  it('OKLab 混合与 RGB 直接平均不同', () => {
    const oklab = mixHexColors([
      { color: '#ffd400', weight: 1 },
      { color: '#0044ff', weight: 1 },
    ])
    const rgbAverage = '#808069'
    expect(oklab).not.toBe(rgbAverage)
  })
})
