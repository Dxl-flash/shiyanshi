import type { ItemInstance } from '../types'
import { ITEM_MAP } from '../data/items'
import { currentIndex } from '../data/currentIndex'
import { resolveLegacyItemId } from '../domain/contentPack'
import { mixHexColors } from '../domain/color'
import { applyShadow, clearShadow, fillRatio, glassGradient, liquidColor, liquidGradient, roundedRect, shade, type DrawLayer } from './palette'
import { flaskDims, innerDiameterMm, itemSizePx, liquidHeightPx, SCALE, SHAKER_SCALE } from './geometry'
import {
  BUBBLE_COUNT,
  PRECIPITATE_AMOUNT,
  TURBIDITY_ALPHA,
  bubbleState,
  colorChangeState,
  mistState,
  precipitateAmount,
  precipitateColor,
  precipitatePhase,
  temperatureState,
  textState,
  turbidityState,
} from './effects'

interface DrawArgs {
  ctx: CanvasRenderingContext2D
  instance: ItemInstance
  x: number
  y: number
  selected: boolean
  hovered: boolean
  time: number
  runningDevice: boolean
  /** 拖动中：抬起 4 px、阴影加深（visual-style §2） */
  lift?: boolean
  /** 层序回调（TC-RENDER-001） */
  onLayer?: (layer: DrawLayer) => void
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number) {
  ctx.save()
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#4A5563'
  ctx.fillText(text, x + w / 2, y, w)
  ctx.restore()
}

/**
 * 晃动相位（visual-style §6）：绕底部中心 ±2.6°、560 ms 交替（周期 1120 ms）；
 * 停止后 2 s 内阻尼到 0。纯视图状态，不进存档。
 */
const sloshLastRun = new Map<string, number>()

function sloshAngle(uid: string, time: number, running: boolean): number {
  if (running) sloshLastRun.set(uid, time)
  let amplitude = 0
  if (running) {
    amplitude = 1
  } else {
    const last = sloshLastRun.get(uid)
    if (last === undefined) return 0
    const elapsed = time - last
    if (elapsed >= 2000) {
      sloshLastRun.delete(uid)
      return 0
    }
    amplitude = 1 - elapsed / 2000
  }
  const deg = Math.sin((time / 1120) * Math.PI * 2) * 2.6 * amplitude
  return (deg * Math.PI) / 180
}

/**
 * 三角摇瓶（S4-03）：按 equipment-dimensions 真实尺寸绘制，2.5D 斜俯视。
 * - 外形：底椭圆（高宽比 0.16 投影）+ 斜肩 + 颈 + 顶面椭圆（高宽比 0.6，visual-style §2）。
 * - 液面：体积→高度走 domain 分段几何查表（下粗上细，非线性），不是比例线性。
 * - 包围盒 = 真实外高 × 外底径 × SCALE，保证 125:5000 高度比 1:2.23（TC-VIS-004）。
 */
