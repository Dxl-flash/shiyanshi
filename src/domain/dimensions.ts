/**
 * 器材真实尺寸（mm）。
 * 来源：docs/design/equipment-dimensions.md（P-08 已确认，D-64）。
 * 只放数据与查询；换算比例见 SCALE。
 */

/** 1 mm = 0.75 画布单位（visual-style §1）。domain 布局与 canvas 绘制共用。 */
export const SCALE = 0.75

/**
 * 摇床专用显示比例（真实毫米数据不变，仅显示缩小，用户裁定 2026-11-28）。
 * 540×720 mm × 0.55 = 297×396 px；槽位等毫米坐标按同一比例换算。
 */
export const SHAKER_SCALE = 0.55

/** 三角摇瓶（多宁 PETG；3000 mL 为 Corning Fernbach 近似）。 */
export interface FlaskDims {
  capacityUl: number
  /** 底外径 */
  baseMm: number
  /** 总高 */
  heightMm: number
  /** 颈外径 */
  neckMm: number
  /** 壁厚 */
  wallMm: number
  /** 视觉内壁控制点（equipment-dimensions §4.2，供体积↔液面查表） */
  innerHeightMm: number
  baseInnerMm: number
  shoulderHeightMm: number
  shoulderInnerMm: number
  neckInnerMm: number
}

export const FLASK_DIMS: FlaskDims[] = [
  {
    capacityUl: 125_000, baseMm: 66, heightMm: 113.5, neckMm: 34, wallMm: 1.5,
    innerHeightMm: 112.0, baseInnerMm: 63.0, shoulderHeightMm: 87.4, shoulderInnerMm: 37.1, neckInnerMm: 31.0,
  },
  {
    capacityUl: 250_000, baseMm: 83, heightMm: 138.2, neckMm: 34, wallMm: 1.5,
    innerHeightMm: 136.7, baseInnerMm: 80.0, shoulderHeightMm: 106.6, shoulderInnerMm: 37.1, neckInnerMm: 31.0,
  },
  {
    capacityUl: 500_000, baseMm: 101, heightMm: 177.5, neckMm: 39, wallMm: 1.5,
    innerHeightMm: 176.0, baseInnerMm: 98.0, shoulderHeightMm: 137.3, shoulderInnerMm: 43.0, neckInnerMm: 36.0,
  },
  {
    capacityUl: 1_000_000, baseMm: 127, heightMm: 211.5, neckMm: 39, wallMm: 1.5,
    innerHeightMm: 210.0, baseInnerMm: 124.0, shoulderHeightMm: 163.8, shoulderInnerMm: 43.0, neckInnerMm: 36.0,
  },
  {
    capacityUl: 3_000_000, baseMm: 190, heightMm: 250, neckMm: 70, wallMm: 1.8,
    innerHeightMm: 248.2, baseInnerMm: 186.4, shoulderHeightMm: 195.0, shoulderInnerMm: 79.0, neckInnerMm: 66.4,
  },
  {
    capacityUl: 5_000_000, baseMm: 228, heightMm: 253.2, neckMm: 96.2, wallMm: 1.5,
    innerHeightMm: 251.7, baseInnerMm: 225.0, shoulderHeightMm: 197.5, shoulderInnerMm: 110.5, neckInnerMm: 93.2,
  },
]

/** 按标称容量就近匹配摇瓶规格（内容包容量与表不完全一致时取最接近的一档）。 */
export function flaskDims(capacityUl: number): FlaskDims {
  let best = FLASK_DIMS[0]
  let bestDelta = Math.abs(best.capacityUl - capacityUl)
  for (const dims of FLASK_DIMS) {
    const delta = Math.abs(dims.capacityUl - capacityUl)
    if (delta < bestDelta) {
      best = dims
      bestDelta = delta
    }
  }
  return best
}

/** 15 mL 锥形离心管。 */
export const TUBE_MM = { diameter: 17, length: 120 }

/** 90 mm 培养皿。 */
export const DISH_MM = { diameter: 90, height: 15 }

/** 96 孔板（ANSI/SLAS）。 */
export const WELLPLATE_MM = { width: 127.76, depth: 85.48, height: 14.35 }

/** 通用枪头盒（SBS 占位）。 */
export const TIPBOX_MM = { width: 127.8, depth: 85.5, height: 60 }

/** DURAN GL45 库存瓶：容量 μL → 外径 / 含盖高（mm）。 */
export const STOCK_BOTTLE_MM: { capacityUl: number; diameterMm: number; heightMm: number }[] = [
  { capacityUl: 100_000, diameterMm: 56, heightMm: 105 },
  { capacityUl: 250_000, diameterMm: 70, heightMm: 143 },
  { capacityUl: 500_000, diameterMm: 86, heightMm: 181 },
  { capacityUl: 1_000_000, diameterMm: 101, heightMm: 230 },
]

/** 就近匹配 GL45 规格。 */
export function stockBottleDims(capacityUl: number): { diameterMm: number; heightMm: number } {
  let best = STOCK_BOTTLE_MM[0]
  let bestDelta = Math.abs(best.capacityUl - capacityUl)
  for (const dims of STOCK_BOTTLE_MM) {
    const delta = Math.abs(dims.capacityUl - capacityUl)
    if (delta < bestDelta) {
      best = dims
      bestDelta = delta
    }
  }
  return { diameterMm: best.diameterMm, heightMm: best.heightMm }
}
