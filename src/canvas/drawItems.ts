import type { ItemInstance } from '../types'
import { ITEM_MAP } from '../data/items'
import { drawSelection, fillRatio, glassGradient, liquidColor, liquidGradient, roundedRect, shade } from './palette'

interface DrawArgs {
  ctx: CanvasRenderingContext2D
  instance: ItemInstance
  x: number
  y: number
  selected: boolean
  hovered: boolean
  time: number
  runningDevice: boolean
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, w: number) {
  ctx.save()
  ctx.font = '11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillStyle = 'rgba(214, 232, 245, 0.82)'
  ctx.fillText(text, x + w / 2, y, w)
  ctx.restore()
}

function drawFlask({ ctx, instance, x, y, selected, hovered, time, runningDevice }: DrawArgs) {
  const w = 74; const h = 96
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  const neckW = 22; const neckH = 30
  const bodyH = h - neckH - 8
  const shake = runningDevice ? Math.sin(time / 90) * 5 : 0
  ctx.save()
  ctx.translate(shake, 0)
  ctx.shadowColor = 'rgba(0,0,0,0.45)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 6
  ctx.beginPath()
  ctx.moveTo(x + (w - neckW) / 2, y + 2)
  ctx.lineTo(x + (w + neckW) / 2, y + 2)
  ctx.lineTo(x + (w + neckW) / 2, y + neckH + 2)
  ctx.lineTo(x + w - 4, y + h - 4)
  ctx.quadraticCurveTo(x + w, y + h, x + w - 10, y + h)
  ctx.lineTo(x + 10, y + h)
  ctx.quadraticCurveTo(x, y + h, x + 4, y + h - 4)
  ctx.lineTo(x + (w - neckW) / 2, y + neckH + 2)
  ctx.closePath()
  ctx.fillStyle = 'rgba(168, 202, 224, 0.16)'
  ctx.fill()
  ctx.shadowColor = 'transparent'

  ctx.save()
  ctx.clip()
  if (ratio > 0) {
    const liquidH = bodyH * ratio
    const top = y + h - liquidH
    ctx.fillStyle = liquidGradient(ctx, color, top, y + h)
    ctx.fillRect(x, top, w, liquidH)
    ctx.fillStyle = 'rgba(255,255,255,0.28)'
    ctx.beginPath()
    ctx.ellipse(x + w / 2, top, w * 0.46, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    if (runningDevice) {
      for (let i = 0; i < 7; i += 1) {
        const bx = x + 14 + ((i * 11 + Math.sin(time / 200 + i) * 4 + w) % (w - 28))
        const by = y + h - 8 - ((time / 12 + i * 13) % Math.max(10, liquidH - 6))
        ctx.beginPath()
        ctx.arc(bx, by, 1.6, 0, Math.PI * 2)
        ctx.fillStyle = 'rgba(255,255,255,0.5)'
        ctx.fill()
      }
    }
  }
  ctx.fillStyle = glassGradient(ctx, x, w)
  ctx.fillRect(x, y, w, h)
  ctx.restore()

  ctx.strokeStyle = 'rgba(210, 236, 250, 0.72)'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(x + (w - neckW) / 2, y + 2)
  ctx.lineTo(x + (w - neckW) / 2, y + neckH + 2)
  ctx.lineTo(x + 4, y + h - 4)
  ctx.quadraticCurveTo(x, y + h, x + 10, y + h)
  ctx.lineTo(x + w - 10, y + h)
  ctx.quadraticCurveTo(x + w, y + h, x + w - 4, y + h - 4)
  ctx.lineTo(x + (w + neckW) / 2, y + neckH + 2)
  ctx.lineTo(x + (w + neckW) / 2, y + 2)
  ctx.stroke()
  ctx.fillStyle = 'rgba(225, 245, 255, 0.55)'
  ctx.fillRect(x + (w - neckW) / 2 - 3, y, neckW + 6, 5)
  ctx.fillStyle = 'rgba(220, 240, 250, 0.5)'
  ctx.fillRect(x + 14, y + neckH + 26, 2, 26)
  ctx.fillRect(x + 20, y + neckH + 26, 2, 18)
  if (instance.capped) {
    ctx.fillStyle = '#8fb8cf'
    roundedRect(ctx, x + (w - neckW) / 2 - 3, y - 4, neckW + 6, 8, 3)
    ctx.fill()
  }
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId].shortName, x, y + h + 13, w)
  drawSelection(ctx, x, y - 4, w, h + 8, selected || hovered)
  return { w, h }
}

