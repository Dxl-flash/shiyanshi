import { mkdirSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

/**
 * 视觉基线截图 V-01～V-10（visual-style §8，S4-08）。
 * 视口 1600×900、deviceScaleFactor=1、Chromium（比对规则见 visual-style §8）。
 * 静态场景确定性绘制；V-06 为运行中动画，截取的是其中一帧（供人工评审）。
 *
 * 注意：window.__labTest 上的方法不能跨 evaluate 序列化返回，
 * 每次调用都在页面上下文内执行（同 step3-flow 的做法）。
 */

const outputDir = 'docs/design/baselines'
mkdirSync(outputDir, { recursive: true })

async function ready(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))
}

/** 在页面内调用 __labTest 方法并返回结果（函数不跨边界序列化）。 */
async function callLab<T>(page: Page, method: string, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ([name, rest]) => {
      const api = (window as unknown as { __labTest: Record<string, (...a: unknown[]) => unknown> }).__labTest
      return api[name as string](...(rest as unknown[])) as T
    },
    [method, args] as const,
  )
}

async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${outputDir}/v1-${name}-1600x900.png` })
}

test('V-01 空 250 mL 摇瓶', async ({ page }) => {
  await ready(page)
  await callLab(page, 'place', 'flask-250', 450, 260)
  await shot(page, 'v01-empty-250')
})

test('V-02 250 mL 摇瓶装 62.5 mL（25% 上限）浅黄液体', async ({ page }) => {
  await ready(page)
  const uid = await callLab<string>(page, 'place', 'flask-250', 450, 260)
  // v1.16（D-85）：摇瓶硬装液上限 = 容量 × 25%，250 mL 瓶最多 62.5 mL。
  await callLab(page, 'addLiquid', uid, 'lb-broth', 62.5)
  await shot(page, 'v02-half-250')
})

test('V-03 黄色 + 蓝色 1:1 混合', async ({ page }) => {
  await ready(page)
  const uid = await callLab<string>(page, 'place', 'flask-250', 450, 260)
  await callLab(page, 'addLiquid', uid, 'lb-broth', 31.25) // 淡黄
  await callLab(page, 'addLiquid', uid, 'pbs', 31.25) // 淡蓝 → OKLab 混合偏绿（合计 25% 上限）
  await shot(page, 'v03-mix-green')
})

test('V-04 250 mL 摇瓶盖透气膜', async ({ page }) => {
  await ready(page)
  const uid = await callLab<string>(page, 'place', 'flask-250', 450, 260)
  await callLab(page, 'addLiquid', uid, 'lb-broth', 62.5)
  await callLab(page, 'toggleSeal', uid, 'vent-membrane')
  await shot(page, 'v04-vent-cap')
})

test('V-05 贴标签「实验组 1」', async ({ page }) => {
  await ready(page)
  const uid = await callLab<string>(page, 'place', 'flask-250', 450, 260)
  await callLab(page, 'addLiquid', uid, 'lb-broth', 62.5)
  await callLab(page, 'label', uid, '实验组 1')
  await shot(page, 'v05-label')
})

test('V-06 摇床运行，放 3 个 125 mL 瓶', async ({ page }) => {
  await ready(page)
  const shakerUid = await callLab<string>(page, 'place', 'shaker', 450, 100)
  const flaskUids: string[] = []
  for (const x of [560, 660, 760]) {
    flaskUids.push(await callLab<string>(page, 'place', 'flask-125', x, 200))
  }
  for (const uid of flaskUids) {
    await callLab(page, 'addLiquid', uid, 'lb-broth', 25)
  }
  await callLab(page, 'loadDevice', shakerUid, flaskUids[0], '1')
  await callLab(page, 'loadDevice', shakerUid, flaskUids[1], '2')
  await callLab(page, 'loadDevice', shakerUid, flaskUids[2], '3')
  await callLab(page, 'startDevice', shakerUid)
  // 让平台往复与呼吸灯进入稳定动画段
  await page.waitForTimeout(600)
  await shot(page, 'v06-shaking-3x125')
})

test('V-07 用过的枪头（排空后：无液体色 + 使用中标记）', async ({ page }) => {
  await ready(page)
  await callLab(page, 'place', 'flask-250', 150, 200)
  await callLab(page, 'place', 'lb-broth', 330, 200)
  // 库存瓶默认已盖（D-49），吸液前开盖（US-10）
  await callLab(page, 'toggleSeal', await callLab<string>(page, 'find', 'lb-broth'))
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  const dock = await callLab<{ key: string; x: number; y: number; w: number; h: number }[]>(page, 'dock')
  const tip = dock.find((entry) => entry.key === 'tip')!
  const box = await page.locator('canvas').boundingBox()
  await page.mouse.click(box!.x + tip.x + tip.w / 2, box!.y + tip.y + tip.h / 2)
  // 吸液 → 排空 → 枪头「使用中」且无液体色（D-75）
  await page.mouse.click(box!.x + 330 + 26, box!.y + 200 + 44) // lb-broth（放在 330,200）
  await page.mouse.click(box!.x + 150 + 37, box!.y + 200 + 48) // flask-250（放在 150,200）
  await page.mouse.move(box!.x + 420, box!.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('使用中')
  await shot(page, 'v07-used-tip')
})

test('V-08 无色液体在浅色台面', async ({ page }) => {
  await ready(page)
  const uid = await callLab<string>(page, 'place', 'flask-250', 450, 260)
  await callLab(page, 'addLiquid', uid, 'water', 62.5)
  await shot(page, 'v08-colorless')
})

test('V-09 125 mL 与 5000 mL 并排（高度比 1:2.23）', async ({ page }) => {
  await ready(page)
  await callLab(page, 'place', 'flask-125', 400, 320)
  await callLab(page, 'place', 'flask-5000', 560, 240)
  await shot(page, 'v09-proportion')
})

test('V-10 3 支移液枪 + 1 个枪头盒', async ({ page }) => {
  await ready(page)
  await callLab(page, 'place', 'pipette-1000', 380, 240)
  await callLab(page, 'place', 'pipette-1000', 480, 240)
  await callLab(page, 'place', 'pipette-1000', 580, 240)
  await callLab(page, 'place', 'tipbox', 680, 300)
  await shot(page, 'v10-tools')
})

// —— v1.1 包 D 基线（US-60～63）——

test('V-04b 开盖 vs 已盖并排（US-63）', async ({ page }) => {
  await ready(page)
  const openUid = await callLab<string>(page, 'place', 'flask-250', 380, 260)
  const closedUid = await callLab<string>(page, 'place', 'flask-250', 560, 260)
  // 左瓶：加液后开盖（初始开口）；右瓶：盖盖
  await callLab(page, 'addLiquid', openUid, 'lb-broth', 80)
  await callLab(page, 'toggleSeal', closedUid)
  await callLab(page, 'addLiquid', closedUid, 'lb-broth', 80)
  await shot(page, 'v04b-open-vs-closed')
})

test('V-11 移液管造型 + 底部移液管盒（US-60）', async ({ page }) => {
  await ready(page)
  await page.locator('.toolrail-list').getByRole('button', { name: '移液管' }).click()
  const dock = await callLab<{ key: string; x: number; y: number; w: number; h: number }[]>(page, 'dock')
  const box = await page.locator('canvas').boundingBox()
  const pipetteBox = dock.find((entry) => entry.key === 'serological')!
  await page.mouse.click(box!.x + pipetteBox.x + pipetteBox.w / 2, box!.y + pipetteBox.y + pipetteBox.h / 2)
  await page.mouse.move(box!.x + 420, box!.y + 420)
  await expect(page.locator('.sero-plug')).toBeVisible()
  await expect(page.locator('.sero-tube')).toBeVisible()
  await shot(page, 'v11-serological')
})

test('V-12 试剂瓶三档瓶身（US-61）', async ({ page }) => {
  await ready(page)
  // small=ampicillin、medium=pbs、large=lb-broth
  await callLab(page, 'place', 'ampicillin', 340, 280)
  await callLab(page, 'place', 'pbs', 480, 260)
  await callLab(page, 'place', 'lb-broth', 640, 220)
  await shot(page, 'v12-bottle-sizes')
})

test('V-13 实例显示缩放 0.6/1.0/1.6（US-61、D-84）', async ({ page }) => {
  await ready(page)
  const a = await callLab<string>(page, 'place', 'flask-250', 320, 300)
  const b = await callLab<string>(page, 'place', 'flask-250', 560, 300)
  const c = await callLab<string>(page, 'place', 'flask-250', 800, 300)
  await callLab(page, 'addLiquid', a, 'lb-broth', 80)
  await callLab(page, 'addLiquid', b, 'lb-broth', 80)
  await callLab(page, 'addLiquid', c, 'lb-broth', 80)
  await callLab(page, 'setDisplayScale', a, 0.6)
  await callLab(page, 'setDisplayScale', b, 1.0)
  await callLab(page, 'setDisplayScale', c, 1.6)
  const scales = await callLab<Array<{ uid: string; displayScale?: number }>>(page, 'instances')
  expect(scales.map((item) => item.displayScale ?? 1)).toEqual([0.6, 1, 1.6])
  await shot(page, 'v13-display-scale')
})
