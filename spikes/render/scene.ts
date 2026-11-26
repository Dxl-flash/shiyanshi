import type { Segment } from '../content/types'
import { diameterAtHeightMm, heightAtVolumeMm, type VolumeTable } from '../geometry/geometry'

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

function glassPath(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const height = view.outer.heightMm * view.scale
  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  const halfNeck = (view.outer.neckDiameterMm / 2) * view.scale
  const topY = view.tableY - height
  const shoulderY = view.tableY - height * 0.78
  const halfShoulder = halfNeck * 1.18

  ctx.beginPath()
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

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const background = ctx.createLinearGradient(0, 0, 0, height)
  background.addColorStop(0, '#F7F9FC')
  background.addColorStop(1, '#E9EEF4')
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)

  const tableY = height * 0.82
  const table = ctx.createLinearGradient(0, tableY, 0, height)
  table.addColorStop(0, '#EEF2F7')
  table.addColorStop(1, '#E3E9F0')
  ctx.fillStyle = table
  ctx.fillRect(0, tableY, width, height - tableY)

  ctx.strokeStyle = 'rgba(120, 140, 160, 0.22)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(0, tableY + 0.5)
  ctx.lineTo(width, tableY + 0.5)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(120, 140, 160, 0.06)'
  for (let x = 0; x <= width; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x + 0.5, tableY)
    ctx.lineTo(x + 0.5, height)
    ctx.stroke()
  }
}

function drawShadow(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  ctx.save()
  ctx.fillStyle = 'rgba(16, 24, 40, 0.08)'
  ctx.beginPath()
  ctx.ellipse(view.x + 8, view.tableY + 10, halfBase * 0.96, halfBase * 0.2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = 'rgba(16, 24, 40, 0.06)'
  ctx.beginPath()
  ctx.ellipse(view.x + 4, view.tableY + 4, halfBase * 0.78, halfBase * 0.14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawGlass(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  ctx.save()
  glassPath(ctx, view)
  const glass = ctx.createLinearGradient(view.x - halfBase, 0, view.x + halfBase, 0)
  glass.addColorStop(0, 'rgba(255, 255, 255, 0.55)')
  glass.addColorStop(0.18, 'rgba(207, 230, 242, 0.18)')
  glass.addColorStop(0.5, 'rgba(255, 255, 255, 0.06)')
  glass.addColorStop(0.82, 'rgba(207, 230, 242, 0.16)')
  glass.addColorStop(1, 'rgba(255, 255, 255, 0.45)')
  ctx.fillStyle = glass
  ctx.fill()
  ctx.strokeStyle = 'rgba(38, 66, 86, 0.55)'
  ctx.lineWidth = 1.8
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(view.x, view.tableY, halfBase * 0.9, halfBase * 0.13, 0, 0, Math.PI, false)
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.18)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.restore()
}

function drawLiquid(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const liquidHeight = heightAtVolumeMm(view.table, view.volumeUl)
  if (liquidHeight <= 0.5) return

  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  const topY = view.tableY - liquidHeight * view.scale
  const halfLiquid = (diameterAtHeightMm(view.segments, liquidHeight) / 2) * view.scale

  ctx.save()
  glassPath(ctx, view)
  ctx.clip()
  ctx.translate(view.x, view.tableY)
  ctx.rotate(view.sloshRad)
  ctx.translate(-view.x, -view.tableY)

  const liquid = ctx.createLinearGradient(0, topY, 0, view.tableY)
  liquid.addColorStop(0, view.colorHex)
  liquid.addColorStop(1, shadeHex(view.colorHex, -24))
  ctx.fillStyle = liquid
  ctx.fillRect(view.x - halfBase - 12, topY, halfBase * 2 + 24, view.tableY - topY + 4)

  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfLiquid, halfLiquid * 0.34, 0, 0, Math.PI * 2)
  ctx.fillStyle = shadeHex(view.colorHex, 18)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)'
  ctx.lineWidth = 1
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
      ctx.fillStyle = `rgba(255, 255, 255, ${0.18 + 0.18 * (1 - phase)})`
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawHighlights(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const height = view.outer.heightMm * view.scale
  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  const halfNeck = (view.outer.neckDiameterMm / 2) * view.scale
  const topY = view.tableY - height
  const shoulderY = view.tableY - height * 0.78

  ctx.save()
  glassPath(ctx, view)
  ctx.clip()

  const highlight = ctx.createLinearGradient(
    view.x - halfBase * 0.78,
    0,
    view.x - halfBase * 0.32,
    0,
  )
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0)')
  highlight.addColorStop(0.5, 'rgba(255, 255, 255, 0.42)')
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = highlight
  ctx.fillRect(view.x - halfBase * 0.82, topY, halfBase * 0.55, view.tableY - topY)

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(view.x + halfBase * 0.72, shoulderY)
  ctx.lineTo(view.x + halfBase * 0.8, view.tableY - 10)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(view.x - halfNeck * 0.7, topY + 4)
  ctx.lineTo(view.x - halfNeck * 0.7, shoulderY)
  ctx.stroke()
  ctx.restore()
}

