import type { ContainerDef, Segment } from '../domain/types'
import {
  flaskDims as lookupFlaskDims,
  stockBottleDims,
  DISH_MM,
  SCALE,
  SHAKER_SCALE,
  TUBE_MM,
  WELLPLATE_MM,
  type FlaskDims,
} from '../domain/dimensions'
import { buildCalibratedTable, heightAtVolumeMm, type VolumeTable } from '../domain/geometry'
import { resolveLegacyItemId } from '../domain/contentPack'
import { containerSizePx } from '../domain/layout'
import { currentIndex } from '../data/currentIndex'
import { ITEM_MAP } from '../data/items'

/**
 * 容器几何库（S4-03，第 5 步改为读内容包）：真实尺寸（mm）→ 画布像素，以及体积 → 液面高度。
 *
 * - 比例尺见 domain/dimensions 的 SCALE（1 mm = 0.75，visual-style §1）。
 * - 摇瓶外形与内腔分段来自内容包 geometry（equipment-dimensions §4.2 初值 + 校准），
 *   不再查本地尺寸表；内容包找不到时回退 FLASK_DIMS（兼容直接调用的测试）。
 * - 液面高度用分段几何查表（下粗上细，非线性），不是体积比例线性拍脑袋。
 */

export { SCALE, SHAKER_SCALE }

export interface SizePx {
  w: number
  h: number
}

function flaskDefByCapacity(capacityUl: number): ContainerDef | undefined {
  for (const def of currentIndex().containers.values()) {
    if (def.kind === 'flask' && def.capacityUl === capacityUl) return def
  }
  return undefined
}

function stockDefByReagent(reagentId: string): ContainerDef | undefined {
  for (const def of currentIndex().containers.values()) {
    if (def.stock && def.reagentId === reagentId) return def
  }
  return undefined
}

/** 内容包几何 → 绘制用 FlaskDims（外轮廓 + 三段内腔控制点）。 */
function dimsFromDef(def: ContainerDef): FlaskDims | null {
  const outer = def.geometry.outer
  if (!outer) return null
  const segments = def.geometry.segments
  const last = segments[segments.length - 1]
  const shoulder = segments.length >= 3 ? segments[1] : last
  return {
    capacityUl: def.capacityUl,
    baseMm: outer.baseDiameterMm,
    heightMm: outer.heightMm,
    neckMm: outer.neckDiameterMm,
    wallMm: def.geometry.wallThicknessMm,
    innerHeightMm: last.heightMm,
    baseInnerMm: segments[0].innerDiameterMm,
    shoulderHeightMm: shoulder.heightMm,
    shoulderInnerMm: shoulder.innerDiameterMm,
    neckInnerMm: last.innerDiameterMm,
  }
}

function flaskSegments(dims: FlaskDims): Segment[] {
  return [
    { heightMm: 0, innerDiameterMm: dims.baseInnerMm },
    { heightMm: dims.shoulderHeightMm, innerDiameterMm: dims.shoulderInnerMm },
    { heightMm: dims.innerHeightMm, innerDiameterMm: dims.neckInnerMm },
  ]
}

/** 摇瓶绘制尺寸：内容包优先，回退本地表（仅用于包中不存在的容量）。 */
export function flaskDims(capacityUl: number): FlaskDims {
  const def = flaskDefByCapacity(capacityUl)
  const derived = def ? dimsFromDef(def) : null
  return derived ?? lookupFlaskDims(capacityUl)
}

const tableCache = new Map<number, VolumeTable>()

function volumeTable(capacityUl: number): VolumeTable {
  const cached = tableCache.get(capacityUl)
  if (cached) return cached
  const def = flaskDefByCapacity(capacityUl)
  const segments = def ? def.geometry.segments : flaskSegments(lookupFlaskDims(capacityUl))
  const table = buildCalibratedTable(segments, capacityUl).table
  tableCache.set(capacityUl, table)
  return table
}

/** 液面高度（px，自瓶底向上）。空液返回 0。 */
export function liquidHeightPx(capacityUl: number, volumeUl: number): number {
  if (volumeUl <= 0) return 0
  const mm = heightAtVolumeMm(volumeTable(capacityUl), volumeUl)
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
 * 任意物品的绘制/命中尺寸（px），按 itemId 查询，只依赖定义不依赖实例状态。
 * 容器一律委托领域层 containerSizePx（与槽内落点同一公式，防再漂移）；
 * 设备/工具沿用视觉类型常量。
 */
export function itemSizePx(itemId: string): SizePx {
  const def = ITEM_MAP[itemId]
  if (!def) return { w: 64, h: 80 }

  // 容器（含库存瓶走旧 id 映射）：与 domain/layout.containerSizePx 同源
  if (def.category !== 'equipment' && def.visual !== 'pipette' && def.visual !== 'tipbox') {
    const index = currentIndex()
    const container = index.containers.get(resolveLegacyItemId(index, itemId))
    if (container) return containerSizePx(container)
  }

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
      // 库存瓶按试剂找内容包定义（GL45 外形），回退按瓶装量查表
      const stock = stockDefByReagent(itemId)
      const outer = stock?.geometry.outer
      if (outer) return { w: outer.baseDiameterMm * SCALE, h: outer.heightMm * SCALE }
      const bottle = stockBottleDims((def.defaultVolume ?? 500) * 1000)
      return { w: bottle.diameterMm * SCALE, h: bottle.heightMm * SCALE }
    }
    case 'beaker':
      return { w: 64, h: 76 }
    case 'pipette':
      return { w: 26, h: 108 }
    case 'tipbox':
      return { w: 68, h: 44 }
    case 'shaker':
      // 真实外形 540×720 mm × SHAKER_SCALE（显示缩小，真实毫米不变）
      return { w: 540 * SHAKER_SCALE, h: 720 * SHAKER_SCALE }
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