function drawTube({ ctx, instance, x, y, selected, hovered, time, runningDevice }: DrawArgs) {
  const w = 34; const h = 88
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  const wobble = runningDevice ? Math.sin(time / 70) * 4 : 0
  ctx.save()
  ctx.translate(x + w / 2 + wobble, y)
  ctx.translate(-(x + w / 2), -y)
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4
  ctx.beginPath()
  ctx.moveTo(x + 3, y + 12)
  ctx.lineTo(x + w - 3, y + 12)
  ctx.lineTo(x + w - 8, y + h - 4)
  ctx.quadraticCurveTo(x + w / 2, y + h + 2, x + 8, y + h - 4)
  ctx.closePath()
  ctx.fillStyle = 'rgba(190, 218, 235, 0.18)'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.save()
  ctx.clip()
  if (ratio > 0) {
    const liquidH = (h - 18) * ratio
    const top = y + h - liquidH - 2
    ctx.fillStyle = liquidGradient(ctx, color, top, y + h)
    ctx.fillRect(x, top, w, liquidH + 6)
  }
  ctx.fillStyle = glassGradient(ctx, x, w)
  ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.strokeStyle = 'rgba(215, 238, 250, 0.75)'; ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(x + 3, y + 12); ctx.lineTo(x + 8, y + h - 4)
  ctx.quadraticCurveTo(x + w / 2, y + h + 2, x + w - 8, y + h - 4)
  ctx.lineTo(x + w - 3, y + 12)
  ctx.stroke()
  ctx.fillStyle = instance.capped ? '#78a8c4' : 'rgba(200, 230, 245, 0.6)'
  roundedRect(ctx, x + 1, y + 6, w - 2, 9, 3)
  ctx.fill()
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId].shortName, x, y + h + 12, w)
  drawSelection(ctx, x, y + 4, w, h - 2, selected || hovered)
  return { w, h }
}

function drawDish({ ctx, instance, x, y, selected, hovered }: DrawArgs) {
  const w = 88; const h = 30
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 16, w / 2, 13, 0, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(180, 215, 235, 0.2)'; ctx.fill()
  ctx.shadowColor = 'transparent'
  if (ratio > 0) {
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + 17, w / 2 - 6, 10, 0, 0, Math.PI * 2)
    ctx.fillStyle = liquidGradient(ctx, color, y + 8, y + 26); ctx.fill()
  }
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 10, w / 2, 12, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(220, 242, 252, 0.8)'; ctx.lineWidth = 1.6; ctx.stroke()
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + 16, w / 2, 13, 0, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(200, 230, 245, 0.5)'; ctx.lineWidth = 1.2; ctx.stroke()
  ctx.beginPath(); ctx.ellipse(x + w / 2 + 6, y + 8, 18, 4, -0.2, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill()
  ctx.restore()
  label(ctx, ITEM_MAP[instance.itemId].shortName, x, y + h + 8, w)
  drawSelection(ctx, x, y, w, h, selected || hovered)
  return { w, h }
}

function drawBeaker({ ctx, instance, x, y, selected, hovered }: DrawArgs) {
  const w = 64; const h = 76
  const color = liquidColor(instance)
  const ratio = fillRatio(instance)
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5
  roundedRect(ctx, x + 4, y + 6, w - 8, h - 10, 4)
  ctx.fillStyle = 'rgba(180, 215, 235, 0.16)'; ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.save(); ctx.clip()
  if (ratio > 0) {
    const liquidH = (h - 14) * ratio
    const top = y + h - liquidH - 4
    ctx.fillStyle = liquidGradient(ctx, color, top, y + h)
    ctx.fillRect(x, top, w, liquidH + 8)
  }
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
  label(ctx, ITEM_MAP[instance.itemId].shortName, x, y + h + 12, w)
  drawSelection(ctx, x, y + 4, w, h - 4, selected || hovered)
  return { w, h }
}