function drawRimAndSeal(ctx: CanvasRenderingContext2D, view: FlaskView) {
  const height = view.outer.heightMm * view.scale
  const halfNeck = (view.outer.neckDiameterMm / 2) * view.scale
  const topY = view.tableY - height

  ctx.save()
  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfNeck, halfNeck * 0.35, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(240, 248, 252, 0.9)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.5)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  ctx.beginPath()
  ctx.ellipse(view.x, topY, halfNeck * 0.78, halfNeck * 0.26, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.28)'
  ctx.lineWidth = 1
  ctx.stroke()

  if (view.sealed) {
    ctx.beginPath()
    ctx.ellipse(view.x, topY - 2, halfNeck * 1.12, halfNeck * 0.42, 0, 0, Math.PI * 2)
    ctx.fillStyle = '#E8F1F7'
    ctx.fill()
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.45)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    for (let index = -1; index <= 1; index += 1) {
      ctx.beginPath()
      ctx.arc(view.x + index * halfNeck * 0.45, topY - 2, 2, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(47, 111, 237, 0.35)'
      ctx.fill()
    }
  }
  ctx.restore()
}

function drawLabel(ctx: CanvasRenderingContext2D, view: FlaskView) {
  if (!view.label) return
  const height = view.outer.heightMm * view.scale
  const halfBase = (view.outer.baseDiameterMm / 2) * view.scale
  const labelWidth = Math.min(halfBase * 1.5, 112)
  const labelHeight = 22
  const centerY = view.tableY - height * 0.5

  ctx.save()
  ctx.translate(view.x, centerY)
  ctx.rotate(-0.025)
  roundedRect(ctx, -labelWidth / 2, -labelHeight / 2, labelWidth, labelHeight, 4)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(205, 213, 223, 0.9)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#1E2632'
  ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(view.label, 0, 0, labelWidth - 8)
  ctx.restore()
}

function drawGraduations(ctx: CanvasRenderingContext2D, view: FlaskView) {
  if (!view.graduationsMl?.length) return
  ctx.save()
  ctx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillStyle = 'rgba(60, 80, 100, 0.55)'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.strokeStyle = 'rgba(60, 80, 100, 0.3)'
  ctx.lineWidth = 1

  for (const graduationMl of view.graduationsMl) {
    const volumeUl = graduationMl * 1000
    if (volumeUl > view.capacityUl) continue
    const heightMm = heightAtVolumeMm(view.table, volumeUl)
    const y = view.tableY - heightMm * view.scale
    const halfInner = (diameterAtHeightMm(view.segments, heightMm) / 2) * view.scale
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
  drawShadow(ctx, view)
  drawGlass(ctx, view)
  drawLiquid(ctx, view)
  drawHighlights(ctx, view)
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
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(205, 213, 223, 0.7)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.save()
    ctx.fillStyle = '#6C7889'
    ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText('对比区 · 同一比例尺 0.75 px/mm · 125 : 5000 = 1 : 3.26', cardX + 14, cardY + 20)
    ctx.restore()

    drawFlask(ctx, options.compare.small)
    drawFlask(ctx, options.compare.large)
    ctx.save()
    ctx.fillStyle = '#6C7889'
    ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('125 mL', options.compare.small.x, options.compare.small.tableY + 30)
    ctx.fillText('5000 mL', options.compare.large.x, options.compare.large.tableY + 30)
    ctx.restore()
  }

  drawFlask(ctx, options.main)

  ctx.save()
  ctx.fillStyle = '#6C7889'
  ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('细节视图 · 250 mL · 2.0 px/mm', options.main.x, options.main.tableY + 36)
  ctx.restore()
}
