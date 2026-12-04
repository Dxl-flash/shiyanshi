import type { ContentPackIndex, ContentPart } from './types'

/**
 * 颜色混合（spec 7.4：在感知均匀色彩空间中按体积加权）。
 *
 * 使用 OKLab，而不是直接平均 RGB；这样黄 + 蓝会得到偏绿的自然结果，
 * 而不是发灰的中间色。
 */

type RGB = [number, number, number]
type Lab = [number, number, number]

function hexToRgb(hex: string): RGB {
  const normalized = hex.replace('#', '')
  return [
    parseInt(normalized.slice(0, 2), 16),
    parseInt(normalized.slice(2, 4), 16),
    parseInt(normalized.slice(4, 6), 16),
  ]
}

function rgbToHex(rgb: RGB): string {
  return `#${rgb
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0'))
    .join('')}`
}

function srgbToLinear(value: number): number {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(value: number): number {
  const c = value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055
  return c * 255
}

function rgbToOklab(rgb: RGB): Lab {
  const r = srgbToLinear(rgb[0])
  const g = srgbToLinear(rgb[1])
  const b = srgbToLinear(rgb[2])

  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b

  const l_ = Math.cbrt(l)
  const m_ = Math.cbrt(m)
  const s_ = Math.cbrt(s)

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ]
}

function oklabToRgb(lab: Lab): RGB {
  const [L, a, b] = lab
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b

  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3

  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const blue = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s

  return [linearToSrgb(r), linearToSrgb(g), linearToSrgb(blue)]
}

export function mixHexColors(entries: Array<{ color: string; weight: number }>): string {
  let total = 0
  let L = 0
  let a = 0
  let b = 0
  for (const entry of entries) {
    const weight = Math.max(0, entry.weight)
    if (weight <= 0) continue
    const lab = rgbToOklab(hexToRgb(entry.color))
    L += lab[0] * weight
    a += lab[1] * weight
    b += lab[2] * weight
    total += weight
  }
  if (total <= 0) return '#cfe6f2'
  return rgbToHex(oklabToRgb([L / total, a / total, b / total]))
}

export function liquidColor(contents: ContentPart[], index: ContentPackIndex): string {
  const entries = contents
    .map((part) => {
      if (part.volumeUl <= 0) return null
      const def = index.reagents.get(part.reagentId)
      return def ? { color: def.color, weight: part.volumeUl } : null
    })
    .filter((entry): entry is { color: string; weight: number } => entry !== null)
  if (entries.length === 0) return '#cfe6f2'
  return mixHexColors(entries)
}

export function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex)
  return rgbToHex([r + amount, g + amount, b + amount])
}
