import { expect, test } from '@playwright/test'

/**
 * 第 2 步：旧流程仍可用（TC-E2E-005 的最小回归）。
 *
 * 只走 v0.1 已有的面板操作：放置、加液、盖盖、等待、观察、震荡。
 * 不测试第 3 步的场景工具。
 */
test('旧界面：放置 → 加液 → 盖盖 → 等待 → 观察 → 震荡', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  // 双击器材库的「摇瓶」快速放置到台面。
  await page.locator('.item-name').filter({ hasText: /^摇瓶$/ }).first().dblclick()

  const canvas = page.locator('canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  // 点击刚放置的摇瓶（quickAdd 的落点约在画布内 120,120）。
  await page.mouse.click(box.x + 120, box.y + 120)
  await expect(page.locator('.selected-name')).toHaveText('250 mL 三角摇瓶')

  // 面板加液（旧路径）。
  await page.getByLabel('体积').fill('10')
  await page.getByRole('button', { name: '加入' }).click()
  await expect(page.locator('.step-label', { hasText: '加 10 mL LB培养基' })).toBeVisible()
  await expect(page.locator('.prop', { hasText: '液面' })).toContainText('10 mL')

  // 盖盖：首次封口要选封口类型（第 3 步起）。
  await page.getByRole('button', { name: '盖盖' }).click()
  await expect(page.locator('.modal-title')).toHaveText('选择封口类型')
  await page.getByRole('button', { name: '确定' }).click()
  await expect(page.locator('.step-label', { hasText: '盖盖' })).toBeVisible()

  // 等待。
  await page.getByLabel('等待秒数').fill('5')
  await page.getByRole('button', { name: '等待秒' }).click()
  await expect(page.locator('.step-label', { hasText: '等待 5 秒' })).toBeVisible()

  // 观察。
  await page.getByPlaceholder('写下观察到的现象…').fill('有气泡')
  await page.getByRole('button', { name: '记录' }).click()
  await expect(page.locator('.step-label', { hasText: '观察 · 有气泡' })).toBeVisible()

  // 第 3 步起，设备不再用「震荡」按钮，而是把容器拖进槽位后启动。
  // 摇床显示尺寸 297×396 px（真实 540×720 mm × 0.55），quickAdd 网格落点可能盖住摇瓶，改用 API 放到右侧空位。
  await page.evaluate(() => (window as unknown as {
    __labTest: { place: (id: string, x: number, y: number) => string }
  }).__labTest.place('shaker', 480, 40))
  const placed = await page.evaluate(() => (window as unknown as {
    __labTest: { instances: () => { itemId: string; x: number; y: number }[] }
  }).__labTest.instances())
  const flask = placed.find((item) => item.itemId === 'flask-250')!
  const shaker = placed.find((item) => item.itemId === 'shaker')!
  // 槽位 1 中心：x 30mm、y 120mm、230mm 见方 × 0.55 → (+79.75, +129.25)
  await page.mouse.move(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.mouse.down()
  await page.mouse.move(box.x + shaker.x + 79.75, box.y + shaker.y + 129.25, { steps: 8 })
  await page.mouse.up()
  await expect(page.locator('.step-label', { hasText: '装入设备' })).toBeVisible()

  // 点主机条（非槽位区）选中摇床，避免点到已装入的摇瓶
  await page.mouse.click(box.x + shaker.x + 148, box.y + shaker.y + 363)
  await expect(page.locator('.selected-name')).toHaveText('恒温摇床')
  await page.getByRole('button', { name: '启动' }).click()
  await expect(page.locator('.step-label', { hasText: '启动设备' })).toBeVisible()

  // 撤销/重做仍然可用；时间线上的「总步数」不变，光标位置变化。
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.locator('.time-slider .mono')).toHaveText('7 / 8')
  await page.getByRole('button', { name: '重做' }).click()
  await expect(page.locator('.time-slider .mono')).toHaveText('8 / 8')

  expect(errors).toEqual([])
})

test('旧界面：参数滑块一次拖动只记一条（BR-06）', async ({ page }) => {
  await page.goto('/')
  await page.locator('.item-name').filter({ hasText: /^摇床$/ }).first().dblclick()

  const canvas = page.locator('canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  await page.mouse.click(box.x + 120, box.y + 120)
  await expect(page.locator('.selected-name')).toHaveText('恒温摇床')
  await expect(page.locator('.timeline .count')).toHaveText('1 步')

  const slider = page.locator('.param-row input[type=range]').first()
  const sliderBox = await slider.boundingBox()
  expect(sliderBox).not.toBeNull()
  if (!sliderBox) return
  await page.mouse.move(sliderBox.x + 4, sliderBox.y + sliderBox.height / 2)
  await page.mouse.down()
  for (let step = 1; step <= 5; step += 1) {
    await page.mouse.move(sliderBox.x + (sliderBox.width * step) / 5, sliderBox.y + sliderBox.height / 2)
  }
  await page.mouse.up()

  await expect(page.locator('.timeline .count')).toHaveText('2 步')
  await expect(page.locator('.step-label', { hasText: '设为' })).toBeVisible()
})

test('旧界面：一次拖动只记一条，撤销回到起点（TC-INT-001）', async ({ page }) => {
  await page.goto('/')
  await page.locator('.item-name').filter({ hasText: /^摇瓶$/ }).first().dblclick()

  const canvas = page.locator('canvas')
  const box = await canvas.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return

  await expect(page.locator('.timeline .count')).toHaveText('1 步')

  await page.mouse.move(box.x + 120, box.y + 120)
  await page.mouse.down()
  for (let step = 1; step <= 6; step += 1) {
    await page.mouse.move(box.x + 120 + step * 30, box.y + 120 + step * 15)
  }
  await page.mouse.up()

  await expect(page.locator('.timeline .count')).toHaveText('2 步')
  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.locator('.time-slider .mono')).toHaveText('1 / 2')
  await page.getByRole('button', { name: '重做' }).click()
  await expect(page.locator('.time-slider .mono')).toHaveText('2 / 2')
})