function drawFlask({ ctx, instance, x, y, time, runningDevice, lift = false, onLayer }: DrawArgs) {
  const def = ITEM_MAP[instance.itemId]
  const capacityUl = def?.capacityUl ?? 250_000
  const dims = flaskDims(capacityUl)
  const w = dims.baseMm * SCALE
  const h = dims.heightMm * SCALE
  const cx = x + w / 2
  const halfBase = w / 2
  const halfNeck = (dims.neckMm * SCALE) / 2
  const wallPx = dims.wallMm * SCALE
  const halfShoulder = ((dims.shoulderInnerMm + 2 * dims.wallMm) / 2) * SCALE
  const baseRy = halfBase * 0.16
  const topRy = halfNeck * 0.6
  const rimY = y + topRy
  const baseY = y + h - baseRy
  // 内腔竖向比例：绘制内高 / 真实内高（顶底椭圆吃掉一部分高度，液体与此一致）
  const innerBaseY = baseY - wallPx
  const innerRimY = rimY + wallPx
  const mmToPx = (innerBaseY - innerRimY) / dims.innerHeightMm
  const shoulderY = innerBaseY - dims.shoulderHeightMm * mmToPx
  const innerHalfBase = (dims.baseInnerMm / 2) * SCALE
  const innerHalfNeck = (dims.neckInnerMm / 2) * SCALE
  const innerHalfShoulder = (dims.shoulderInnerMm / 2) * SCALE
  const innerTopRy = innerHalfNeck * 0.6
  const innerBaseRy = innerHalfBase * 0.16
  const baseColor = liquidColor(instance)
  // 表现：变色渐变（S4-07）——按进度从原色混向目标色
  const colorChange = colorChangeState(instance.uid, time)
  const color = colorChange
    ? mixHexColors([
      { color: baseColor, weight: 1 - colorChange.progress },
      { color: colorChange.color, weight: colorChange.progress },
    ])
    : baseColor
  const tilt = sloshAngle(instance.uid, time, runningDevice)

  const outerPath = () => {
    ctx.beginPath()
    ctx.moveTo(cx - halfBase, baseY)
    ctx.quadraticCurveTo(
      cx - halfBase * 0.86, shoulderY + (baseY - shoulderY) * 0.28,
      cx - halfShoulder, shoulderY,
    )
    ctx.lineTo(cx - halfNeck, rimY)
    ctx.ellipse(cx, rimY, halfNeck, topRy, 0, Math.PI, Math.PI * 2)
    ctx.lineTo(cx + halfShoulder, shoulderY)
    ctx.quadraticCurveTo(
      cx + halfBase * 0.86, shoulderY + (baseY - shoulderY) * 0.28,
      cx + halfBase, baseY,
    )
    ctx.ellipse(cx, baseY, halfBase, baseRy, 0, 0, Math.PI)
    ctx.closePath()
  }
  const innerPath = () => {
    ctx.beginPath()
    ctx.moveTo(cx - innerHalfBase, innerBaseY)
    ctx.quadraticCurveTo(
      cx - innerHalfBase * 0.88, shoulderY + (innerBaseY - shoulderY) * 0.26,
      cx - innerHalfShoulder, shoulderY,
    )
    ctx.lineTo(cx - innerHalfNeck, innerRimY)
    ctx.ellipse(cx, innerRimY, innerHalfNeck, innerTopRy, 0, Math.PI, Math.PI * 2)
    ctx.lineTo(cx + innerHalfShoulder, shoulderY)
    ctx.quadraticCurveTo(
      cx + innerHalfBase * 0.88, shoulderY + (innerBaseY - shoulderY) * 0.26,
      cx + innerHalfBase, innerBaseY,
    )
    ctx.ellipse(cx, innerBaseY, innerHalfBase, innerBaseRy, 0, 0, Math.PI)
    ctx.closePath()
  }

  ctx.save()
  // 晃动：绕底部中心旋转（visual-style §6）
  ctx.translate(cx, baseY)
  ctx.rotate(tilt)
  ctx.translate(-cx, -baseY)
  applyShadow(ctx, lift ? 1 : 0)
  outerPath()
  ctx.fillStyle = 'rgba(168, 202, 224, 0.14)'
  ctx.fill()
  clearShadow(ctx)

  // 液体（内腔裁剪）→ 玻璃高光
  ctx.save()
  outerPath()
  ctx.clip()
  const liquidPx = liquidHeightPx(capacityUl, instance.volumeUl)
  if (liquidPx > 0) {
    const liquidMm = liquidPx / SCALE
    const liquidH = liquidMm * mmToPx
    const surfaceY = innerBaseY - liquidH
    const surfaceRx = (innerDiameterMm(capacityUl, liquidMm) / 2) * SCALE
    onLayer?.('liquid')
    ctx.save()
    innerPath()
    ctx.clip()
    ctx.fillStyle = liquidGradient(ctx, color, surfaceY, innerBaseY)
    ctx.fillRect(x, surfaceY, w, liquidH + baseRy)
    // 液面椭圆（高宽比 0.6）
    ctx.fillStyle = shade(color, 14)
    ctx.beginPath()
    ctx.ellipse(cx, surfaceY, surfaceRx, surfaceRx * 0.6, 0, 0, Math.PI * 2)
    ctx.fill()
    // 弯月面亮线：近侧边缘一圈高光（visual-style §5）
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.ellipse(cx, surfaceY, surfaceRx, surfaceRx * 0.6, 0, 0.15, Math.PI - 0.15)
    ctx.stroke()
    // 液面远侧淡线
    ctx.strokeStyle = 'rgba(45,70,90,0.18)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(cx, surfaceY, surfaceRx, surfaceRx * 0.6, 0, Math.PI + 0.15, Math.PI * 2 - 0.15)
    ctx.stroke()
    // 无色液体辨识（TC-VIS-008）：液体边缘 1 px 淡描边 + 瓶底折射亮线
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.22)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(cx - surfaceRx, surfaceY)
    ctx.lineTo(cx - (innerHalfBase * 0.92), innerBaseY - 2)
    ctx.moveTo(cx + surfaceRx, surfaceY)
    ctx.lineTo(cx + (innerHalfBase * 0.92), innerBaseY - 2)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(cx, innerBaseY - 1, innerHalfBase * 0.7, innerBaseRy * 0.7, 0, Math.PI + 0.5, Math.PI * 2 - 0.5)
    ctx.stroke()
    // 浑浊/澄清（S4-07）：白色叠加，级别越高越不透明
    const turbidity = turbidityState(instance.uid, time)
    if (turbidity) {
      const alpha = TURBIDITY_ALPHA[turbidity.level]
      if (alpha > 0) {
        ctx.fillStyle = `rgba(235, 240, 244, ${alpha})`
        ctx.fillRect(x, surfaceY, w, liquidH + baseRy)
      }
    }
    // 气泡：直径 2–6 px、2–4 s 上浮（visual-style §6）；设备运行恒定 8 个，
    // 规则表现按强度 3/8/16 个（S4-07）
    const effectBubbles = bubbleState(instance.uid, time)
    const bubbleCount = effectBubbles
      ? BUBBLE_COUNT[effectBubbles.intensity]
      : runningDevice ? 8 : 0
    if (bubbleCount > 0) {
      const span = Math.max(12, w - 28)
      for (let i = 0; i < bubbleCount; i += 1) {
        const dur = 2000 + (i % 3) * 1000
        const phase = ((time + i * 613) % dur) / dur
        const bx = x + 14 + ((i * 13 + Math.sin(time / 300 + i * 1.7) * 5 + span) % span)
        const by = innerBaseY - 4 - phase * Math.max(8, liquidH - 8)
        const r = 1 + ((i * 7) % 3) // 1–3 px 半径 = 直径 2–6 px
        ctx.beginPath()
        ctx.arc(bx, by, r, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255,255,255,${0.55 - phase * 0.3})`
        ctx.fill()
      }
    }
    // 沉淀（S4-07）：粒子从液面落到瓶底；颜色/量可调（data-formats §3.4）
    const sediment = precipitatePhase(instance.uid, time)
    if (sediment !== null) {
      const sedimentColor = precipitateColor(instance.uid, time)
      const particleCount = Math.round(10 * PRECIPITATE_AMOUNT[precipitateAmount(instance.uid, time)])
      const fall = Math.min(1, sediment * 1.3)
      for (let i = 0; i < particleCount; i += 1) {
        const delay = (i % 5) * 0.12
        const p = Math.max(0, Math.min(1, (fall - delay) / (1 - delay)))
        if (p <= 0) continue
        const bx = cx + (((i * 37) % 100) / 100 - 0.5) * surfaceRx * 1.6
        const by = surfaceY + 3 + p * (innerBaseY - surfaceY - 6)
        ctx.beginPath()
        ctx.arc(bx, by, 1.4, 0, Math.PI * 2)
        ctx.fillStyle = sedimentColor
        ctx.globalAlpha = 0.35 + p * 0.3
        ctx.fill()
        ctx.globalAlpha = 1
      }
      // 落底后在瓶底积一层
      if (sediment >= 1) {
        ctx.beginPath()
        ctx.ellipse(cx, innerBaseY - 2, innerHalfBase * 0.75, innerBaseRy * 0.75, 0, 0, Math.PI * 2)
        ctx.fillStyle = sedimentColor
        ctx.globalAlpha = 0.45
        ctx.fill()
        ctx.globalAlpha = 1
      }
    }
    ctx.restore()
  }
  onLayer?.('highlight')
  ctx.fillStyle = glassGradient(ctx, x, w)
  ctx.fillRect(x, y, w, h)
  ctx.restore()

  // 玻璃外壁与内壁双线（壁厚，spike 已确认方向）
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.45)'
  ctx.lineWidth = 1.5
  outerPath()
  ctx.stroke()
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.22)'
  ctx.lineWidth = 1
  innerPath()
  ctx.stroke()
  // 瓶口：开盖时画深色敞口，盖盖时由盖子遮住（US-63）
  if (!instance.capped) {
    ctx.fillStyle = 'rgba(30, 45, 58, 0.55)'
    ctx.beginPath()
    ctx.ellipse(cx, rimY, halfNeck * 0.92, topRy * 0.92, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(20, 30, 40, 0.45)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.2)'
    ctx.beginPath()
    ctx.ellipse(cx, rimY - 1, halfNeck * 0.7, topRy * 0.55, 0, Math.PI, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'
    ctx.beginPath()
    ctx.ellipse(cx, rimY, halfNeck, topRy, 0, Math.PI, Math.PI * 2)
    ctx.fill()
  }
  // 刻度
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.35)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (const t of [0.35, 0.55]) {
    const ty = baseY - (baseY - shoulderY) * t
    const tx = cx - halfBase * 0.5
    ctx.moveTo(tx, ty)
    ctx.lineTo(tx + 7, ty)
  }
  ctx.stroke()
  if (instance.capped) drawVentCap(ctx, cx, rimY, halfNeck, dims.neckMm)
  ctx.restore()

  // —— 视线之外的表现（S4-07）：雾气、温度提示、文字 ——
  // 雾气：瓶口上升的彩色雾（1.5 s 淡出循环，visual-style §6）
  const mist = mistState(instance.uid, time)
  if (mist) {
    const count = mist.intensity === 'high' ? 9 : mist.intensity === 'medium' ? 6 : 3
    ctx.save()
    for (let i = 0; i < count; i += 1) {
      const cycle = ((time + i * 431) % 1500) / 1500
      const alpha = (1 - cycle) * 0.55 * (1 - mist.progress * 0.3)
      if (alpha <= 0) continue
      const mx = cx + (((i * 53) % 100) / 100 - 0.5) * halfNeck * 2.4
      const my = rimY - 4 - cycle * 26
      ctx.beginPath()
      ctx.arc(mx, my, 3 + cycle * 5, 0, Math.PI * 2)
      ctx.fillStyle = mist.color
      ctx.globalAlpha = Math.max(0, alpha)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    ctx.restore()
  }
  // 温度提示：hot → 暖光上升线条；cold → 瓶身结霜点
  const temperature = temperatureState(instance.uid, time)
  if (temperature) {
    ctx.save()
    if (temperature.mode === 'hot') {
      ctx.strokeStyle = 'rgba(214, 69, 69, 0.55)'
      ctx.lineWidth = 1.5
      for (let i = 0; i < 3; i += 1) {
        const sway = Math.sin(time / 400 + i * 2) * 3
        const sx = cx + (i - 1) * halfBase * 0.5 + sway
        ctx.beginPath()
        ctx.moveTo(sx, y + h * 0.35)
        ctx.quadraticCurveTo(sx + 4, y + h * 0.25, sx - 2, y + h * 0.15)
        ctx.stroke()
      }
    } else {
      ctx.fillStyle = 'rgba(140, 190, 235, 0.5)'
      for (let i = 0; i < 8; i += 1) {
        const fx = x + 6 + ((i * 29) % Math.max(10, w - 12))
        const fy = y + 8 + ((i * 47) % Math.max(10, h - 20))
        ctx.beginPath()
        ctx.arc(fx, fy, 1.6, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  }
  // 文字提示：容器上方一句说明（持续秒数内可见，淡入淡出）
  const textEffect = textState(instance.uid, time)
  if (textEffect) {
    ctx.save()
    const fade = textEffect.progress < 0.1
      ? textEffect.progress / 0.1
      : textEffect.progress > 0.85
        ? (1 - textEffect.progress) / 0.15
        : 1
    ctx.globalAlpha = Math.max(0, Math.min(1, fade))
    ctx.font = '11px system-ui, sans-serif'
    ctx.textAlign = 'center'
    const tw = ctx.measureText(textEffect.text).width + 14
    const tx = cx - tw / 2
    const ty = y - 44
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
    roundedRect(ctx, tx, ty, tw, 20, 10)
    ctx.fill()
    ctx.strokeStyle = 'rgba(47, 111, 237, 0.5)'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.fillStyle = '#1E2632'
    ctx.fillText(textEffect.text, cx, ty + 14)
    ctx.restore()
  }

  label(ctx, def.shortName, x, y + h + 13, w)
  return { w, h }
}

/**
 * 立体透气盖（S4-06，US-35）：圆柱盖体 + 侧壁竖纹 + 顶部内凹滤膜盘 + 中心透气孔。
 * 结构沿用第 1 步 spike（已获用户确认）；椭圆比例随 visual-style §2 用 0.6。
 * 盖高按颈径取 12–32 mm，盖径约为颈径 1.12 倍（visual-style §5）。
 */
function drawVentCap(ctx: CanvasRenderingContext2D, cx: number, mouthY: number, halfNeck: number, neckMm: number) {
  const capHalf = halfNeck * 1.12
  const capH = Math.max(12, Math.min(32, neckMm * 0.45)) * SCALE
  const topY = mouthY - capH
  const ratio = 0.6
  const capRy = capHalf * ratio

  const bodyPath = () => {
    ctx.beginPath()
    ctx.moveTo(cx - capHalf, mouthY)
    ctx.lineTo(cx - capHalf, topY)
    ctx.ellipse(cx, topY, capHalf, capRy, 0, Math.PI, Math.PI * 2)
    ctx.lineTo(cx + capHalf, mouthY)
    ctx.ellipse(cx, mouthY, capHalf, capRy, 0, 0, Math.PI)
    ctx.closePath()
  }

  // 盖底在瓶口的投影
  ctx.beginPath()
  ctx.ellipse(cx, mouthY + 2, capHalf * 1.04, capHalf * ratio * 0.3, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(16, 24, 40, 0.14)'
  ctx.fill()

  // 盖体：左浅右深的柱面渐变
  bodyPath()
  const body = ctx.createLinearGradient(cx - capHalf, 0, cx + capHalf, 0)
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

  // 侧壁竖纹 + 底部螺纹带
  ctx.save()
  bodyPath()
  ctx.clip()
  ctx.strokeStyle = 'rgba(70, 95, 120, 0.18)'
  ctx.lineWidth = 1
  for (let i = 0; i < 12; i += 1) {
    const ribX = -capHalf + (capHalf * 2 * (i + 0.5)) / 12
    ctx.beginPath()
    ctx.moveTo(cx + ribX, mouthY - 2)
    ctx.lineTo(cx + ribX, topY + 3)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(70, 95, 120, 0.25)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.ellipse(cx, mouthY - 1, capHalf * 0.98, capRy * 0.98, 0, 0.1, Math.PI - 0.1)
  ctx.stroke()
  ctx.restore()

  // 顶面
  ctx.beginPath()
  ctx.ellipse(cx, topY, capHalf, capRy, 0, 0, Math.PI * 2)
  const topFill = ctx.createLinearGradient(0, topY - capRy, 0, topY + capRy)
  topFill.addColorStop(0, '#F6FAFD')
  topFill.addColorStop(1, '#DCE7F2')
  ctx.fillStyle = topFill
  ctx.fill()
  ctx.strokeStyle = 'rgba(30, 55, 75, 0.55)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // 内凹滤膜盘
  const filterHalf = capHalf * 0.62
  ctx.beginPath()
  ctx.ellipse(cx, topY, filterHalf, filterHalf * ratio, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#F1F6FB'
  ctx.fill()
  ctx.strokeStyle = 'rgba(70, 100, 125, 0.28)'
  ctx.lineWidth = 1
  ctx.stroke()

  // 滤膜微孔 3×3
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(cx, topY, filterHalf * 0.92, filterHalf * ratio * 0.92, 0, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = 'rgba(70, 100, 125, 0.2)'
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      const dx = (col - 1) * filterHalf * 0.45
      const dy = (row - 1) * filterHalf * ratio * 0.45
      ctx.beginPath()
      ctx.arc(cx + dx, topY + dy, Math.max(0.8, filterHalf * 0.05), 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()

  // 中心透气孔
  ctx.beginPath()
  ctx.ellipse(cx, topY, filterHalf * 0.16, filterHalf * ratio * 0.16, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(45, 70, 90, 0.55)'
  ctx.fill()
}

/** 15 mL 锥形离心管（17×120 mm 真实比例）。 */
function drawTube({ ctx, instance, x, y, time, runningDevice, lift = false, onLayer }: DrawArgs) {
  const { w, h } = itemSizePx(instance.itemId)
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  const wobble = runningDevice ? Math.sin(time / 70) * 4 : 0
  const capH = Math.max(8, h * 0.1)
  const bodyTop = capH + 2
  const coneH = h * 0.2
  ctx.save()
  ctx.translate(x + w / 2 + wobble, y)
  ctx.translate(-(x + w / 2), -y)
  applyShadow(ctx, lift ? 1 : 0)
  // 筒身 + 锥形底
  ctx.beginPath()
  ctx.moveTo(x + 1, y + bodyTop)
  ctx.lineTo(x + w - 1, y + bodyTop)
  ctx.lineTo(x + w - 1, y + h - coneH)
  ctx.lineTo(x + w / 2, y + h)
  ctx.lineTo(x + 1, y + h - coneH)
  ctx.closePath()
  ctx.fillStyle = 'rgba(190, 218, 235, 0.18)'
  ctx.fill()
  clearShadow(ctx)
  ctx.save()
  ctx.clip()
  if (ratio > 0) {
    const liquidH = (h - bodyTop) * ratio
    const top = y + h - liquidH
    onLayer?.('liquid')
    ctx.fillStyle = liquidGradient(ctx, color, top, y + h)
    ctx.fillRect(x, top, w, liquidH + 4)
  }
  onLayer?.('highlight')
  ctx.fillStyle = glassGradient(ctx, x, w)
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.4)'; ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + 1, y + bodyTop); ctx.lineTo(x + 1, y + h - coneH)
  ctx.lineTo(x + w / 2, y + h)
  ctx.lineTo(x + w - 1, y + h - coneH); ctx.lineTo(x + w - 1, y + bodyTop)
  ctx.stroke()
  // 封口：盖盖=实心螺旋盖；开盖=敞口深色（US-63）
  if (instance.capped) {
    ctx.fillStyle = '#78a8c4'
    roundedRect(ctx, x, y + 2, w, capH, 2.5)
    ctx.fill()
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.35)'; ctx.lineWidth = 1
    roundedRect(ctx, x, y + 2, w, capH, 2.5); ctx.stroke()
  } else {
    ctx.fillStyle = 'rgba(30, 45, 58, 0.5)'
    roundedRect(ctx, x + w * 0.18, y + 3, w * 0.64, capH * 0.55, 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.4)'; ctx.lineWidth = 1
    roundedRect(ctx, x + w * 0.18, y + 3, w * 0.64, capH * 0.55, 2); ctx.stroke()
  }
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId]?.shortName ?? '未知', x, y + h + 12, w)
  return { w, h }
}

/** 90 mm 培养皿：顶面椭圆（高宽比 0.6）+ 盘壁。 */
function drawDish({ ctx, instance, x, y, lift = false, onLayer }: DrawArgs) {
  const { w, h } = itemSizePx(instance.itemId)
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  const rx = w / 2
  const ry = rx * 0.6
  const cx = x + rx
  const topCy = y + ry
  const botCy = y + h - ry
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  // 侧壁
  ctx.fillStyle = 'rgba(180, 215, 235, 0.35)'
  ctx.fillRect(x, topCy, w, botCy - topCy)
  clearShadow(ctx)
  // 底盘
  ctx.beginPath(); ctx.ellipse(cx, botCy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(180, 215, 235, 0.25)'; ctx.fill()
  if (ratio > 0) {
    ctx.beginPath(); ctx.ellipse(cx, botCy, rx - 4, (rx - 4) * 0.6, 0, 0, Math.PI * 2)
    onLayer?.('liquid')
    ctx.fillStyle = liquidGradient(ctx, color, botCy - 6, botCy + 6); ctx.fill()
  }
  // 顶盖
  ctx.beginPath(); ctx.ellipse(cx, topCy, rx, ry, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(210, 232, 246, 0.55)'; ctx.fill()
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.4)'; ctx.lineWidth = 1.4; ctx.stroke()
  ctx.beginPath(); ctx.ellipse(cx, botCy, rx, ry, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.28)'; ctx.lineWidth = 1.1; ctx.stroke()
  // 顶盖高光
  ctx.beginPath(); ctx.ellipse(cx + rx * 0.25, topCy - ry * 0.3, rx * 0.4, ry * 0.3, -0.2, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fill()
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId]?.shortName ?? '未知', x, y + h + 8, w)
  return { w, h }
}

function drawBeaker({ ctx, instance, x, y, lift = false, onLayer }: DrawArgs) {
  const w = 64; const h = 76
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  roundedRect(ctx, x + 4, y + 6, w - 8, h - 10, 4)
  ctx.fillStyle = 'rgba(180, 215, 235, 0.16)'; ctx.fill()
  clearShadow(ctx)
  ctx.save(); ctx.clip()
  if (ratio > 0) {
    const liquidH = (h - 14) * ratio
    const top = y + h - liquidH - 4
    onLayer?.('liquid');
    ctx.fillStyle = liquidGradient(ctx, color, top, y + h)
    ctx.fillRect(x, top, w, liquidH + 8)
  }
  onLayer?.('highlight');
    ctx.fillStyle = glassGradient(ctx, x, w); ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.strokeStyle = 'rgba(215, 238, 250, 0.75)'; ctx.lineWidth = 1.4
  roundedRect(ctx, x + 4, y + 6, w - 8, h - 10, 4); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x + 4, y + 6); ctx.lineTo(x - 2, y + 6)
  ctx.moveTo(x + w - 4, y + 6); ctx.lineTo(x + w + 2, y + 6)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(225,245,255,0.45)'; ctx.lineWidth = 1
  for (let i = 1; i <= 3; i += 1) {
    const ly = y + h - 8 - i * 16
    ctx.beginPath(); ctx.moveTo(x + 8, ly); ctx.lineTo(x + 18 + i * 2, ly); ctx.stroke()
  }
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId]?.shortName ?? '未知', x, y + h + 12, w)
  return { w, h }
}

/** 瓶颈宽（px）：优先读内容包 outer.neckDiameterMm；缺失/0 时按 0.32×base 推算。 */
function bottleNeckPx(itemId: string, w: number): number {
  const index = currentIndex()
  const outer = index.containers.get(resolveLegacyItemId(index, itemId))?.geometry.outer
  const neckMm = outer?.neckDiameterMm ?? 0
  if (neckMm > 0) return neckMm * SCALE
  const baseMm = outer?.baseDiameterMm ?? 0
  if (baseMm > 0) return baseMm * 0.32 * SCALE
  return w * 0.32
}

/** DURAN GL45 库存瓶：按瓶装量取真实尺寸（100/250/500/1000 mL）。 */
function drawBottle(args: DrawArgs) {
  const { ctx, instance, x, y, lift = false, onLayer } = args
  const { w, h } = itemSizePx(instance.itemId)
  const def = ITEM_MAP[instance.itemId]
  if (!def) return drawUnknown(args)
  // 试剂库存瓶（category=reagent）：无限源恒满，用试剂色；其它瓶按 volumeUl/fillRatio，空瓶只画玻璃。
  const isReagent = def.category === 'reagent'
  const ratio = isReagent
    ? 1
    : (def.capacityUl ? Math.max(0, Math.min(1, instance.volumeUl / def.capacityUl)) : 0)
  const color = isReagent
    ? def.color
    : instance.volumeUl > 0
      ? liquidColor(instance)
      : null
  const cx = x + w / 2
  const capW = Math.min(28, w * 0.42)
  const capH = Math.max(10, h * 0.11)
  const inset = Math.max(4, w * 0.1)
  const bodyW = w - inset * 2
  // 口沿固定在盖底：两态瓶形一致，盖盖时盖坐在颈上而非悬空（US-63）
  const rimY = y + 2 + capH
  const neckH = Math.max(8, h * 0.09)
  const shoulderY = rimY + neckH
  const bodyH = y + h - 3 - shoulderY
  const bodyR = Math.max(1, Math.min(w * 0.16, bodyW / 2, bodyH / 2))
  // 颈宽受瓶肩平顶段约束，保证颈与瓶身轮廓连续（不越过圆角）
  const halfNeck = Math.max(3, Math.min(bottleNeckPx(instance.itemId, w), bodyW - bodyR * 2)) / 2
  const topRy = halfNeck * 0.6
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  // 瓶身底色：有液用深试剂色，空瓶用淡玻璃色（不残留液体色）
  roundedRect(ctx, x + inset, shoulderY, bodyW, bodyH, bodyR)
  ctx.fillStyle = color ? shade(color, -46) : 'rgba(168, 202, 224, 0.14)'
  ctx.fill()
  clearShadow(ctx)
  ctx.save()
  ctx.clip()
  if (color && ratio > 0) {
    const bodyBottom = y + h - 3
    const liquidH = (bodyBottom - shoulderY) * ratio
    const liquidY = bodyBottom - liquidH
    onLayer?.('liquid')
    ctx.fillStyle = liquidGradient(ctx, color, liquidY, bodyBottom)
    ctx.fillRect(x, liquidY, w, liquidH + 3)
  }
  onLayer?.('highlight')
  ctx.fillStyle = glassGradient(ctx, x, w); ctx.fillRect(x, y, w, h)
  ctx.restore()
  // 瓶颈：玻璃填充连接瓶口与瓶身（底边压入瓶身 1px 消缝）
  const neckBottom = shoulderY + 1
  ctx.fillStyle = 'rgba(180, 215, 235, 0.16)'
  ctx.fillRect(cx - halfNeck, rimY, halfNeck * 2, neckBottom - rimY)
  ctx.save()
  ctx.beginPath(); ctx.rect(cx - halfNeck, rimY, halfNeck * 2, neckBottom - rimY); ctx.clip()
  ctx.fillStyle = glassGradient(ctx, cx - halfNeck, halfNeck * 2)
  ctx.fillRect(cx - halfNeck, rimY, halfNeck * 2, neckBottom - rimY)
  ctx.restore()
  // 颈 + 瓶身整体轮廓（visual-style 玻璃基准：0.45 / 1.5px）
  ctx.strokeStyle = 'rgba(45, 70, 90, 0.45)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - halfNeck, rimY)
  ctx.lineTo(cx - halfNeck, shoulderY)
  ctx.lineTo(x + inset + bodyR, shoulderY)
  ctx.quadraticCurveTo(x + inset, shoulderY, x + inset, shoulderY + bodyR)
  ctx.lineTo(x + inset, y + h - 3 - bodyR)
  ctx.quadraticCurveTo(x + inset, y + h - 3, x + inset + bodyR, y + h - 3)
  ctx.lineTo(x + w - inset - bodyR, y + h - 3)
  ctx.quadraticCurveTo(x + w - inset, y + h - 3, x + w - inset, y + h - 3 - bodyR)
  ctx.lineTo(x + w - inset, shoulderY + bodyR)
  ctx.quadraticCurveTo(x + w - inset, shoulderY, x + w - inset - bodyR, shoulderY)
  ctx.lineTo(cx + halfNeck, shoulderY)
  ctx.lineTo(cx + halfNeck, rimY)
  if (instance.capped) ctx.lineTo(cx - halfNeck, rimY) // 盖盖：颈口闭合
  ctx.stroke()
  // GL45 螺旋盖 / 敞口（US-63）
  if (instance.capped) {
    ctx.fillStyle = '#6d8291'
    roundedRect(ctx, cx - capW / 2, y + 2, capW, capH, 3); ctx.fill()
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.45)'; ctx.lineWidth = 1
    roundedRect(ctx, cx - capW / 2, y + 2, capW, capH, 3); ctx.stroke()
  } else {
    // 瓶口双线：内壁 + 外沿，内腔深色（visual-style 玻璃材质）
    const wall = Math.max(1.5, halfNeck * 0.18)
    const innerRx = Math.max(1, halfNeck - wall)
    const innerRy = Math.max(0.8, topRy - wall * 0.6)
    ctx.fillStyle = 'rgba(30, 45, 58, 0.55)'
    ctx.beginPath()
    ctx.ellipse(cx, rimY, innerRx, innerRy, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = 'rgba(45, 70, 90, 0.45)'; ctx.lineWidth = 1
    ctx.beginPath()
    ctx.ellipse(cx, rimY, innerRx, innerRy, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(cx, rimY, halfNeck, topRy, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.2)'
    ctx.beginPath()
    ctx.ellipse(cx, rimY - 1, halfNeck * 0.7, topRy * 0.55, 0, Math.PI, Math.PI * 2)
    ctx.fill()
  }
  // 标签
  const labelH = Math.max(18, h * 0.2)
  const labelY = shoulderY + (y + h - shoulderY - labelH) * 0.4
  ctx.fillStyle = 'rgba(246, 250, 252, 0.92)'
  roundedRect(ctx, x + inset + 2, labelY, w - (inset + 2) * 2, labelH, 3); ctx.fill()
  ctx.fillStyle = '#35424d'; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(def.shortName.slice(0, 5), x + w / 2, labelY + labelH / 2 + 3, w - inset * 2)
  ctx.restore()
  label(ctx, def.shortName, x, y + h + 12, w)
  return { w, h }
}

function drawPipette({ ctx, x, y, lift = false }: DrawArgs) {
  const w = 26; const h = 108
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#5c7f99'; roundedRect(ctx, x + 7, y, 12, 42, 5); ctx.fill()
  ctx.fillStyle = '#8fb2c9'; roundedRect(ctx, x + 6, y + 40, 14, 12, 3); ctx.fill()
  ctx.fillStyle = '#d9e8f0'; ctx.beginPath()
  ctx.moveTo(x + 10, y + 52); ctx.lineTo(x + 16, y + 52); ctx.lineTo(x + 13, y + h); ctx.closePath(); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = '#2e4252'; ctx.fillRect(x + 9, y + 8, 8, 6)
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 9, y + 16, 2, 22)
  // 量程标签（V-10：量程标签可读）
  ctx.fillStyle = '#EAF1FE'
  roundedRect(ctx, x + 4, y + 56, w - 8, 13, 2)
  ctx.fill()
  ctx.fillStyle = '#1E2632'
  ctx.font = '7px ui-monospace, monospace'
  ctx.textAlign = 'center'
  ctx.fillText('1000μL', x + w / 2, y + 65)
  ctx.restore()
  label(ctx, '移液枪', x, y + h + 12, w)
  return { w, h }
}

function drawTipbox({ ctx, x, y, lift = false }: DrawArgs) {
  const w = 68; const h = 44
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#5b7589'; roundedRect(ctx, x, y, w, h, 5); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = '#3f5668'; roundedRect(ctx, x + 4, y + 5, w - 8, h - 10, 3); ctx.fill()
  ctx.fillStyle = '#d6e7f0'
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      ctx.beginPath(); ctx.arc(x + 10 + col * 9, y + 12 + row * 10, 2.6, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.restore()
  label(ctx, '枪头盒', x, y + h + 12, w)
  return { w, h }
}

function drawWellplate({ ctx, x, y, instance, lift = false }: DrawArgs) {
  const { w, h } = itemSizePx(instance.itemId)
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = 'rgba(205, 226, 240, 0.85)'; roundedRect(ctx, x, y, w, h, 5); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = 'rgba(52, 76, 92, 0.75)'
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      ctx.beginPath(); ctx.arc(x + 13 + col * 14, y + 12 + row * 13, 4.6, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.restore()
  label(ctx, '96孔板', x, y + h + 12, w)
  return { w, h }
}

/** 恒温摇床（S4-05）：浅色外壳 + 深色面板 + 状态灯呼吸 + 平台往复（visual-style §5/§6）。 */
/**
 * 恒温摇床（S4-08 二次修订，第 6 步显示缩小）：
 * - 台面是**一整块**（单一颜色嵌在外壳里），不再分「顶板/前脸」两段拼接；
 * - 显示比例 SHAKER_SCALE=0.55：摇板区 330 px + 主机条 66 px（真实毫米数据不变）；
 * - 平台往复 = 台面整块左右滑动（露出的窄边是外壳色，不露背景）。
 */
function drawShaker({ ctx, x, y, instance, time, runningDevice, lift = false }: DrawArgs) {
  const { w, h } = itemSizePx(instance.itemId)
  const slotAreaH = 600 * SHAKER_SCALE // 与 layout.ts SLOT_AREA.shaker 一致（摇板区 600 mm）
  const hostH = h - slotAreaH // 主机条 66 px 高
  const hostY = y + slotAreaH // 主机条上沿
  const rpm = instance.params.rpm ?? 180
  const temp = instance.params.temp ?? 37
  const active = runningDevice && rpm > 0
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  // 整机外壳（静止）：一整块浅灰，台面与主机条都嵌在其中
  ctx.fillStyle = '#DDE4EB'
  roundedRect(ctx, x, y, w, h, 8)
  ctx.fill()
  clearShadow(ctx)

  // 台面：一整块（槽位区），随平台往复整体滑动
  ctx.save()
  if (active) {
    // 往复：基准 420 ms 周期、幅度 ±5 px，随转速档位加快（visual-style §6）
    const period = 420 * (180 / Math.max(30, rpm))
    ctx.translate(Math.sin((time / period) * Math.PI * 2) * 5, 0)
  }
  ctx.fillStyle = '#C9D2DC'
  roundedRect(ctx, x + 4, y + 4, w - 8, slotAreaH - 8, 6)
  ctx.fill()
  // 台面上一条极淡高光（只加质感，不形成分层）
  ctx.fillStyle = 'rgba(255,255,255,0.3)'
  roundedRect(ctx, x + 16, y + 10, w - 32, 7, 3)
  ctx.fill()
  ctx.restore()

  // —— 底部主机条（66 px 高，内容垂直居中）：状态灯 + 面板读数并排 ——
  const hostCenter = hostY + hostH / 2
  // 状态灯（左）：运行中呼吸 1.2 s（visual-style §6）；状态不只靠颜色，配文字
  const breathe = active ? 0.55 + 0.45 * Math.sin((time / 1200) * Math.PI * 2) : 0.35
  ctx.fillStyle = active ? `rgba(30, 156, 107, ${breathe})` : 'rgba(108, 120, 137, 0.4)'
  ctx.beginPath(); ctx.arc(x + 16, hostCenter - 14, 4, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = active ? '#0F7A4F' : '#556273'
  ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'left'
  ctx.fillText(active ? '运行中' : '待机', x + 27, hostCenter - 10)
  ctx.fillStyle = '#556273'
  ctx.font = '9px system-ui, sans-serif'
  ctx.fillText(`已设 ${rpm} rpm`, x + 12, hostCenter + 14)
  // 面板读数（右）：深色底（visual-style §5）
  ctx.fillStyle = '#1E2632'; roundedRect(ctx, x + w - 96, hostCenter - 22, 80, 44, 4); ctx.fill()
  ctx.fillStyle = '#8AE6BC'; ctx.font = '13px ui-monospace, monospace'; ctx.textAlign = 'left'
  ctx.fillText(`${rpm} rpm`, x + w - 88, hostCenter - 3)
  ctx.fillStyle = '#F5C77E'; ctx.font = '11px ui-monospace, monospace'
  ctx.fillText(`${temp}℃`, x + w - 88, hostCenter + 14)
  ctx.restore()
  label(ctx, '恒温摇床', x, y + h + 14, w)
  return { w, h }
}

/** 台式离心机（S4-05）：浅色外壳 + 深色面板 + 转子旋转。 */
function drawCentrifuge({ ctx, x, y, instance, time, runningDevice, lift = false }: DrawArgs) {
  const w = 150; const h = 100
  const active = runningDevice
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, x, y + 18, w, h - 18, 10); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = '#D5DCE4'; roundedRect(ctx, x + 10, y + 26, w - 20, h - 38, 6); ctx.fill()
  ctx.save()
  ctx.translate(x + w / 2, y + 50)
  if (active) ctx.rotate((time / 220) % (Math.PI * 2))
  ctx.fillStyle = '#9AAAB8'
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2
    const rx = Math.cos(angle) * 22; const ry = Math.sin(angle) * 14
    ctx.beginPath(); ctx.ellipse(rx, ry, 9, 6, angle, 0, Math.PI * 2); ctx.fill()
  }
  ctx.fillStyle = '#C9D2DC'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  // 面板读数 + 状态灯
  ctx.fillStyle = '#1E2632'; roundedRect(ctx, x + 14, y + 74, w - 28, 18, 3); ctx.fill()
  ctx.fillStyle = '#8AC8F0'; ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'center'
  ctx.fillText(`${instance.params.rcf ?? 3000} ×g   ${instance.params.minutes ?? 5} min`, x + w / 2, y + 86)
  const breathe = active ? 0.55 + 0.45 * Math.sin((time / 1200) * Math.PI * 2) : 0.35
  ctx.fillStyle = active ? `rgba(30, 156, 107, ${breathe})` : 'rgba(108, 120, 137, 0.4)'
  ctx.beginPath(); ctx.arc(x + 12, y + 32, 3.5, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  label(ctx, '台式离心机', x, y + h + 12, w)
  return { w, h }
}

function drawIncubator({ ctx, x, y, instance, lift = false }: DrawArgs) {
  const w = 146; const h = 148
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, x, y, w, h, 8); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = '#D5DCE4'; roundedRect(ctx, x + 8, y + 10, w - 16, h - 18, 5); ctx.fill()
  ctx.fillStyle = '#1E2632'; roundedRect(ctx, x + 16, y + 22, w - 32, h - 62, 4); ctx.fill()
  ctx.fillStyle = 'rgba(160, 210, 235, 0.18)'; roundedRect(ctx, x + 20, y + 26, w - 40, h - 70, 3); ctx.fill()
  ctx.strokeStyle = 'rgba(45,70,90,0.35)'; ctx.lineWidth = 1
  ctx.strokeRect(x + 20, y + 26, w - 40, h - 70)
  ctx.fillStyle = '#1E2632'; roundedRect(ctx, x + 18, y + h - 34, w - 36, 26, 3); ctx.fill()
  ctx.fillStyle = '#9fe6c3'; ctx.font = '11px ui-monospace, monospace'; ctx.textAlign = 'left'
  ctx.fillText(`${instance.params.temp ?? 37}℃`, x + 24, y + h - 16)
  ctx.fillStyle = '#8bc7ff'
  ctx.fillText(`CO₂ ${instance.params.co2 ?? 5}%`, x + 72, y + h - 16)
  ctx.restore()
  label(ctx, 'CO₂ 培养箱', x, y + h + 12, w)
  return { w, h }
}

function drawHood({ ctx, x, y, lift = false }: DrawArgs) {
  const w = 168; const h = 116
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, x, y + 24, w, h - 24, 6); ctx.fill()
  clearShadow(ctx)
  ctx.fillStyle = '#D5DCE4'; roundedRect(ctx, x + 6, y, w - 12, 36, 4); ctx.fill()
  ctx.fillStyle = 'rgba(190, 228, 248, 0.35)'; roundedRect(ctx, x + 12, y + 34, w - 24, h - 46, 3); ctx.fill()
  ctx.strokeStyle = 'rgba(45,70,90,0.4)'; ctx.lineWidth = 1.2
  ctx.strokeRect(x + 12, y + 34, w - 24, h - 46)
  ctx.fillStyle = '#c8e6f5'
  for (let i = 0; i < 9; i += 1) {
    ctx.beginPath(); ctx.moveTo(x + 20 + i * 16, y + 8); ctx.lineTo(x + 20 + i * 16, y + 28); ctx.stroke()
  }
  ctx.restore()
  label(ctx, '超净工作台', x, y + h + 12, w)
  return { w, h }
}

function drawMicroscope({ ctx, x, y, lift = false }: DrawArgs) {
  const w = 96; const h = 112
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = '#E8EDF2'; roundedRect(ctx, x + 18, y + h - 24, w - 36, 20, 5); ctx.fill()
  ctx.fillStyle = '#D5DCE4'; roundedRect(ctx, x + 26, y + 44, w - 52, h - 68, 4); ctx.fill()
  ctx.fillStyle = '#C9D2DC'; roundedRect(ctx, x + 18, y + 28, w - 36, 22, 6); ctx.fill()
  clearShadow(ctx)
  ctx.strokeStyle = '#9AAAB8'; ctx.lineWidth = 9
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 30); ctx.lineTo(x + w - 22, y + 12); ctx.stroke()
  ctx.fillStyle = '#cfe2ec'; roundedRect(ctx, x + 30, y + 52, w - 60, 10, 2); ctx.fill()
  ctx.fillStyle = '#1a2b35'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 86, 14, 5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  label(ctx, '倒置显微镜', x, y + h + 12, w)
  return { w, h }
}

const DRAWERS: Record<string, (args: DrawArgs) => { w: number; h: number }> = {
  flask: drawFlask, tube: drawTube, dish: drawDish, beaker: drawBeaker,
  bottle: drawBottle, pipette: drawPipette, tipbox: drawTipbox, wellplate: drawWellplate,
  shaker: drawShaker, centrifuge: drawCentrifuge, incubator: drawIncubator,
  hood: drawHood, microscope: drawMicroscope,
}

function drawUnknown({ ctx, instance, x, y, lift = false }: DrawArgs) {
  const w = 56
  const h = 64
  ctx.save()
  applyShadow(ctx, lift ? 1 : 0)
  ctx.fillStyle = 'rgba(180, 188, 198, 0.55)'
  roundedRect(ctx, x, y, w, h, 6)
  ctx.fill()
  clearShadow(ctx)
  ctx.strokeStyle = 'rgba(90, 100, 115, 0.7)'
  ctx.lineWidth = 1.4
  ctx.setLineDash([5, 4])
  roundedRect(ctx, x, y, w, h, 6)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = '#5A6473'
  ctx.font = 'bold 16px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('?', x + w / 2, y + h / 2 + 6)
  ctx.font = '10px system-ui, sans-serif'
  ctx.fillText('未知', x + w / 2, y + h + 12)
  ctx.restore()
  void instance
  return { w, h }
}

export function drawItem(args: DrawArgs): { w: number; h: number } {
  const def = ITEM_MAP[args.instance.itemId]
  // US-57：定义被删后的未知实例
  if (!def) return drawUnknown(args)
  const drawer = DRAWERS[def.visual] ?? drawFlask
  return drawer(args)
}

export function itemBounds(instance: ItemInstance): { w: number; h: number } {
  const base = itemSizePx(instance.itemId)
  const scale = instance.displayScale ?? 1
  return { w: base.w * scale, h: base.h * scale }
}
