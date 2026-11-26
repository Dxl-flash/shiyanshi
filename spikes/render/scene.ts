import type { Segment } from '../content/types'
import { heightAtVolumeMm, type VolumeTable } from '../geometry/geometry'
import { formatVolume } from '../units/units'

export interface FlaskView {
  x: number
  tableY: number
  scale: number
  outer: { heightMm: number; baseDiameterMm: number; neckDiameterMm: number }
  segments: Segment[]
  table: VolumeTable
  capacityUl: number
  volumeUl: number
  colorHex: string
  wallThicknessMm: number
  sloshRad: number
  shaking: boolean
  sealed: boolean
  label?: string
  graduationsMl?: number[]
  timeMs?: number
}

export interface SceneOptions {
  width: number
  height: number
  timeMs: number
  main: FlaskView
  compare: { small: FlaskView; large: FlaskView } | null
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.lineTo(x + width - r, y)
  ctx.quadraticCurveTo(x + width, y, x + width, y + r)
  ctx.lineTo(x + width, y + height - r)
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
  ctx.lineTo(x + r, y + height)
  ctx.quadraticCurveTo(x, y + height, x, y + height - r)
  ctx.lineTo(x, y + r)
  ctx.quadraticCurveTo(x, y, x + r, y)
  ctx.closePath()
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '')
  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16),
  ]
}

function shadeHex(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex)
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
  return `rgb(${clamp(r + amount)}, ${clamp(g + amount)}, ${clamp(b + amount)})`
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function outerHeight(view: FlaskView): number {
  return view.outer.heightMm * view.scale
}

function outerTopY(view: FlaskView): number {
  return view.tableY - outerHeight(view)
}

interface InnerShape {
  baseHalf: number
  shoulderHalf: number
  neckHalf: number
  shoulderY: number
  topY: number
  innerHeightMm: number
  shoulderHeightMm: number
}

function innerShape(view: FlaskView): InnerShape {
  const wall = view.wallThicknessMm
  const innerHeightMm = Math.max(0.1, view.outer.heightMm - wall)
  const shoulderHeightMm = innerHeightMm * 0.78
  const outerNeckHalf = view.outer.neckDiameterMm / 2
  return {
    baseHalf: Math.max(0.5, (view.outer.baseDiameterMm / 2 - wall) * view.scale),
    shoulderHalf: Math.max(0.5, (outerNeckHalf * 1.18 - wall) * view.scale),
    neckHalf: Math.max(0.5, (outerNeckHalf - wall) * view.scale),
    shoulderY: view.tableY - shoulderHeightMm * view.scale,
    topY: view.tableY - innerHeightMm * view.scale,
    innerHeightMm,
    shoulderHeightMm,
  }
}

function innerTopY(view: FlaskView): number {
  return innerShape(view).topY
}

function innerDiameterAtHeight(view: FlaskView, heightMm: number): number {
  const wall = view.wallThicknessMm
  const shape = innerShape(view)
  const base = Math.max(0.1, view.outer.baseDiameterMm - 2 * wall)
  const shoulder = Math.max(0.1, view.outer.neckDiameterMm * 1.18 - 2 * wall)
  const neck = Math.max(0.1, view.outer.neckDiameterMm - 2 * wall)
  const height = Math.max(0, Math.min(heightMm, shape.innerHeightMm))
  if (height <= shape.shoulderHeightMm) {
    const ratio = shape.shoulderHeightMm === 0 ? 0 : height / shape.shoulderHeightMm
    return base + (shoulder - base) * ratio
  }
  const ratio =
    (height - shape.shoulderHeightMm) /
    Math.max(0.001, shape.innerHeightMm - shape.shoulderHeightMm)
  return shoulder + (neck - shoulder) * ratio
}

function outerHalfBase(view: FlaskView): number {
  return (view.outer.baseDiameterMm / 2) * view.scale
}

function outerHalfNeck(view: FlaskView): number {
  return (view.outer.neckDiameterMm / 2) * view.scale
}

function innerHalfTop(view: FlaskView): number {
  return innerShape(view).neckHalf
}

