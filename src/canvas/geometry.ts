import type { Segment } from '../domain/types'
import {
  flaskDims,
  stockBottleDims,
  DISH_MM,
  SCALE,
  TUBE_MM,
  WELLPLATE_MM,
  type FlaskDims,
} from '../domain/dimensions'
import { buildCalibratedTable, heightAtVolumeMm, type VolumeTable } from '../domain/geometry'
import { ITEM_MAP } from '../data/items'

/**
 * 容器几何库（S4-03）：真实尺寸（mm）→ 画布像素，以及体积 → 液面高度。
 *
 * - 比例尺见 domain/dimensions 的 SCALE（1 mm = 0.75，visual-style §1）。
 * - 液面高度用 domain 的分段几何查表（三角瓶下粗上细，非线性），不是体积比例线性拍脑袋。
 * - 视觉轮廓用 equipment-dimensions 的真实外径；查表用按标称容量校准后的体积表
 *   （校准只改体积表，不改视觉壁厚，见 equipment-dimensions §4.3）。
 */

export { SCALE, flaskDims }

export interface SizePx {
  w: number
  h: number
}

function flaskSegments(dims: FlaskDims): Segment[] {
  return [
    { heightMm: 0, innerDiameterMm: dims.baseInnerMm },
    { heightMm: dims.shoulderHeightMm, innerDiameterMm: dims.shoulderInnerMm },
    { heightMm: dims.innerHeightMm, innerDiameterMm: dims.neckInnerMm },
  ]
}

const tableCache = new Map<number, VolumeTable>()

function volumeTable(capacityUl: number): VolumeTable {
  const cached = tableCache.get(capacityUl)
  if (cached) return cached
  const dims = flaskDims(capacityUl)
  const table = buildCalibratedTable(flaskSegments(dims), capacityUl).table
  tableCache.set(capacityUl, table)
  return table
}

/** 液面高度（px，自瓶底向上）。空液返回 0。 */
export function liquidHeightPx(capacityUl: number, volumeUl: number): number {
  if (volumeUl <= 0) return 0
  const dims = flaskDims(capacityUl)
  const mm = heightAtVolumeMm(volumeTable(dims.capacityUl), volumeUl)
  return mm * SCALE
}

/** 该高度处的内径（mm），用于液面椭圆宽度；线性插值控制点。 */
export function innerDiameterMm(capacityUl: number, heightMm: number): number {
  const dims = flaskDims(capacityUl)
  const h = Math.max(0, Math.min(heightMm, dims.innerHeightMm))
  if (h <= dims.shoulderHeightMm) {
    const ratio = dims.shoulderHeightMm === 0 ? 0 : h / dims.shoulderHeightMm
    return dims.baseInnerMm + (dims.shoulderInnerMm - dims.baseInnerMm) * ratio
  }
  const span = Math.max(0.001, dims.innerHeightMm - dims.shoulderHeightMm)
  const ratio = (h - dims.shoulderHeightMm) / span
  return dims.shoulderInnerMm + (dims.neckInnerMm - dims.shoulderInnerMm) * ratio
}

/** 摇瓶外轮廓尺寸（px）。 */
export function flaskSizePx(capacityUl: number): SizePx {
  const dims = flaskDims(capacityUl)
  return { w: dims.baseMm * SCALE, h: dims.heightMm * SCALE }
}

/**
 * 任意物品的绘制/命中尺寸（px），按 itemId 查询，只依赖定义不依赖实例状态
 * （App.dropItem 只传 itemId）。容器用真实尺寸；设备/工具沿用第 3 步简化尺寸
 * （设备真实化在 S4-05）。
 */
export function itemSizePx(itemId: string): SizePx {
  const def = ITEM_MAP[itemId]
  if (!def) return { w: 64, h: 80 }

  switch (def.visual) {
    case 'flask':
      return flaskSizePx(def.capacityUl ?? 250_000)
    case 'tube':
      return { w: TUBE_MM.diameter * SCALE, h: TUBE_MM.length * SCALE }
    case 'dish':
      // 俯视 2.5D：顶面椭圆（高宽比 0.6）+ 盘壁
      return { w: DISH_MM.diameter * SCALE, h: (DISH_MM.diameter * 0.6 + DISH_MM.height) * SCALE }
    case 'wellplate':
      return { w: WELLPLATE_MM.width * SCALE, h: WELLPLATE_MM.depth * SCALE }
    case 'bottle': {
      // 试剂库存瓶按瓶装量匹配 GL45 规格
      const dims = stockBottleDims((def.defaultVolume ?? 500) * 1000)
      return { w: dims.diameterMm * SCALE, h: dims.heightMm * SCALE }
    }
    case 'beaker':
      return { w: 64, h: 76 }
    case 'pipette':
      return { w: 26, h: 108 }
    case 'tipbox':
      return { w: 68, h: 44 }
    case 'shaker':
      return { w: 190, h: 208 }
    case 'centrifuge':
      return { w: 150, h: 100 }
    case 'incubator':
      return { w: 146, h: 148 }
    case 'hood':
      return { w: 168, h: 116 }
    case 'microscope':
      return { w: 96, h: 112 }
    default:
      return { w: 64, h: 80 }
  }
}
