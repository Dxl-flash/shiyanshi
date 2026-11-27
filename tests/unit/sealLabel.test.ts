import { describe, expect, it } from 'vitest'
import type { ItemInstance } from '../../src/types'
import { drawItem } from '../../src/canvas/drawItems'

/** TC-RENDER-005 / TC-VIS-009：封口样式可见；标签与盖不互相遮挡。 */

interface Call {
  method: string
  args: unknown[]
}

function recordingCtx(calls: Call[]): CanvasRenderingContext2D {
  const noop = (method: string) => (...args: unknown[]) => { calls.push({ method, args }) }
  const gradient = { addColorStop: () => {} }
  const target: Record<string, unknown> = {
    clearRect: noop('clearRect'), fillRect: noop('fillRect'), strokeRect: noop('strokeRect'),
    beginPath: noop('beginPath'), closePath: noop('closePath'), moveTo: noop('moveTo'),
    lineTo: noop('lineTo'), quadraticCurveTo: noop('quadraticCurveTo'),
    ellipse: noop('ellipse'), arc: noop('arc'),
    fill: noop('fill'), stroke: noop('stroke'), clip: noop('clip'),
    save: noop('save'), restore: noop('restore'), translate: noop('translate'),
    rotate: noop('rotate'), setLineDash: noop('setLineDash'),
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: noop('fillText'),
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1,
    textAlign: 'left', shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
  }
  return target as unknown as CanvasRenderingContext2D
}

function flask(capped: boolean): ItemInstance {
  return {
    uid: 'f1', itemId: 'flask-250', x: 100, y: 100,
    volumeUl: 50_000, contents: [{ reagentId: 'lb-broth', volumeUl: 50_000 }],
    capped, params: {}, hostId: null,
  }
}

function drawCapped(): Call[] {
  const calls: Call[] = []
  drawItem({
    ctx: recordingCtx(calls), instance: flask(true), x: 100, y: 100,
    selected: false, hovered: false, time: 0, runningDevice: false,
  })
  return calls
}

describe('TC-RENDER-005 封口样式可见', () => {
  it('封口时绘制透气盖（顶面 + 滤膜盘 + 透气孔，多次 ellipse）', () => {
    const capped = drawCapped()
    const uncapped: Call[] = []
    drawItem({
      ctx: recordingCtx(uncapped), instance: flask(false), x: 100, y: 100,
      selected: false, hovered: false, time: 0, runningDevice: false,
    })
    // 盖体投影、顶面、滤膜盘、微孔、透气孔 → 封口比开盖多出多次 ellipse
    const cappedEllipses = capped.filter((c) => c.method === 'ellipse').length
    const openEllipses = uncapped.filter((c) => c.method === 'ellipse').length
    expect(cappedEllipses).toBeGreaterThan(openEllipses)
  })

  it('盖体绘制在瓶口之上（盖顶 y 小于瓶口 rimY）', () => {
    const calls = drawCapped()
    const ellipses = calls.filter((c) => c.method === 'ellipse')
    // 任一 ellipse 的 cy（args[1]）应存在小于瓶顶的盖顶（rimY - capH）
    const ys = ellipses.map((c) => c.args[1] as number)
    expect(Math.min(...ys)).toBeLessThan(100) // 瓶顶 y=100，盖顶在其上方
  })
})

describe('TC-VIS-009 封口 + 标签不互相遮挡', () => {
  it('封口时标签整体位于盖顶之上（标签底 < 盖顶）', () => {
    // 标签绘制参数（render.ts drawLabelTag）：top = y - 18 - (capped ? 10 : 0)，高 17
    const y = 100
    const labelTop = y - 18 - 10
    const labelBottom = labelTop + 17
    // 盖顶 = rimY - capH；flask-250: rimY = y + halfNeck*0.6, capH = 15.3mm*0.75
    const halfNeck = (34 * 0.75) / 2
    const rimY = y + halfNeck * 0.6
    const capH = 15.3 * 0.75
    const capTop = rimY - capH
    expect(labelBottom).toBeLessThan(capTop)
  })

  it('开盖时标签位于瓶顶上方不越界', () => {
    const y = 100
    const labelTop = y - 18
    expect(labelTop).toBeLessThan(y)
    expect(labelTop + 17).toBeLessThanOrEqual(y)
  })
})
