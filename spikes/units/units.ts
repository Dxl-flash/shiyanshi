export const VOLUME_EPSILON_UL = 0.001

export function mlToUl(ml: number): number {
  return ml * 1000
}

export function ulToMl(ul: number): number {
  return ul / 1000
}

export function approxEqual(a: number, b: number, tolerance = VOLUME_EPSILON_UL): boolean {
  return Math.abs(a - b) <= tolerance
}

function trim(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}

export function formatVolume(ul: number): string {
  if (approxEqual(ul, 0)) return '0 mL'
  if (Math.abs(ul) >= 1000) return `${trim(ul / 1000, 2)} mL`
  return `${trim(ul, 1)} μL`
}
