import type { Segment } from '../content/types'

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

export function diameterAtHeightMm(segments: Segment[], heightMm: number): number {
  if (heightMm <= segments[0].heightMm) return segments[0].innerDiameterMm
  for (let index = 0; index < segments.length - 1; index += 1) {
    const lower = segments[index]
    const upper = segments[index + 1]
    if (heightMm <= upper.heightMm) {
      const ratio = (heightMm - lower.heightMm) / (upper.heightMm - lower.heightMm)
      return lower.innerDiameterMm + (upper.innerDiameterMm - lower.innerDiameterMm) * ratio
    }
  }
  return segments[segments.length - 1].innerDiameterMm
}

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
