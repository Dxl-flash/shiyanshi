import type { ContainerDef, Geometry, Segment } from './types'

/** 容器几何：体积 ↔ 液面高度（spec 7.3、TC-PROP-GEO）。 */

export interface VolumeTable {
  heightsMm: number[]
  volumesUl: number[]
}

export interface CalibrationResult {
  segments: Segment[]
  achievedUl: number
  errorRatio: number
}

function sectorVolumeUl(d1: number, d2: number, dh: number): number {
  return (Math.PI / 12) * (d1 * d1 + d1 * d2 + d2 * d2) * dh
}

export function integrateVolumeUl(segments: Segment[]): number {
  let volume = 0
  for (let index = 0; index < segments.length - 1; index += 1) {
    const lower = segments[index]
    const upper = segments[index + 1]
    const dh = upper.heightMm - lower.heightMm
    if (dh <= 0) continue
    volume += sectorVolumeUl(lower.innerDiameterMm, upper.innerDiameterMm, dh)
  }
  return volume
}

/** 体积单位换算：1 mL = 1000 mm³，所以 mm³ 与 μL 数值相同。 */
export function volumeAtHeightUl(segments: Segment[], heightMm: number): number {
  if (heightMm <= 0) return 0
  let volume = 0
  for (let index = 0; index < segments.length - 1; index += 1) {
    const lower = segments[index]
    const upper = segments[index + 1]
    if (heightMm <= lower.heightMm) break
    const top = Math.min(heightMm, upper.heightMm)
    const dh = top - lower.heightMm
    if (dh > 0) {
      const ratio = dh / (upper.heightMm - lower.heightMm)
      const topDiameter = lower.innerDiameterMm + (upper.innerDiameterMm - lower.innerDiameterMm) * ratio
      volume += sectorVolumeUl(lower.innerDiameterMm, topDiameter, dh)
    }
    if (heightMm <= upper.heightMm) break
  }
  return volume
}

export function buildVolumeTable(segments: Segment[], stepMm = 1): VolumeTable {
  const maxHeight = segments[segments.length - 1].heightMm
  const heightsMm: number[] = []
  const volumesUl: number[] = []
  for (let height = 0; height < maxHeight; height += stepMm) {
    heightsMm.push(height)
    volumesUl.push(volumeAtHeightUl(segments, height))
  }
  if (heightsMm[heightsMm.length - 1] !== maxHeight) {
    heightsMm.push(maxHeight)
    volumesUl.push(volumeAtHeightUl(segments, maxHeight))
  }
  return { heightsMm, volumesUl }
}

export function heightAtVolumeMm(table: VolumeTable, volumeUl: number): number {
  const { heightsMm, volumesUl } = table
  if (volumeUl <= 0) return 0
  const maximum = volumesUl[volumesUl.length - 1]
  if (volumeUl >= maximum) return heightsMm[heightsMm.length - 1]

  let low = 0
  let high = volumesUl.length - 1
  while (low + 1 < high) {
    const middle = Math.floor((low + high) / 2)
    if (volumesUl[middle] <= volumeUl) low = middle
    else high = middle
  }

  const v0 = volumesUl[low]
  const v1 = volumesUl[high]
  const ratio = v1 === v0 ? 0 : (volumeUl - v0) / (v1 - v0)
  return heightsMm[low] + (heightsMm[high] - heightsMm[low]) * ratio
}

function isCylinder(segments: Segment[]): boolean {
  const first = segments[0].innerDiameterMm
  return segments.every((segment) => Math.abs(segment.innerDiameterMm - first) < 1e-6)
}

export function calibrateToCapacity(segments: Segment[], capacityUl: number): CalibrationResult {
  const cylinder = isCylinder(segments)
  const scaled = (factor: number): Segment[] =>
    segments.map((segment, index) => {
      if (!cylinder && index === segments.length - 1) return { ...segment }
      return { ...segment, innerDiameterMm: segment.innerDiameterMm * factor }
    })

  let low = 0.05
  let high = 10
  for (let iteration = 0; iteration < 80; iteration += 1) {
    const middle = (low + high) / 2
    if (integrateVolumeUl(scaled(middle)) < capacityUl) low = middle
    else high = middle
  }
  const result = scaled((low + high) / 2)
  const achievedUl = integrateVolumeUl(result)
  return {
    segments: result,
    achievedUl,
    errorRatio: capacityUl === 0 ? 0 : Math.abs(achievedUl - capacityUl) / capacityUl,
  }
}

export function buildCalibratedTable(
  segments: Segment[],
  capacityUl: number,
  stepMm = 1,
): CalibrationResult & { table: VolumeTable } {
  const calibration = calibrateToCapacity(segments, capacityUl)
  return { ...calibration, table: buildVolumeTable(calibration.segments, stepMm) }
}

/**
 * 为旧 v0.1 的容器生成一个与标称容量精确匹配的圆柱几何。
 * 旧数据没有内腔形状，第 2 步只需要一个确定、单调的液面换算；
 * 第 4 步正式几何库再替换。
 */
export function cylinderGeometry(capacityUl: number, heightMm: number, wallThicknessMm = 1): Geometry {
  const volumeMm3 = capacityUl
  const area = volumeMm3 / heightMm
  const innerDiameterMm = Math.sqrt((4 * area) / Math.PI)
  return {
    unit: 'mm',
    segments: [
      { heightMm: 0, innerDiameterMm },
      { heightMm, innerDiameterMm },
    ],
    mouth: { heightMm, outerDiameterMm: innerDiameterMm + 2 * wallThicknessMm },
    wallThicknessMm,
    graduationsMl: [],
  }
}

export function tableForContainer(def: ContainerDef): VolumeTable {
  const calibration = buildCalibratedTable(def.geometry.segments, def.capacityUl)
  return calibration.table
}