function outerGlassSubpath(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const height = outerHeight(view)
  const halfBase = outerHalfBase(view)
  const halfNeck = outerHalfNeck(view)
  const topY = outerTopY(view)
  const shoulderY = view.tableY - height * 0.78
  const halfShoulder = halfNeck * 1.18

  ctx.moveTo(view.x - halfBase, view.tableY)
  ctx.quadraticCurveTo(
    view.x - halfBase * 0.86,
    shoulderY + (view.tableY - shoulderY) * 0.28,
    view.x - halfShoulder,
    shoulderY,
  )
  ctx.lineTo(view.x - halfNeck, topY)
  ctx.lineTo(view.x + halfNeck, topY)
  ctx.lineTo(view.x + halfShoulder, shoulderY)
  ctx.quadraticCurveTo(
    view.x + halfBase * 0.86,
    shoulderY + (view.tableY - shoulderY) * 0.28,
    view.x + halfBase,
    view.tableY,
  )
  ctx.ellipse(view.x, view.tableY, halfBase, halfBase * 0.16, 0, 0, Math.PI, false)
  ctx.closePath()
}

function innerGlassSubpath(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const shape = innerShape(view)
  ctx.moveTo(view.x - shape.baseHalf, view.tableY)
  ctx.quadraticCurveTo(
    view.x - shape.baseHalf * 0.88,
    shape.shoulderY + (view.tableY - shape.shoulderY) * 0.26,
    view.x - shape.shoulderHalf,
    shape.shoulderY,
  )
  ctx.lineTo(view.x - shape.neckHalf, shape.topY)
  ctx.lineTo(view.x + shape.neckHalf, shape.topY)
  ctx.lineTo(view.x + shape.shoulderHalf, shape.shoulderY)
  ctx.quadraticCurveTo(
    view.x + shape.baseHalf * 0.88,
    shape.shoulderY + (view.tableY - shape.shoulderY) * 0.26,
    view.x + shape.baseHalf,
    view.tableY,
  )
  ctx.ellipse(view.x, view.tableY, shape.baseHalf, shape.baseHalf * 0.16, 0, 0, Math.PI, false)
  ctx.closePath()
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const background = ctx.createLinearGradient(0, 0, 0, height)
  background.addColorStop(0, '#E9EEF4')
  background.addColorStop(1, '#D6DEE8')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  const tableY = height * 0.82
  const table = ctx.createLinearGradient(0, tableY, 0, height)
  table.addColorStop(0, '#D7DFE9')
  table.addColorStop(1, '#C7D2DE')
  ctx.fillStyle = table
  ctx.fillRect(0, tableY, width, height - tableY)

  ctx.strokeStyle = 'rgba(120, 140, 160, 0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, tableY + 0.5)
  ctx.lineTo(width, tableY + 0.5)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(90, 110, 130, 0.055)'
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, tableY)
    ctx.lineTo(x + 0.5, height)
    ctx.stroke()
  }

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.55,
    Math.min(width, height) * 0.22,
    width * 0.5,
    height * 0.55,
    Math.max(width, height) * 0.78,
  )
  vignette.addColorStop(0, 'rgba(25, 35, 50, 0)')
  vignette.addColorStop(1, 'rgba(25, 35, 50, 0.10)')
  ctx.fillStyle = vignette
  ctx.fillRect(0, 0, width, height)
}

function drawReflection(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const liquidHeight = heightAtVolumeMm(view.table, view.volumeUl)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, view.tableY, 4000, 2000)
  ctx.clip()
  ctx.translate(0, view.tableY)
  ctx.scale(1, -0.22)
  ctx.translate(0, -view.tableY)
  ctx.globalAlpha = 0.12

  ctx.beginPath()
  outerGlassSubpath(ctx, view)
  ctx.fillStyle = 'rgba(110, 140, 165, 0.55)'
  ctx.fill()

  if (liquidHeight > 0) {
    ctx.beginPath()
    innerGlassSubpath(ctx, view)
    ctx.clip()
    ctx.fillStyle = hexToRgba(view.colorHex, 0.65)
    ctx.fillRect(
      view.x - outerHalfBase(view),
      view.tableY - liquidHeight * view.scale,
      outerHalfBase(view) * 2,
      liquidHeight * view.scale,
    )
  }
  ctx.restore()
}

