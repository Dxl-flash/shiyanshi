import { describe, expect, it } from 'vitest'
import type { ItemInstance } from '../../src/types'
import { drawItem } from '../../src/canvas/drawItems'
import { itemSizePx } from '../../src/canvas/geometry'

/** 试剂瓶轮廓（fix-bottle-line）：瓶颈连接瓶口与瓶身、盖不悬空、口部双线、描边 0.45/1.5。 */

interface Call {
  method: string
  args: unknown[]
}

/** 记录绘制调用与样式赋值的假 canvas。 */
function recordingCtx(calls: Call[]): CanvasRenderingContext2D {
  const noop = (method: string) => (...args: unknown[]) => { calls.push({ method, args }) }
  const gradient = { addColorStop: () => {} }
  const target: Record<string, unknown> = {
    clearRect: noop('clearRect'), fillRect: noop('fillRect'), strokeRect: noop('strokeRect'),
    beginPath: noop('beginPath'), closePath: noop('closePath'), moveTo: noop('moveTo'),
    lineTo: noop('lineTo'), quadraticCurveTo: noop('quadraticCurveTo'),
    ellipse: noop('ellipse'), arc: noop('arc'), rect: noop('rect'),
    fill: noop('fill'), stroke: noop('stroke'), clip: noop('clip'),
    save: noop('save'), restore: noop('restore'), translate: noop('translate'),
    rotate: noop('rotate'), setLineDash: noop('setLineDash'),
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    fillText: noop('fillText'),
    font: '', textAlign: 'left', globalAlpha: 1,
    shadowColor: '', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
  }
  let fillStyle = ''
  let strokeStyle = ''
  let lineWidth = 1
  Object.defineProperty(target, 'fillStyle', {
    get: () => fillStyle,
    set: (v: string) => { fillStyle = v; calls.push({ method: 'set fillStyle', args: [v] }) },
  })
  Object.defineProperty(target, 'strokeStyle', {
    get: () => strokeStyle,
    set: (v: string) => { strokeStyle = v; calls.push({ method: 'set strokeStyle', args: [v] }) },
  })
  Object.defineProperty(target, 'lineWidth', {
    get: () => lineWidth,
    set: (v: number) => { lineWidth = v; calls.push({ method: 'set lineWidth', args: [v] }) },
  })
  return target as unknown as CanvasRenderingContext2D
}

function bottle(capped: boolean): ItemInstance {
  return {
    uid: 'b1', itemId: 'lb-broth', x: 100, y: 100,
    volumeUl: 250_000, contents: [{ reagentId: 'lb-broth', volumeUl: 250_000 }],
    capped, params: {}, hostId: null,
  }
}

function draw(capped: boolean): Call[] {
  const calls: Call[] = []
  drawItem({
    ctx: recordingCtx(calls), instance: bottle(capped), x: 100, y: 100,
    selected: false, hovered: false, time: 0, runningDevice: false,
  })
  return calls
}

/** 按调用顺序跟踪路径，收集竖直线段（同 x、y 不同）——瓶颈左右侧壁。 */
function verticalSegments(calls: Call[]): Array<{ x: number; y1: number; y2: number }> {
  const out: Array<{ x: number; y1: number; y2: number }> = []
  let cur: [number, number] | null = null
  for (const c of calls) {
    if (c.method === 'moveTo' || c.method === 'lineTo') {
      const p = c.args as [number, number]
      if (cur && cur[0] === p[0] && cur[1] !== p[1]) {
        out.push({ x: p[0], y1: Math.min(cur[1], p[1]), y2: Math.max(cur[1], p[1]) })
      }
      cur = p
    }
  }
  return out
}

describe('试剂瓶瓶颈与描边（fix-bottle-line）', () => {
  it('开盖/盖盖都有瓶颈侧壁：竖线连接口沿与瓶肩', () => {
    const { w, h } = itemSizePx('lb-broth')
    const capH = Math.max(10, h * 0.11)
    const rimY = 100 + 2 + capH
    const neckH = Math.max(8, h * 0.09)
    const shoulderY = rimY + neckH
    for (const capped of [true, false]) {
      const necks = verticalSegments(draw(capped)).filter(
        (s) => Math.abs(s.y1 - rimY) < 0.01 && Math.abs(s.y2 - shoulderY) < 0.01,
      )
      // 左右侧壁各一条
      expect(necks.length, `capped=${capped}`).toBe(2)
      // 关于瓶中心对称
      const cx = 100 + w / 2
      expect(necks[0].x + necks[1].x).toBeCloseTo(cx * 2, 5)
    }
  })

  it('开盖：瓶口双线（内外椭圆）+ 深色内腔；盖盖：无口部椭圆', () => {
    const open = draw(false)
    const rimEllipses = open.filter((c) => c.method === 'ellipse' && c.args[1] === 100 + 2 + Math.max(10, itemSizePx('lb-broth').h * 0.11))
    // 内壁 + 外沿 + 口沿高光
    expect(rimEllipses.length).toBeGreaterThanOrEqual(2)
    expect(open.some((c) => c.method === 'set fillStyle' && c.args[0] === 'rgba(30, 45, 58, 0.55)')).toBe(true)

    const capped = draw(true)
    const capH = Math.max(10, itemSizePx('lb-broth').h * 0.11)
    expect(capped.some((c) => c.method === 'ellipse' && c.args[1] === 100 + 2 + capH)).toBe(false)
    // 盖体存在（#6d8291）
    expect(capped.some((c) => c.method === 'set fillStyle' && c.args[0] === '#6d8291')).toBe(true)
  })

  it('盖盖：盖底沿 = 口沿（盖坐在颈上，不悬空）', () => {
    const { h } = itemSizePx('lb-broth')
    const capH = Math.max(10, h * 0.11)
    const rimY = 100 + 2 + capH
    const capped = draw(true)
    // 盖 roundedRect 底边：quadraticCurveTo 到 (x, y+h) 形式——用 moveTo 顶边与 lineTo 底边验证
    const bottomEdges = capped.filter((c) => c.method === 'lineTo' && (c.args as number[])[1] === rimY)
    // 颈口闭合线（水平，y=rimY）存在
    expect(bottomEdges.length).toBeGreaterThanOrEqual(2)
  })

  it('描边达 visual-style 玻璃基准：rgba(45,70,90,0.45) + 1.5px', () => {
    for (const capped of [true, false]) {
      const calls = draw(capped)
      expect(calls.some((c) => c.method === 'set strokeStyle' && c.args[0] === 'rgba(45, 70, 90, 0.45)'), `capped=${capped}`).toBe(true)
      expect(calls.some((c) => c.method === 'set lineWidth' && c.args[0] === 1.5), `capped=${capped}`).toBe(true)
      // 旧弱描边不应再出现
      expect(calls.some((c) => c.method === 'set lineWidth' && c.args[0] === 1.3)).toBe(false)
    }
  })
})