function drawBottle({ ctx, instance, x, y, selected, hovered }: DrawArgs) {
  const w = 52; const h = 88
  const def = ITEM_MAP[instance.itemId]
  const color = def.color
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5
  roundedRect(ctx, x + 6, y + 18, w - 12, h - 22, 8)
  ctx.fillStyle = shade(color, -46); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.save(); ctx.clip()
  ctx.fillStyle = liquidGradient(ctx, color, y + 22, y + h)
  ctx.fillRect(x, y + 22, w, h - 24)
  ctx.fillStyle = glassGradient(ctx, x, w); ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.strokeStyle = 'rgba(220,240,250,0.42)'; ctx.lineWidth = 1.2
  roundedRect(ctx, x + 6, y + 18, w - 12, h - 22, 8); ctx.stroke()
  ctx.fillStyle = '#6d8291'
  roundedRect(ctx, x + w / 2 - 9, y + 4, 18, 16, 3); ctx.fill()
  ctx.fillStyle = 'rgba(246, 250, 252, 0.9)'
  roundedRect(ctx, x + 9, y + 42, w - 18, 24, 3); ctx.fill()
  ctx.fillStyle = '#35424d'; ctx.font = '9px system-ui, sans-serif'; ctx.textAlign = 'center'
  ctx.fillText(def.shortName.slice(0, 5), x + w / 2, y + 58)
  ctx.restore()
  label(ctx, def.shortName, x, y + h + 12, w)
  drawSelection(ctx, x, y + 2, w, h, selected || hovered)
  return { w, h }
}

function drawPipette({ ctx, x, y, selected, hovered }: DrawArgs) {
  const w = 26; const h = 108
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4
  ctx.fillStyle = '#5c7f99'; roundedRect(ctx, x + 7, y, 12, 42, 5); ctx.fill()
  ctx.fillStyle = '#8fb2c9'; roundedRect(ctx, x + 6, y + 40, 14, 12, 3); ctx.fill()
  ctx.fillStyle = '#d9e8f0'; ctx.beginPath()
  ctx.moveTo(x + 10, y + 52); ctx.lineTo(x + 16, y + 52); ctx.lineTo(x + 13, y + h); ctx.closePath(); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#2e4252'; ctx.fillRect(x + 9, y + 8, 8, 6)
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 9, y + 16, 2, 22)
  ctx.restore()
  label(ctx, '移液枪', x, y + h + 12, w)
  drawSelection(ctx, x + 4, y, 18, h, selected || hovered)
  return { w, h }
}

