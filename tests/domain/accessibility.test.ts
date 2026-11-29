import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** TC-ACC-001：浅色界面正文对比度 ≥4.5:1（styles.css 关键色对）。 */

function luminance(hex: string): number {
  const c = hex.replace('#', '')
  const r = parseInt(c.slice(0, 2), 16) / 255
  const g = parseInt(c.slice(2, 4), 16) / 255
  const b = parseInt(c.slice(4, 6), 16) / 255
  const f = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}

function contrast(a: string, b: string): number {
  const l1 = luminance(a)
  const l2 = luminance(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function cssVar(css: string, name: string): string {
  const match = css.match(new RegExp(`${name}:\\s*(#[0-9A-Fa-f]{6})`))
  if (!match) throw new Error(`styles.css 缺少变量 ${name}`)
  return match[1]
}

describe('可访问性对比度（TC-ACC-001）', () => {
  const css = readFileSync(join(__dirname, '../../src/styles.css'), 'utf8')
  const text = cssVar(css, '--text')
  const muted = cssVar(css, '--muted')
  const panel = cssVar(css, '--panel')
  const bg = cssVar(css, '--bg')
  const accent = cssVar(css, '--accent')
  const amber = cssVar(css, '--amber')
  const amberSoft = cssVar(css, '--amber-soft')
  const run = cssVar(css, '--run')
  const runSoft = cssVar(css, '--run-soft')
  const danger = cssVar(css, '--danger')

  it('正文/次要文字在白底与页面底上 ≥4.5:1', () => {
    expect(contrast(text, panel)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(muted, panel)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(muted, bg)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(danger, panel)).toBeGreaterThanOrEqual(4.5)
  })

  it('强调色按钮文字 ≥4.5:1', () => {
    expect(contrast('#FFFFFF', accent)).toBeGreaterThanOrEqual(4.5)
  })

  it('状态文字在各自软底上 ≥4.5:1', () => {
    expect(contrast(amber, amberSoft)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(run, runSoft)).toBeGreaterThanOrEqual(4.5)
  })
})
