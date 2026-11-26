/**
 * 体积单位与格式（BR-03、D-22、D-50）。
 *
 * 领域层内部一律使用微升（μL）。渲染和面板只通过 formatVolume 展示。
 */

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

export function isValidVolume(ul: number): boolean {
  return Number.isFinite(ul) && ul > VOLUME_EPSILON_UL
}

function trim(value: number, digits: number): string {
  return value.toFixed(digits).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1')
}

/**
 * 显示规则：≥ 1 mL 显示 mL（最多 2 位小数），< 1 mL 显示 μL（最多 1 位小数），
 * 0 统一显示 0 mL。去掉末尾的 0。
 */
export function formatVolume(ul: number): string {
  if (!Number.isFinite(ul) || approxEqual(ul, 0)) return '0 mL'
  if (Math.abs(ul) >= 1000) return `${trim(ul / 1000, 2)} mL`
  return `${trim(ul, 1)} μL`
}

/** 把面板输入的毫升数转成内部微升；非法输入返回 null。 */
export function parseMlInput(value: string | number): number | null {
  const ml = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(ml) || ml <= 0) return null
  return mlToUl(ml)
}