function drawTipbox({ ctx, x, y, selected, hovered }: DrawArgs) {
  const w = 68; const h = 44
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4
  ctx.fillStyle = '#5b7589'; roundedRect(ctx, x, y, w, h, 5); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#3f5668'; roundedRect(ctx, x + 4, y + 5, w - 8, h - 10, 3); ctx.fill()
  ctx.fillStyle = '#d6e7f0'
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      ctx.beginPath(); ctx.arc(x + 10 + col * 9, y + 12 + row * 10, 2.6, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.restore()
  label(ctx, '枪头盒', x, y + h + 12, w)
  drawSelection(ctx, x, y, w, h, selected || hovered)
  return { w, h }
}

function drawWellplate({ ctx, x, y, selected, hovered }: DrawArgs) {
  const w = 98; const h = 64
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5
  ctx.fillStyle = 'rgba(205, 226, 240, 0.85)'; roundedRect(ctx, x, y, w, h, 5); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = 'rgba(52, 76, 92, 0.75)'
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 6; col += 1) {
      ctx.beginPath(); ctx.arc(x + 13 + col * 14, y + 12 + row * 13, 4.6, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.restore()
  label(ctx, '96孔板', x, y + h + 12, w)
  drawSelection(ctx, x, y, w, h, selected || hovered)
  return { w, h }
}

function drawShaker({ ctx, x, y, selected, hovered, instance, time, runningDevice }: DrawArgs) {
  const w = 190; const h = 108
  const rpm = instance.params.rpm ?? 180
  const active = runningDevice && rpm > 0
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8
  ctx.fillStyle = '#3d4d5a'; roundedRect(ctx, x, y + 40, w, h - 40, 8); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#28363f'; roundedRect(ctx, x + 12, y + 58, w - 24, h - 66, 4); ctx.fill()
  ctx.fillStyle = '#5b7181'; roundedRect(ctx, x + 18, y + 14, w - 36, 34, 5); ctx.fill()
  ctx.save()
  if (active) ctx.translate(Math.sin(time / (9000 / Math.max(1, rpm))) * 3, 0)
  ctx.fillStyle = '#8fa8b8'; roundedRect(ctx, x + 20, y + 16, w - 40, 30, 4); ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundedRect(ctx, x + 24, y + 18, w - 48, 8, 3); ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#0f2029'; roundedRect(ctx, x + w - 78, y + 62, 62, 26, 4); ctx.fill()
  ctx.fillStyle = '#7fe3c0'; ctx.font = '12px ui-monospace, monospace'; ctx.textAlign = 'left'
  ctx.fillText(`${rpm} rpm`, x + w - 72, y + 79)
  ctx.fillStyle = '#f0b96b'; ctx.font = '10px ui-monospace, monospace'
  ctx.fillText(`${instance.params.temp ?? 37}℃`, x + w - 72, y + 92)
  ctx.fillStyle = '#6bc4a0'; ctx.beginPath(); ctx.arc(x + 14, y + 74, 3, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  label(ctx, '恒温摇床', x, y + h + 14, w)
  drawSelection(ctx, x, y + 10, w, h - 8, selected || hovered)
  return { w, h }
}

function drawCentrifuge({ ctx, x, y, selected, hovered, instance, time, runningDevice }: DrawArgs) {
  const w = 150; const h = 100
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8
  ctx.fillStyle = '#465866'; roundedRect(ctx, x, y + 18, w, h - 18, 10); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#2a3a45'; roundedRect(ctx, x + 10, y + 26, w - 20, h - 38, 6); ctx.fill()
  ctx.save()
  ctx.translate(x + w / 2, y + 50)
  if (runningDevice) ctx.rotate((time / 220) % (Math.PI * 2))
  ctx.fillStyle = '#8ba2b2'
  for (let i = 0; i < 6; i += 1) {
    const angle = (i / 6) * Math.PI * 2
    const rx = Math.cos(angle) * 22; const ry = Math.sin(angle) * 14
    ctx.beginPath(); ctx.ellipse(rx, ry, 9, 6, angle, 0, Math.PI * 2); ctx.fill()
  }
  ctx.fillStyle = '#c2d5e0'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#101f27'; roundedRect(ctx, x + 18, y + 78, w - 36, 14, 3); ctx.fill()
  ctx.fillStyle = '#8bd8ff'; ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'center'
  ctx.fillText(`${instance.params.rcf ?? 3000} ×g   ${instance.params.minutes ?? 5} min`, x + w / 2, y + 89)
  ctx.restore()
  label(ctx, '台式离心机', x, y + h + 12, w)
  drawSelection(ctx, x, y + 16, w, h - 14, selected || hovered)
  return { w, h }
}

function drawIncubator({ ctx, x, y, selected, hovered, instance }: DrawArgs) {
  const w = 146; const h = 148
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8
  ctx.fillStyle = '#526574'; roundedRect(ctx, x, y, w, h, 8); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#7d93a3'; roundedRect(ctx, x + 8, y + 10, w - 16, h - 18, 5); ctx.fill()
  ctx.fillStyle = '#30434f'; roundedRect(ctx, x + 16, y + 22, w - 32, h - 62, 4); ctx.fill()
  ctx.fillStyle = 'rgba(160, 210, 235, 0.12)'; roundedRect(ctx, x + 20, y + 26, w - 40, h - 70, 3); ctx.fill()
  ctx.strokeStyle = 'rgba(220,240,252,0.35)'; ctx.lineWidth = 1
  ctx.strokeRect(x + 20, y + 26, w - 40, h - 70)
  ctx.fillStyle = '#162730'; roundedRect(ctx, x + 18, y + h - 34, w - 36, 26, 3); ctx.fill()
  ctx.fillStyle = '#9fe6c3'; ctx.font = '11px ui-monospace, monospace'; ctx.textAlign = 'left'
  ctx.fillText(`${instance.params.temp ?? 37}℃`, x + 24, y + h - 16)
  ctx.fillStyle = '#8bc7ff'
  ctx.fillText(`CO₂ ${instance.params.co2 ?? 5}%`, x + 72, y + h - 16)
  ctx.restore()
  label(ctx, 'CO₂ 培养箱', x, y + h + 12, w)
  drawSelection(ctx, x, y, w, h, selected || hovered)
  return { w, h }
}

function drawHood({ ctx, x, y, selected, hovered }: DrawArgs) {
  const w = 168; const h = 116
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 8
  ctx.fillStyle = '#485b69'; roundedRect(ctx, x, y + 24, w, h - 24, 6); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.fillStyle = '#8fa6b6'; roundedRect(ctx, x + 6, y, w - 12, 36, 4); ctx.fill()
  ctx.fillStyle = 'rgba(190, 228, 248, 0.28)'; roundedRect(ctx, x + 12, y + 34, w - 24, h - 46, 3); ctx.fill()
  ctx.strokeStyle = 'rgba(225,245,255,0.6)'; ctx.lineWidth = 1.2
  ctx.strokeRect(x + 12, y + 34, w - 24, h - 46)
  ctx.fillStyle = '#c8e6f5'
  for (let i = 0; i < 9; i += 1) {
    ctx.beginPath(); ctx.moveTo(x + 20 + i * 16, y + 8); ctx.lineTo(x + 20 + i * 16, y + 28); ctx.stroke()
  }
  ctx.restore()
  label(ctx, '超净工作台', x, y + h + 12, w)
  drawSelection(ctx, x, y, w, h, selected || hovered)
  return { w, h }
}

function drawMicroscope({ ctx, x, y, selected, hovered }: DrawArgs) {
  const w = 96; const h = 112
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 7
  ctx.fillStyle = '#3f5463'; roundedRect(ctx, x + 18, y + h - 24, w - 36, 20, 5); ctx.fill()
  ctx.fillStyle = '#60798b'; roundedRect(ctx, x + 26, y + 44, w - 52, h - 68, 4); ctx.fill()
  ctx.fillStyle = '#8fa9ba'; roundedRect(ctx, x + 18, y + 28, w - 36, 22, 6); ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = '#b8ceda'; ctx.lineWidth = 9
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 30); ctx.lineTo(x + w - 22, y + 12); ctx.stroke()
  ctx.fillStyle = '#cfe2ec'; roundedRect(ctx, x + 30, y + 52, w - 60, 10, 2); ctx.fill()
  ctx.fillStyle = '#1a2b35'; ctx.beginPath(); ctx.ellipse(x + w / 2, y + 86, 14, 5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
  label(ctx, '倒置显微镜', x, y + h + 12, w)
  drawSelection(ctx, x + 10, y + 8, w - 20, h - 10, selected || hovered)
  return { w, h }
}

const DRAWERS: Record<string, (args: DrawArgs) => { w: number; h: number }> = {
  flask: drawFlask, tube: drawTube, dish: drawDish, beaker: drawBeaker,
  bottle: drawBottle, pipette: drawPipette, tipbox: drawTipbox, wellplate: drawWellplate,
  shaker: drawShaker, centrifuge: drawCentrifuge, incubator: drawIncubator,
  hood: drawHood, microscope: drawMicroscope,
}

export function drawItem(args: DrawArgs): { w: number; h: number } {
  const def = ITEM_MAP[args.instance.itemId]
  const drawer = DRAWERS[def?.visual ?? 'flask'] ?? drawFlask
  return drawer(args)
}

export function itemBounds(instance: ItemInstance): { w: number; h: number } {
  const def = ITEM_MAP[instance.itemId]
  const visual = def?.visual ?? 'flask'
  if (visual === 'flask') return { w: 74, h: 96 }
  if (visual === 'tube') return { w: 34, h: 88 }
  if (visual === 'dish') return { w: 88, h: 30 }
  if (visual === 'beaker') return { w: 64, h: 76 }
  if (visual === 'bottle') return { w: 52, h: 88 }
  if (visual === 'pipette') return { w: 26, h: 108 }
  if (visual === 'tipbox') return { w: 68, h: 44 }
  if (visual === 'wellplate') return { w: 98, h: 64 }
  if (visual === 'shaker') return { w: 190, h: 108 }
  if (visual === 'centrifuge') return { w: 150, h: 100 }
  if (visual === 'incubator') return { w: 146, h: 148 }
  if (visual === 'hood') return { w: 168, h: 116 }
  return { w: 96, h: 112 }
}
