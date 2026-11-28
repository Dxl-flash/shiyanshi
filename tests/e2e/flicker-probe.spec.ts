import { expect, test } from '@playwright/test'

test('拖动过程中 canvas.width 不被重置（重置=清屏=闪烁）', async ({ page }) => {
  await page.addInitScript(() => {
    const proto = HTMLCanvasElement.prototype as unknown as { width: number }
    const desc = Object.getOwnPropertyDescriptor(proto, 'width') as PropertyDescriptor
    let sets = 0
    Object.defineProperty(proto, 'width', {
      get() { return desc.get?.call(this) as number },
      set(value: number) {
        sets += 1
        desc.set?.call(this, value)
      },
      configurable: true,
    })
    ;(window as unknown as { __widthSets: () => number }).__widthSets = () => sets
  })
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))
  await page.evaluate(() => {
    const api = (window as unknown as { __labTest: { place: (id: string, x: number, y: number) => string } }).__labTest
    api.place('shaker', 400, 150)
    api.place('flask-250', 120, 200)
  })
  const box = await page.locator('canvas').boundingBox()
  expect(box).not.toBeNull()
  const before = await page.evaluate(() => (window as unknown as { __widthSets: () => number }).__widthSets())
  // 拖动摇瓶横穿摇床槽位区（修复前每次 mousemove 都会重设 width → 清屏）
  await page.mouse.move(box!.x + 151, box!.y + 252)
  await page.mouse.down()
  for (let i = 1; i <= 12; i += 1) {
    await page.mouse.move(box!.x + 151 + i * 40, box!.y + 252 + i * 10, { steps: 2 })
  }
  await page.mouse.up()
  const after = await page.evaluate(() => (window as unknown as { __widthSets: () => number }).__widthSets())
  // 修复前 = 25；修复后拖动全程不应清屏（允许挂载期的初始化赋值发生在采样前）
  expect(after - before).toBe(0)
})