function drawShadow(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const halfBase = outerHalfBase(view)
  ctx.save()
  ctx.fillStyle = 'rgba(20, 30, 45, 0.14)'
  ctx.beginPath()
  ctx.ellipse(view.x + 14, view.tableY + 16, halfBase * 1.02, halfBase * 0.22, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = 'rgba(20, 30, 45, 0.12)'
  ctx.beginPath()
  ctx.ellipse(view.x + 4, view.tableY + 6, halfBase * 0.92, halfBase * 0.16, 0, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = hexToRgba(view.colorHex, 0.12)
  ctx.beginPath()
  ctx.ellipse(view.x, view.tableY + 24, halfBase * 0.9, halfBase * 0.1, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawGlassWall(ctx: CanvasRenderingContext2D, view: FlaskView) {
  ctx.save()
  ctx.beginPath()
  outerGlassSubpath(ctx, view)
  innerGlassSubpath(ctx, view)
  ctx.fillStyle = 'rgba(205, 226, 240, 0.38)'
  ctx.fill('evenodd')
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  outerGlassSubpath(ctx, view)
  ctx.strokeStyle = 'rgba(28, 52, 72, 0.65)'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  innerGlassSubpath(ctx, view)
  ctx.strokeStyle = 'rgba(70, 100, 125, 0.28)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.beginPath()
  innerGlassSubpath(ctx, view)
  ctx.clip()
  const back = ctx.createLinearGradient(0, innerTopY(view), 0, view.tableY)
  back.addColorStop(0, 'rgba(225, 240, 250, 0.25)')
  back.addColorStop(0.5, 'rgba(200, 222, 238, 0.10)')
  back.addColorStop(1, 'rgba(180, 205, 222, 0.06)')
  ctx.fillStyle = back
  ctx.fillRect(
    view.x - outerHalfBase(view) - 10,
    innerTopY(view),
    outerHalfBase(view) * 2 + 20,
    view.tableY - innerTopY(view),
  )
  ctx.restore()
}

function drawLiquid(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const liquidHeight = heightAtVolumeMm(view.table, view.volumeUl)
  if (liquidHeight <= 0.5) return

  const halfBase = outerHalfBase(view)
  const topY = view.tableY - liquidHeight * view.scale
  const halfLiquid = (innerDiameterAtHeight(view, liquidHeight) / 2) * view.scale

  ctx.save()
  ctx.beginPath()
  innerGlassSubpath(ctx, view)
  ctx.clip()
  ctx.translate(view.x, view.tableY)
  ctx.rotate(view.sloshRad)
  ctx.translate(-view.x, -view.tableY)

  const liquid = ctx.createLinearGradient(0, topY, 0, view.tableY)
  liquid.addColorStop(0, shadeHex(view.colorHex, 14))
  liquid.addColorStop(0.4, view.colorHex)
  liquid.addColorStop(1, shadeHex(view.colorHex, -38))
  ctx.fillStyle = liquid
  ctx.fillRect(view.x - halfBase - 20, topY, halfBase * 2 + 40, view.tableY - topY + 10)

  const crossLight = ctx.createLinearGradient(view.x - halfLiquid, 0, view.x + halfLiquid, 0)
  crossLight.addColorStop(0, 'rgba(255, 255, 255, 0.24)')
  crossLight.addColorStop(0.35, 'rgba(255, 255, 255, 0.02)')
  crossLight.addColorStop(0.8, 'rgba(0, 0, 0, 0.03)')
  crossLight.addColorStop(1, 'rgba(0, 0, 0, 0.10)')
  ctx.fillStyle = crossLight
  ctx.fillRect(view.x - halfBase, topY, halfBase * 2, view.tableY - topY)

  const bottomShadow = ctx.createLinearGradient(0, view.tableY - 46 * view.scale, 0, view.tableY)
  bottomShadow.addColorStop(0, 'rgba(0, 0, 0, 0)')
  bottomShadow.addColorStop(1, 'rgba(0, 0, 0, 0.12)')
  ctx.fillStyle = bottomShadow
  ctx.fillRect(view.x - halfBase, view.tableY - 46 * view.scale, halfBase * 2, 46 * view.scale)

  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfLiquid, halfLiquid * 0.15, 0, 0, Math.PI * 2)
  const surface = ctx.createLinearGradient(0, topY - halfLiquid * 0.15, 0, topY + halfLiquid * 0.15)
  surface.addColorStop(0, shadeHex(view.colorHex, 32))
  surface.addColorStop(0.55, shadeHex(view.colorHex, 10))
  surface.addColorStop(1, shadeHex(view.colorHex, -4))
  ctx.fillStyle = surface
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(view.x, topY + 2, halfLiquid * 0.96, halfLiquid * 0.12, 0, 0, Math.PI)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.045)'
  ctx.fill()

  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfLiquid * 0.98, halfLiquid * 0.14, 0, Math.PI + 0.12, Math.PI * 2 - 0.12)
  ctx.strokeStyle = 'rgba(40, 55, 70, 0.10)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfLiquid * 0.94, halfLiquid * 0.14, 0, 0.15, Math.PI - 0.15)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)'
  ctx.lineWidth = 1.6
  ctx.stroke()

  if (view.shaking) {
    const bubbles = 10
    for (let index = 0; index < bubbles; index += 1) {
      const phase = ((view.timeMs ?? 0) / 1400 + index * 0.137) % 1
      const bubbleY = view.tableY - phase * liquidHeight * view.scale
      const bubbleX = view.x + Math.sin(index * 2.3 + (view.timeMs ?? 0) / 500) * halfLiquid * 0.55
      const radius = 1.5 + (index % 3)
      ctx.beginPath()
      ctx.arc(bubbleX, bubbleY, radius, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(255, 255, 255, ${0.22 + 0.18 * (1 - phase)})`
      ctx.fill()
      ctx.beginPath()
      ctx.arc(bubbleX - radius * 0.3, bubbleY - radius * 0.3, radius * 0.3, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)'
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawFrontGlass(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const halfBase = outerHalfBase(view)
  const topY = innerTopY(view)
  ctx.save()
  ctx.beginPath()
  innerGlassSubpath(ctx, view)
  ctx.clip()

  const front = ctx.createLinearGradient(view.x - halfBase, 0, view.x + halfBase, 0)
  front.addColorStop(0, 'rgba(255, 255, 255, 0.34)')
  front.addColorStop(0.16, 'rgba(255, 255, 255, 0.05)')
  front.addColorStop(0.55, 'rgba(255, 255, 255, 0)')
  front.addColorStop(0.86, 'rgba(255, 255, 255, 0.09)')
  front.addColorStop(1, 'rgba(255, 255, 255, 0.26)')
  ctx.fillStyle = front
  ctx.fillRect(view.x - halfBase, topY, halfBase * 2, view.tableY - topY)

  const highlight = ctx.createLinearGradient(view.x - halfBase * 0.78, 0, view.x - halfBase * 0.34, 0)
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0)')
  highlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.55)')
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = highlight
  ctx.fillRect(view.x - halfBase * 0.82, topY, halfBase * 0.55, view.tableY - topY)

  const rightShadow = ctx.createLinearGradient(view.x + halfBase * 0.55, 0, view.x + halfBase, 0)
  rightShadow.addColorStop(0, 'rgba(20, 40, 60, 0)')
  rightShadow.addColorStop(1, 'rgba(20, 40, 60, 0.07)')
  ctx.fillStyle = rightShadow
  ctx.fillRect(view.x + halfBase * 0.55, topY, halfBase * 0.45, view.tableY - topY)
  ctx.restore()
}

function drawVentCap(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const x = view.x
  const mouthY = outerTopY(view) - 2
  const neckHalf = outerHalfNeck(view)
  const capHalf = neckHalf * 1.12
  const capHeightMm = Math.max(12, Math.min(32, view.outer.neckDiameterMm * 0.45))
  const height = capHeightMm * view.scale
  const topY = mouthY - height
  const ellipseRatio = 0.30

  const bodyPath = () => {
    ctx.beginPath()
    ctx.moveTo(x - capHalf, mouthY)
    ctx.lineTo(x - capHalf, topY)
    ctx.ellipse(x, topY, capHalf, capHalf * ellipseRatio, 0, Math.PI, Math.PI * 2, false)
    ctx.lineTo(x + capHalf, mouthY)
    ctx.ellipse(x, mouthY, capHalf, capHalf * ellipseRatio, 0, 0, Math.PI, false)
    ctx.closePath()
  }

  ctx.save()

  ctx.beginPath()
  ctx.ellipse(x, mouthY + 2, capHalf * 1.04, capHalf * 0.18, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(20, 30, 45, 0.14)'
  ctx.fill()

  bodyPath()
  const body = ctx.createLinearGradient(x - capHalf, 0, x + capHalf, 0)
  body.addColorStop(0, '#EAF1F8')
  body.addColorStop(0.18, '#DDE7F1')
  body.addColorStop(0.55, '#CFDBE7')
  body.addColorStop(0.82, '#BFCDDC')
  body.addColorStop(1, '#AEBFD0')
  ctx.fillStyle = body
  ctx.fill()
  ctx.strokeStyle = 'rgba(30, 55, 75, 0.55)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  ctx.save()
  bodyPath()
  ctx.clip()
  ctx.strokeStyle = 'rgba(70, 95, 120, 0.18)'
  ctx.lineWidth = 1
  const ribCount = 14
  for (let index = 0; index < ribCount; index += 1) {
    const ratio = (index + 0.5) / ribCount
    const ribX = -capHalf + capHalf * 2 * ratio
    ctx.beginPath()
    ctx.moveTo(x + ribX, mouthY - 2)
    ctx.lineTo(x + ribX, topY + 3)
    ctx.stroke()
  }

  ctx.strokeStyle = 'rgba(70, 95, 120, 0.22)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.ellipse(x, mouthY - 1, capHalf * 0.98, capHalf * ellipseRatio * 0.98, 0, 0.1, Math.PI - 0.1)
  ctx.stroke()
  ctx.restore()

  ctx.beginPath()
  ctx.ellipse(x, topY, capHalf, capHalf * ellipseRatio, 0, 0, Math.PI * 2)
  const topFill = ctx.createLinearGradient(0, topY - capHalf * ellipseRatio, 0, topY + capHalf * ellipseRatio)
  topFill.addColorStop(0, '#F6FAFD')
  topFill.addColorStop(1, '#DCE7F2')
  ctx.fillStyle = topFill
  ctx.fill()
  ctx.strokeStyle = 'rgba(30, 55, 75, 0.55)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  const filterHalf = capHalf * 0.62
  ctx.beginPath()
  ctx.ellipse(x, topY, filterHalf, filterHalf * ellipseRatio, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#F1F6FB'
  ctx.fill()
  ctx.strokeStyle = 'rgba(70, 100, 125, 0.28)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(x, topY, filterHalf * 0.92, filterHalf * ellipseRatio * 0.92, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(70, 100, 125, 0.18)'
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      const dx = (column - 1) * filterHalf * 0.45
      const dy = (row - 1) * filterHalf * ellipseRatio * 0.45
      ctx.beginPath()
      ctx.arc(x + dx, topY + dy, Math.max(0.8, filterHalf * 0.045), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()

  ctx.beginPath()
  ctx.ellipse(x, topY, filterHalf * 0.22, filterHalf * ellipseRatio * 0.22, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(50, 75, 95, 0.25)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.lineWidth = 0.8
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(x, topY, capHalf * 0.96, capHalf * ellipseRatio * 0.96, 0, 0.12, Math.PI - 0.12)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  ctx.save()
  bodyPath()
  ctx.clip()
  const highlight = ctx.createLinearGradient(x - capHalf * 0.85, 0, x - capHalf * 0.35, 0)
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0)')
  highlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.45)')
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = highlight
  ctx.fillRect(x - capHalf * 0.9, topY, capHalf * 0.6, mouthY - topY)
  ctx.restore()

  ctx.restore()
}

function drawRimAndSeal(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const top = outerTopY(view)
  const halfNeck = outerHalfNeck(view)
  const mouthHalf = innerHalfTop(view)

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(view.x, top, mouthHalf, mouthHalf * 0.30, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(45, 65, 85, 0.14)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(30, 55, 75, 0.42)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(view.x, top, halfNeck, halfNeck * 0.34, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(30, 55, 75, 0.52)'
  ctx.lineWidth = 2.2
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(view.x, top, halfNeck * 0.96, halfNeck * 0.32, 0, 0.1, Math.PI - 0.1)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.60)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.restore()

  if (view.sealed) drawVentCap(ctx, view)
}

function drawLabel(ctx: CanvasRenderingContext2D, view: FlaskView) {
  if (!view.label) return
  const height = outerHeight(view)
  const halfBase = outerHalfBase(view)
  const labelWidth = Math.min(halfBase * 1.55, 118)
  const labelHeight = 34
  const centerY = view.tableY - height * 0.52

  ctx.save()
  ctx.translate(view.x, centerY)
  ctx.rotate(-0.025)
  ctx.shadowColor = 'rgba(20, 30, 45, 0.14)'
  ctx.shadowBlur = 4
  ctx.shadowOffsetY = 2
  roundedRect(ctx, -labelWidth / 2, -labelHeight / 2, labelWidth, labelHeight, 5)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
  ctx.strokeStyle = 'rgba(205, 213, 223, 0.9)'
  ctx.lineWidth = 1
  ctx.stroke()

  ctx.fillStyle = '#1E2632'
  ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(view.label, 0, -6, labelWidth - 8)
  ctx.fillStyle = '#6C7889'
  ctx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText(formatVolume(view.volumeUl), 0, 9, labelWidth - 8)
  ctx.restore()
}

function drawGraduations(ctx: CanvasRenderingContext2D, view: FlaskView) {
  if (!view.graduationsMl?.length) return
  ctx.save()
  ctx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillStyle = 'rgba(45, 70, 90, 0.65)'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.32)'
  ctx.lineWidth = 1

  for (const graduationMl of view.graduationsMl) {
    const volumeUl = graduationMl * 1000
    if (volumeUl > view.capacityUl) continue
    const heightMm = heightAtVolumeMm(view.table, volumeUl)
    const y = view.tableY - heightMm * view.scale
    const halfInner = (innerDiameterAtHeight(view, heightMm) / 2) * view.scale
    const x0 = view.x + halfInner - 4
    const x1 = view.x + halfInner + 2
    ctx.beginPath()
    ctx.moveTo(x0, y)
    ctx.lineTo(x1, y)
    ctx.stroke()
    ctx.fillText(String(graduationMl), x1 + 4, y)
  }
  ctx.restore()
}

export function drawFlask(ctx: CanvasRenderingContext2D, view: FlaskView) {
  drawReflection(ctx, view)
  drawShadow(ctx, view)
  drawGlassWall(ctx, view)
  drawLiquid(ctx, view)
  drawFrontGlass(ctx, view)
  drawRimAndSeal(ctx, view)
  drawGraduations(ctx, view)
  drawLabel(ctx, view)
}

export function drawScene(ctx: CanvasRenderingContext2D, options: SceneOptions) {
  ctx.clearRect(0, 0, options.width, options.height)
  drawBackground(ctx, options.width, options.height)
  options.main.timeMs = options.timeMs
  if (options.compare) {
    options.compare.small.timeMs = options.timeMs
    options.compare.large.timeMs = options.timeMs
  }

  if (options.compare) {
    const cardX = options.width * 0.71
    const cardY = options.height * 0.42
    const cardWidth = options.width * 0.27
    const cardHeight = options.height * 0.46
    roundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 16)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(180, 195, 210, 0.8)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.save()
    ctx.fillStyle = '#5F6C7D'
    ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('对比区 · 同一比例尺 0.75 px/mm · 125 : 5000 = 1 : 2.23', cardX + 14, cardY + 20)
    ctx.restore()

    drawFlask(ctx, options.compare.small)
    drawFlask(ctx, options.compare.large)
    ctx.save()
    ctx.fillStyle = '#5F6C7D'
    ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('125 mL', options.compare.small.x, options.compare.small.tableY + 30)
    ctx.fillText('5000 mL', options.compare.large.x, options.compare.large.tableY + 30)
    ctx.restore()
  }

  drawFlask(ctx, options.main)

  ctx.save()
  ctx.fillStyle = '#5F6C7D'
  ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(
    `细节视图 · ${formatVolume(options.main.volumeUl)} / ${formatVolume(options.main.capacityUl)} · 2.0 px/mm`,
    options.main.x,
    options.main.tableY + 38,
  )
  ctx.restore()
}
