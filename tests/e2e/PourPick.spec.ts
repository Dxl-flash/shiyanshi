import { test, expect, type Page } from '@playwright/test'

/** 选源反馈回归（用户实测：点已开盖有液源无高亮无提示）：
 *  1. 成功选源 → toast + 画布 lifted 青蓝高亮（#38BDF8，与普通选中蓝框区分）；
 *  2. 封口 / 空瓶 / 非容器拒绝提示不回退。 */

async function canvasBox(page: Page) {
  const box = await page.locator('canvas').first().boundingBox()
  if (!box) throw new Error('no canvas')
  return box
}
type Inst = { uid: string; itemId: string; x: number; y: number; volumeUl: number; capped: boolean; hostId: string | null }
async function instances(page: Page): Promise<Inst[]> {
  return page.evaluate(() => (window as unknown as { __labTest: { instances: () => Inst[] } }).__labTest.instances())
}
async function ready(page: Page) {
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))
}
async function hint(page: Page): Promise<string> {
  const n = await page.locator('.floating-hint').count()
  return n ? ((await page.locator('.floating-hint').first().textContent()) ?? '') : ''
}
/** 画布上精确色计数（47,111,237=普通选中蓝；56,189,248=拿起青蓝）。 */
async function colorCount(page: Page, rgb: [number, number, number]) {
  return page.evaluate(([r0, g0, b0]) => {
    const canvas = document.querySelector('canvas') as HTMLCanvasElement
    const ctx = canvas.getContext('2d')!
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let n = 0
    for (let p = 0; p < img.data.length; p += 4) {
      if (img.data[p] === r0 && img.data[p + 1] === g0 && img.data[p + 2] === b0 && img.data[p + 3] > 100) n++
    }
    return n
  }, rgb)
}
const SELECT_BLUE: [number, number, number] = [47, 111, 237]
const LIFTED_CYAN: [number, number, number] = [56, 189, 248]

async function placeWithLiquid(page: Page, x: number, y: number, ml: number): Promise<Inst> {
  await page.evaluate(({ x, y, ml }) => {
    const t = window as unknown as {
      __labTest: { place: (i: string, x: number, y: number) => void; find: (i: string) => string | null; addLiquid: (u: string, r: string, m: number) => void }
    }
    t.__labTest.place('flask-250', x, y)
    const uid = t.__labTest.find('flask-250')!
    t.__labTest.addLiquid(uid, 'lb-broth', ml)
  }, { x, y, ml })
  const list = await instances(page)
  return list[list.length - 1]
}

test('选源成功：toast 提示 + lifted 青蓝高亮（即使 selectedUid 已是源）', async ({ page }) => {
  await ready(page)
  // 模拟用户主路径：先用选择工具点过瓶（selectedUid=源）再切倾倒
  const flask = await placeWithLiquid(page, 150, 200, 20)
  const box = await canvasBox(page)
  await page.locator('.toolrail-list').getByRole('button', { name: '选择' }).click()
  await page.mouse.click(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.waitForTimeout(150)
  // 面板加液走 UI（点开体积输入）——这里已用 API 加过，仅制造 selectedUid
  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  await page.mouse.move(10, 10)
  await page.waitForTimeout(200)
  const blueBefore = await colorCount(page, SELECT_BLUE)
  const cyanBefore = await colorCount(page, LIFTED_CYAN)
  expect(blueBefore, 'selected 蓝框应已存在（用户主路径）').toBeGreaterThan(0)
  expect(cyanBefore).toBe(0)

  await page.mouse.click(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.waitForTimeout(300)

  // 1) toast 明确反馈
  await expect(page.locator('.toast')).toContainText('已拿起源容器')
  // 2) floating hint 同步
  expect(await hint(page)).toContain('已拿起源')
  // 3) 画布升为 lifted 青蓝（点击前后有视觉增量）
  await page.mouse.move(10, 10)
  await page.waitForTimeout(300)
  const cyanAfter = await colorCount(page, LIFTED_CYAN)
  expect(cyanAfter, '选源后应出现 #38BDF8 拿起高亮').toBeGreaterThan(0)
})

test('选源无 selected 前置：直接点源也有 toast + 青蓝高亮', async ({ page }) => {
  await ready(page)
  const flask = await placeWithLiquid(page, 150, 200, 20)
  const box = await canvasBox(page)
  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  await page.mouse.move(10, 10)
  await page.waitForTimeout(200)
  expect(await colorCount(page, LIFTED_CYAN)).toBe(0)

  await page.mouse.click(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.waitForTimeout(300)
  await expect(page.locator('.toast')).toContainText('已拿起源容器')

  await page.mouse.move(10, 10)
  await page.waitForTimeout(300)
  expect(await colorCount(page, LIFTED_CYAN)).toBeGreaterThan(0)
})

test('拒绝路径提示不回退：封口 / 空瓶 / 非容器', async ({ page }) => {
  await ready(page)
  const box = await canvasBox(page)

  // 封口源
  const sealed = await placeWithLiquid(page, 150, 200, 20)
  await page.evaluate((uid) => (window as unknown as { __labTest: { toggleSeal: (u: string) => void } }).__labTest.toggleSeal(uid), sealed.uid)
  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  await page.mouse.click(box.x + sealed.x + 37, box.y + sealed.y + 48)
  await expect(page.locator('.toast')).toContainText('来源已封口')
  expect(await hint(page)).toContain('先点击源容器拿起')

  // 空瓶源
  await page.evaluate(() => (window as unknown as { __labTest: { place: (i: string, x: number, y: number) => void } }).__labTest.place('flask-250', 400, 200))
  const list = await instances(page)
  const empty = list[list.length - 1]
  await page.mouse.click(box.x + empty.x + 37, box.y + empty.y + 48)
  await expect(page.locator('.toast')).toContainText('源容器没有液体')

  // 非容器（设备）
  await page.evaluate(() => (window as unknown as { __labTest: { place: (i: string, x: number, y: number) => void } }).__labTest.place('shaker', 600, 350))
  const list2 = await instances(page)
  const shaker = list2.find((i) => i.itemId === 'shaker')!
  await page.mouse.click(box.x + shaker.x + 60, box.y + shaker.y + 50)
  await expect(page.locator('.toast')).toContainText('只能倾倒容器里的液体')

  // 拒绝后不得出现拿起高亮
  await page.mouse.move(10, 10)
  await page.waitForTimeout(300)
  expect(await colorCount(page, LIFTED_CYAN)).toBe(0)
})
