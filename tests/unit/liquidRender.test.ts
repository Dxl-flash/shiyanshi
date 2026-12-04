import { describe, expect, it } from 'vitest'
import type { ItemInstance } from '../../src/types'
import { drawItem } from '../../src/canvas/drawItems'
import { clearEffects, precipitatePhase, startEffect } from '../../src/canvas/effects'

/** TC-RENDER-003：混色/无色渲染 — 记录绘制调用，断言液面高光与边缘描边存在。 */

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

function flask(volumeUl: number, reagentId: string): ItemInstance {
  return {
    uid: 'f1', itemId: 'flask-250', x: 10, y: 10,
    volumeUl, contents: volumeUl > 0 ? [{ reagentId, volumeUl }] : [],
    capped: false, params: {}, hostId: null,
  }
}

function draw(instance: ItemInstance): Call[] {
  const calls: Call[] = []
  drawItem({
    ctx: recordingCtx(calls), instance, x: 10, y: 10,
    selected: false, hovered: false, time: 0, runningDevice: false,
  })
  return calls
}

describe('TC-RENDER-003 液面高光与描边', () => {
  it('有色液体：有液面椭圆与弯月面高光描边', () => {
    const calls = draw(flask(50_000, 'lb-broth'))
    const strokes = calls.filter((c) => c.method === 'stroke').length
    const ellipses = calls.filter((c) => c.method === 'ellipse').length
    // 外壁+内壁描边、弯月面亮线、远侧淡线、边缘描边、瓶底折射 → 至少 5 次 stroke
    expect(strokes).toBeGreaterThanOrEqual(5)
    // 底椭圆、顶椭圆、液面、弯月面等 → 至少 4 次 ellipse
    expect(ellipses).toBeGreaterThanOrEqual(4)
  })

  it('无色液体（水）：同样有液面与描边（浅色台面可辨的前提）', () => {
    const calls = draw(flask(50_000, 'water'))
    expect(calls.filter((c) => c.method === 'ellipse').length).toBeGreaterThanOrEqual(4)
    expect(calls.filter((c) => c.method === 'stroke').length).toBeGreaterThanOrEqual(5)
  })

  it('空瓶：不画液面椭圆', () => {
    const withLiquid = draw(flask(50_000, 'lb-broth'))
    const empty = draw(flask(0, 'lb-broth'))
    // 空瓶少掉液面/弯月面/边缘的多次 ellipse 与 stroke
    expect(empty.filter((c) => c.method === 'ellipse').length)
      .toBeLessThan(withLiquid.filter((c) => c.method === 'ellipse').length)
  })

  it('倒空后不画液体 fillRect（无液体色残留）', () => {
    const empty = draw(flask(0, 'lb-broth'))
    const withLiquid = draw(flask(50_000, 'lb-broth'))
    const countLiquidRects = (calls: Call[]) => calls.filter(
      (c) => c.method === 'fillRect' && (c.args[1] as number) > 10,
    ).length
    expect(countLiquidRects(empty)).toBeLessThan(countLiquidRects(withLiquid))
    expect(countLiquidRects(empty)).toBe(0)
  })

  it('体积越大液面越高（液体 fillRect 的 y 更小）', () => {
    const surfaceTop = (volume: number) => {
      const calls = draw(flask(volume, 'lb-broth'))
      // 液体填充 y > 瓶顶（y=10），玻璃高光 fillRect y=10 被排除
      const liquidRects = calls.filter((c) => c.method === 'fillRect' && (c.args[1] as number) > 10)
      expect(liquidRects.length).toBeGreaterThan(0)
      return Math.min(...liquidRects.map((c) => c.args[1] as number))
    }
    expect(surfaceTop(100_000)).toBeLessThan(surfaceTop(25_000))
  })
})

describe('沉淀效果状态机（S4-04，S4-07 接线）', () => {
  it('未触发返回 null；持续型触发后 0→1 可见', () => {
    clearEffects('u1')
    expect(precipitatePhase('u1', 0)).toBeNull()

    // durationSec=0 → 持续，进度恒为 1（粒子动画在绘制端按时间推进）
    startEffect('u1', { type: 'precipitate' }, 1000)
    expect(precipitatePhase('u1', 1000)).not.toBeNull()
    expect(precipitatePhase('u1', 4000)).not.toBeNull()
    clearEffects('u1')
    expect(precipitatePhase('u1', 4001)).toBeNull()
  })

  it('有时长的沉淀过期后回到原状', () => {
    clearEffects('u2')
    startEffect('u2', { type: 'precipitate', durationSec: 2 }, 0)
    expect(precipitatePhase('u2', 1000)).not.toBeNull()
    expect(precipitatePhase('u2', 2500)).toBeNull()
  })

  it('互不影响', () => {
    clearEffects('a'); clearEffects('b')
    startEffect('a', { type: 'precipitate' }, 0)
    expect(precipitatePhase('b', 1000)).toBeNull()
    expect(precipitatePhase('a', 1000)).not.toBeNull()
    clearEffects('a')
  })
})
