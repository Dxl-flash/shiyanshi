import { expect, test, type Page } from '@playwright/test'

interface ViewInstance {
  uid: string
  itemId: string
  x: number
  y: number
  volumeUl: number
  hostId: string | null
  slotId: string | null
  capped: boolean
  sealId: string | null
  label?: string
  running?: boolean
  displayScale?: number
}

async function ready(page: Page) {
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))
}

async function instances(page: Page): Promise<ViewInstance[]> {
  return page.evaluate(() => (window as unknown as {
    __labTest: { instances: () => ViewInstance[] }
  }).__labTest.instances())
}

async function actions(page: Page) {
  return page.evaluate(() => (window as unknown as {
    __labTest: { actions: () => { type: string; targetUid?: string; payload: Record<string, unknown> }[] }
  }).__labTest.actions())
}

async function place(page: Page, itemId: string, x: number, y: number): Promise<string> {
  return page.evaluate(({ itemId, x, y }) => (window as unknown as {
    __labTest: { place: (id: string, x: number, y: number) => string }
  }).__labTest.place(itemId, x, y), { itemId, x, y })
}

/** 库存瓶默认已盖（D-49，spec 3.4 第 5 步生效）；吸液前先开盖（US-10 前置）。 */
async function openBottle(page: Page, uid: string): Promise<void> {
  await page.evaluate((target) => (window as unknown as {
    __labTest: { toggleSeal: (uid: string) => unknown }
  }).__labTest.toggleSeal(target), uid)
}

async function canvasBox(page: Page) {
  const box = await page.locator('canvas').boundingBox()
  expect(box).not.toBeNull()
  return box!
}

const CENTER: Record<string, { dx: number; dy: number }> = {
  'flask-250': { dx: 37, dy: 48 },
  'lb-broth': { dx: 26, dy: 44 },
  ampicillin: { dx: 26, dy: 44 },
  shaker: { dx: 148, dy: 363 },
  'wellplate-96': { dx: 49, dy: 32 },
}

async function clickItem(page: Page, itemId: string) {
  const list = await instances(page)
  const item = [...list].reverse().find((entry) => entry.itemId === itemId)
  expect(item, `没有找到 ${itemId}`).toBeTruthy()
  await clickUid(page, item!.uid, itemId)
}

async function clickUid(page: Page, uid: string, itemId: string) {
  const item = (await instances(page)).find((entry) => entry.uid === uid)
  expect(item, `没有找到 ${uid}`).toBeTruthy()
  const box = await canvasBox(page)
  const center = CENTER[itemId] ?? { dx: 30, dy: 40 }
  await page.mouse.click(box.x + item!.x + center.dx, box.y + item!.y + center.dy)
}

async function clickWaste(page: Page) {
  const box = await canvasBox(page)
  await page.mouse.click(box.x + box.width - 89, box.y + box.height - 74)
}

async function clickDock(page: Page, key: 'tip' | 'serological' | 'syringe' | 'filter') {
  const dock = await page.evaluate(() => (window as unknown as {
    __labTest: { dock: () => { key: string; x: number; y: number; w: number; h: number }[] }
  }).__labTest.dock())
  const item = dock.find((entry) => entry.key === key)
  expect(item, `没有找到取用点 ${key}`).toBeTruthy()
  const box = await canvasBox(page)
  await page.mouse.click(box.x + item!.x + item!.w / 2, box.y + item!.y + item!.h / 2)
}

test('剧本一：配培养基并上摇床（纯鼠标操作）', async ({ page }) => {
  test.setTimeout(120_000)
  await ready(page)
  await place(page, 'flask-250', 120, 180)
  const lbUid = await place(page, 'lb-broth', 300, 180)
  const ampUid = await place(page, 'ampicillin', 430, 180)
  await place(page, 'shaker', 620, 120)
  await openBottle(page, lbUid)
  await openBottle(page, ampUid)

  // 移液枪：装新枪头。
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  await clickDock(page, 'tip')

  // 25 次 1 mL：同一支枪头吸同一种 LB，不需要每次更换。
  for (let index = 0; index < 25; index += 1) {
    await clickItem(page, 'lb-broth')
    await clickItem(page, 'flask-250')
  }
  let flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  expect(flask.volumeUl).toBe(25_000)

  // 换抗生素前必须退掉吸过 LB 的枪头，再取新枪头。
  await clickWaste(page)
  await clickDock(page, 'tip')
  const box = await canvasBox(page)
  await page.mouse.move(box.x + 200, box.y + 420)
  await page.getByLabel('量程').fill('250')
  await clickItem(page, 'ampicillin')
  await clickItem(page, 'flask-250')
  flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  expect(flask.volumeUl).toBe(25_250)

  // 贴标签。
  await page.locator('.toolrail-list').getByRole('button', { name: '标签' }).click()
  await clickItem(page, 'flask-250')
  await page.locator('#label-text').fill('实验组1')
  await page.getByRole('button', { name: '确定' }).click()
  flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  expect(flask.label).toBe('实验组1')

  // 盖透气膜。
  await page.locator('.toolrail-list').getByRole('button', { name: '开盖' }).click()
  await clickItem(page, 'flask-250')
  await page.locator('#seal-select').selectOption('vent-membrane')
  await page.getByRole('button', { name: '确定' }).click()
  flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  expect(flask.capped).toBe(true)
  expect(flask.sealId).toBe('vent-membrane')

  // 拖入摇床槽位。
  await page.locator('.toolrail-list').getByRole('button', { name: '选择' }).click()
  const shaker = (await instances(page)).find((item) => item.itemId === 'shaker')!
  flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  // 真实槽位 1：x 30mm、y 120mm、230mm 见方 × SHAKER_SCALE 0.55 → 中心 (+79.75, +129.25)
  const slotCenter = { x: shaker.x + 79.75, y: shaker.y + 129.25 }
  const start = { x: flask.x + 37, y: flask.y + 48 }
  await page.mouse.move(box.x + start.x, box.y + start.y)
  await page.mouse.down()
  await page.mouse.move(
    box.x + slotCenter.x + (start.x - flask.x),
    box.y + slotCenter.y + (start.y - flask.y),
    { steps: 10 },
  )
  await page.mouse.up()
  flask = (await instances(page)).find((item) => item.itemId === 'flask-250')!
  expect(flask.hostId).toBe(shaker.uid)
  expect(flask.slotId).toBe('1')

  // 启动、加等待说明、停止。点主机条（330..396 px 高的非槽位区）选中摇床
  await page.mouse.click(box.x + shaker.x + 148, box.y + shaker.y + 363)
  await expect(page.locator('.selected-name')).toHaveText('恒温摇床')
  await page.getByRole('button', { name: '启动' }).click()
  let device = (await instances(page)).find((item) => item.itemId === 'shaker')!
  expect(device.running).toBe(true)

  await page.getByRole('button', { name: '添加等待说明' }).click()
  await page.locator('#wait-amount').fill('12')
  await page.getByLabel('时长单位').selectOption('3600')
  await page.locator('#wait-text').fill('37 ℃ 摇床培养')
  await page.getByRole('button', { name: '确定' }).click()
  await expect(page.locator('.step-label', { hasText: '等待 12 小时' })).toBeVisible()

  await page.getByRole('button', { name: '停止' }).click()
  device = (await instances(page)).find((item) => item.itemId === 'shaker')!
  expect(device.running).toBe(false)

  const all = await actions(page)
  expect(all.filter((action) => action.type === 'ADD_LIQUID')).toHaveLength(26)
  expect(all.some((action) => action.type === 'LABEL')).toBe(true)
  expect(all.some((action) => action.type === 'LOAD_DEVICE')).toBe(true)
  expect(all.some((action) => action.type === 'START_DEVICE')).toBe(true)
  expect(all.some((action) => action.type === 'STOP_DEVICE')).toBe(true)
})

test('枪头排空后不显示液体颜色，持液时才显示（D-75）', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  const lbUid = await place(page, 'lb-broth', 330, 200)
  await openBottle(page, lbUid)
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  await clickDock(page, 'tip')

  const box = await canvasBox(page)
  const liquidStyle = () => page.evaluate(() => {
    const el = document.querySelector('.grip-liquid')
    return el ? getComputedStyle(el).backgroundColor : 'none'
  })

  // 吸液后：枪头内显示 LB 的淡黄色。
  await page.mouse.click(box.x + 356, box.y + 244)
  await page.mouse.move(box.x + 300, box.y + 380)
  await expect.poll(liquidStyle).not.toBe('rgba(0, 0, 0, 0)')

  // 排入容器后：液体排空，枪头不再带液体颜色。
  await page.mouse.click(box.x + 187, box.y + 248)
  await expect.poll(liquidStyle).toBe('rgba(0, 0, 0, 0)')
  await page.mouse.move(box.x + 300, box.y + 380)
  await expect(page.locator('.floating-hint')).toContainText('使用中')
})

test('浮动提示：输入框可点击输入，退枪头按钮可用，工具模型跟随鼠标', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  const box = await canvasBox(page)
  await page.mouse.move(box.x + 300, box.y + 300)

  // 工具模型与提示都要出现。
  await expect(page.locator('.tool-cursor')).toHaveCount(1)
  await expect(page.locator('.floating-hint')).toBeVisible()

  // 直接点输入框并输入，而不是只能滚轮。
  const input = page.getByLabel('量程')
  await input.click()
  await input.fill('250')
  await input.press('Enter')
  await expect(page.locator('.floating-hint')).toContainText('量程 250 μL')

  // 退枪头按钮可点。
  await clickDock(page, 'tip')
  await page.locator('.floating-hint').getByRole('button', { name: '退枪头' }).click()
  await expect(page.locator('.floating-hint')).toContainText('枪头：未装')
})

test('枪头：同一种溶液可反复吸，换另一种溶液必须更换', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  const lbUid = await place(page, 'lb-broth', 330, 200)
  const ampUid = await place(page, 'ampicillin', 450, 200)
  await openBottle(page, lbUid)
  await openBottle(page, ampUid)
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  await clickDock(page, 'tip')

  await clickItem(page, 'lb-broth')
  await clickItem(page, 'flask-250')

  // 同一支枪头继续吸 LB：允许。
  await clickItem(page, 'lb-broth')
  const box = await canvasBox(page)
  await page.mouse.move(box.x + 200, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('内含')
  await page.keyboard.press('Escape')
  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()

  // 换氨苄：枪头吸过 LB，必须更换。
  await clickItem(page, 'ampicillin')
  await expect(page.locator('.toast')).toContainText('其他溶液')

  await clickWaste(page)
  await clickDock(page, 'tip')
  await clickItem(page, 'ampicillin')
  await expect(page.locator('.floating-hint')).toContainText('内含')
})

test('移液管、注射器与滤器：取液量在提示里输入，滤器随注射器一起作废', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 120, 180)
  await place(page, 'flask-250', 420, 180)
  const box = await canvasBox(page)
  let list = await instances(page)
  const source = list[0]
  const target = list[1]

  await clickUid(page, source.uid, 'flask-250')
  await page.getByLabel('体积').fill('10')
  await page.getByRole('button', { name: '加入' }).click()

  // 移液管：0.1–10 mL，默认 1 mL。
  await page.locator('.toolrail-list').getByRole('button', { name: '移液管' }).click()
  await clickDock(page, 'serological')
  await page.mouse.move(box.x + 200, box.y + 420)
  await page.getByLabel('取液量').fill('2500')
  await clickUid(page, source.uid, 'flask-250')
  await clickUid(page, target.uid, 'flask-250')
  list = await instances(page)
  expect(list.find((item) => item.uid === source.uid)!.volumeUl).toBe(7_500)
  expect(list.find((item) => item.uid === target.uid)!.volumeUl).toBe(2_500)
  // 同一支移液管继续吸同一种溶液：允许。
  await clickUid(page, source.uid, 'flask-250')
  await page.mouse.move(box.x + 200, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('使用中 ·')

  // 注射器：1–10 mL，装滤器后推出 3 mL。
  await page.locator('.toolrail-list').getByRole('button', { name: '注射器' }).click()
  await clickDock(page, 'syringe')
  await clickDock(page, 'filter')
  await page.mouse.move(box.x + 200, box.y + 420)
  await page.getByLabel('取液量').fill('3000')
  await clickUid(page, source.uid, 'flask-250')
  await clickUid(page, target.uid, 'flask-250')
  list = await instances(page)
  expect(list.find((item) => item.uid === source.uid)!.volumeUl).toBe(4_500)
  expect(list.find((item) => item.uid === target.uid)!.volumeUl).toBe(5_500)
  const lastAdd = (await actions(page)).filter((action) => action.type === 'ADD_LIQUID').at(-1)!
  expect(lastAdd.payload.filterId).toBe('filter-025')
  await clickUid(page, source.uid, 'flask-250')
  await expect(page.locator('.toast')).toContainText('已使用')
})

test('移液管与注射器排空后点弃去区可弃去（spec 5.4 流程 D）', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 120, 180)
  const lbUid = await place(page, 'lb-broth', 330, 180)
  await openBottle(page, lbUid)
  const box = await canvasBox(page)

  // 移液管：取用 → 吸液 → 排空 → 点弃去区 → 回「选择」（US-60），底部盒仍在。
  await page.locator('.toolrail-list').getByRole('button', { name: '移液管' }).click()
  await clickDock(page, 'serological')
  await page.mouse.click(box.x + 356, box.y + 224)
  await page.mouse.click(box.x + 157, box.y + 228)
  await page.mouse.move(box.x + 250, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('使用中 ·')
  await clickWaste(page)
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
  // 底部取用点模型不消失（D-74）
  await expect(page.locator('canvas')).toBeVisible()

  // 注射器：取用 → 吸液 → 排空 → 点弃去区（滤器一并弃去，回选择）。
  await page.locator('.toolrail-list').getByRole('button', { name: '注射器' }).click()
  await clickDock(page, 'syringe')
  await clickDock(page, 'filter')
  await page.mouse.click(box.x + 356, box.y + 224)
  await page.mouse.click(box.x + 157, box.y + 228)
  await page.mouse.move(box.x + 250, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('注射器：已使用')
  await clickWaste(page)
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
})

test('带余液一键弃去：按钮与弃去区都先排废再回「选择」（D-83）', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 120, 180)
  const lbUid = await place(page, 'lb-broth', 330, 180)
  await openBottle(page, lbUid)
  const box = await canvasBox(page)

  // 移液管带液 → 点浮动提示「弃去」按钮：余液记排液入弃去区，整支弃去，回「选择」。
  await page.locator('.toolrail-list').getByRole('button', { name: '移液管' }).click()
  await clickDock(page, 'serological')
  await page.mouse.click(box.x + 356, box.y + 224)
  await page.mouse.move(box.x + 250, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('内含')
  await page.locator('.floating-hint').getByRole('button', { name: '弃去' }).click()
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
  const afterButton = (await actions(page)).filter((action) => action.type === 'ADD_LIQUID')
  expect(afterButton.at(-1)?.payload.toWaste).toBe(true)
  expect(afterButton.at(-1)?.payload.volumeUl).toBeGreaterThan(0)

  // 注射器带液 → 点弃去区：同样排废 + 弃去，回「选择」。
  await page.locator('.toolrail-list').getByRole('button', { name: '注射器' }).click()
  await clickDock(page, 'syringe')
  await clickDock(page, 'filter')
  await page.mouse.click(box.x + 356, box.y + 224)
  await page.mouse.move(box.x + 250, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('内含')
  await clickWaste(page)
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
  const afterWaste = (await actions(page)).filter((action) => action.type === 'ADD_LIQUID')
  expect(afterWaste.length).toBe(afterButton.length + 1)
  expect(afterWaste.at(-1)?.payload.toWaste).toBe(true)

  // 空液 + 按钮：不记排液，直接弃去回「选择」。
  await page.locator('.toolrail-list').getByRole('button', { name: '移液管' }).click()
  await clickDock(page, 'serological')
  await page.mouse.move(box.x + 250, box.y + 420)
  await expect(page.locator('.floating-hint')).toContainText('全新')
  await page.locator('.floating-hint').getByRole('button', { name: '弃去' }).click()
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
  expect((await actions(page)).filter((action) => action.type === 'ADD_LIQUID').length).toBe(afterWaste.length)
})

test('倾倒：点源→点目标→弹框输体积→确认，目标增加、源减少', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  await place(page, 'flask-250', 380, 200)

  // 先用面板给 A 加 20 mL（精确输入路径仍保留）。
  const box = await canvasBox(page)
  const first = (await instances(page))[0]
  await page.mouse.click(box.x + first.x + 37, box.y + first.y + 48)
  await page.getByLabel('体积').fill('20')
  await page.getByRole('button', { name: '加入' }).click()

  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  const second = (await instances(page))[1]
  await clickUid(page, first.uid, 'flask-250')

  // 点目标：弹出体积输入框（预填最大可倒量），不长按
  await page.mouse.click(box.x + second.x + 37, box.y + second.y + 48)
  const dialog = page.locator('.pour-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('倾倒体积')).toHaveValue('20')
  // 弹框出现即回「选择」：倾倒光标与「已拿起源」浮动提示消失
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)

  // 输入 10 mL 并确认
  await dialog.getByLabel('倾倒体积').fill('10')
  await dialog.getByRole('button', { name: '确认' }).click()

  await expect(page.locator('.toast')).toContainText(/倾倒 \d/)
  await expect(dialog).toHaveCount(0)
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  // 确认后约 2 秒的源→目标连线，随后消失
  const wrap = page.locator('.canvas-wrap')
  await expect(wrap).toHaveAttribute('data-pour-trace', `${first.uid}>${second.uid}`)
  await expect(wrap).not.toHaveAttribute('data-pour-trace', /.+/, { timeout: 4_000 })
  const list = await instances(page)
  const a = list.find((item) => item.uid === first.uid)!
  const b = list.find((item) => item.uid === second.uid)!
  expect(a.volumeUl).toBe(10_000)
  expect(b.volumeUl).toBe(10_000)
  const all = await actions(page)
  expect(all.filter((action) => action.type === 'POUR')).toHaveLength(1)
})

test('倾倒：弹框 Esc 取消清源；无长按慢倒', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  await place(page, 'flask-250', 380, 200)

  const box = await canvasBox(page)
  const first = (await instances(page))[0]
  await page.mouse.click(box.x + first.x + 37, box.y + first.y + 48)
  await page.getByLabel('体积').fill('20')
  await page.getByRole('button', { name: '加入' }).click()

  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  const second = (await instances(page))[1]
  await clickUid(page, first.uid, 'flask-250')

  // 点目标 → 弹框出现，无 POUR
  await page.mouse.click(box.x + second.x + 37, box.y + second.y + 48)
  await expect(page.locator('.pour-dialog')).toBeVisible()
  expect((await actions(page)).filter((action) => action.type === 'POUR')).toHaveLength(0)
  // 弹框打开即回「选择」：不再显示倾倒光标/拿起源提示
  await expect(page.locator('.floating-hint')).toHaveCount(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)

  // Esc：取消、清源、提示，仍是选择工具
  await page.keyboard.press('Escape')
  await expect(page.locator('.toast')).toContainText('已取消倾倒')
  await expect(page.locator('.pour-dialog')).toHaveCount(0)
  expect((await actions(page)).filter((action) => action.type === 'POUR')).toHaveLength(0)
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)

  // 取消后回选择：重新切倾倒再点源
  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  await clickUid(page, first.uid, 'flask-250')
  await expect(page.locator('.toast')).toContainText('已拿起源容器')
  await page.mouse.click(box.x + second.x + 37, box.y + second.y + 48)
  await expect(page.locator('.pour-dialog')).toBeVisible()
  await page.locator('.pour-dialog').getByRole('button', { name: '取消' }).click()
  await expect(page.locator('.toast')).toContainText('已取消倾倒')
  // 取消后保持选择，不残留倾倒工具
  await expect(page.locator('.toolrail-list').getByRole('button', { name: '选择' })).toHaveClass(/active/)
  await expect(page.locator('.floating-hint')).toHaveCount(0)
})

test('摇瓶 40% 硬上限：面板加液钳制并提示；烧杯不受影响', async ({ page }) => {
  await ready(page)
  const box = await canvasBox(page)
  const flask = await place(page, 'flask-250', 150, 180)
  const flaskItem = (await instances(page)).find((item) => item.uid === flask)!
  await page.mouse.click(box.x + flaskItem.x + 37, box.y + flaskItem.y + 48)
  await page.getByLabel('体积').fill('120')
  await page.getByRole('button', { name: '加入' }).click()
  await expect(page.locator('.toast')).toContainText('摇瓶最多装 40%')
  let list = await instances(page)
  expect(list.find((item) => item.uid === flask)!.volumeUl).toBe(100_000)

  const beaker = await place(page, 'beaker-250', 400, 180)
  const beakerItem = (await instances(page)).find((item) => item.uid === beaker)!
  await page.mouse.click(box.x + beakerItem.x + 30, box.y + beakerItem.y + 40)
  await page.getByLabel('体积').fill('100')
  await page.getByRole('button', { name: '加入' }).click()
  list = await instances(page)
  expect(list.find((item) => item.uid === beaker)!.volumeUl).toBe(100_000)
})

test('倾倒：点空白给出提示', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)

  const box = await canvasBox(page)
  const first = (await instances(page))[0]
  // 选源要求源里有液体，先经面板加 10 mL。
  await page.mouse.click(box.x + first.x + 37, box.y + first.y + 48)
  await page.getByLabel('体积').fill('10')
  await page.getByRole('button', { name: '加入' }).click()

  // 画布中部空白（避开右上弃去区与底部取用点）
  const blank = { x: box.x + 600, y: box.y + 300 }

  await page.locator('.toolrail-list').getByRole('button', { name: '倾倒' }).click()
  // 未选源点空白
  await page.mouse.click(blank.x, blank.y)
  await expect(page.locator('.toast')).toContainText('请先点击源容器')

  await clickUid(page, first.uid, 'flask-250')
  // 已选源点空白
  await page.mouse.click(blank.x, blank.y)
  await expect(page.locator('.toast')).toContainText('请点击容器')
})

test('连续排液与 Esc 取消：放不下的留在工具里，取消不改变源', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 120, 180)
  await place(page, 'wellplate-96', 300, 320)
  await place(page, 'flask-250', 520, 180)

  const box = await canvasBox(page)
  const list = await instances(page)
  const source = list.find((item) => item.x === 120 && item.itemId === 'flask-250')!
  const plate = list.find((item) => item.itemId === 'wellplate-96')!
  const other = list.find((item) => item.x === 520 && item.itemId === 'flask-250')!

  // 给源加 10 mL（面板精确输入）。
  await clickUid(page, source.uid, 'flask-250')
  await page.getByLabel('体积').fill('10')
  await page.getByRole('button', { name: '加入' }).click()

  await page.locator('.toolrail-list').getByRole('button', { name: '移液枪' }).click()
  await clickDock(page, 'tip')
  await clickUid(page, source.uid, 'flask-250')
  await clickUid(page, plate.uid, 'wellplate-96')

  let after = await instances(page)
  expect(after.find((item) => item.uid === source.uid)!.volumeUl).toBe(9_800)
  expect(after.find((item) => item.uid === plate.uid)!.volumeUl).toBe(200)

  await clickUid(page, other.uid, 'flask-250')
  after = await instances(page)
  expect(after.find((item) => item.uid === source.uid)!.volumeUl).toBe(9_000)
  expect(after.find((item) => item.uid === other.uid)!.volumeUl).toBe(800)

  const beforeCancel = (await actions(page)).length
  await clickWaste(page)
  await clickDock(page, 'tip')
  await clickUid(page, source.uid, 'flask-250')
  await page.keyboard.press('Escape')
  after = await instances(page)
  expect(after.find((item) => item.uid === source.uid)!.volumeUl).toBe(9_000)
  expect((await actions(page)).length).toBe(beforeCancel)
  expect(box).toBeTruthy()
})

test('弃去区：有内容物时二次确认，确认后实例移除', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  const box = await canvasBox(page)
  const flask = (await instances(page))[0]
  await page.mouse.click(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.getByLabel('体积').fill('5')
  await page.getByRole('button', { name: '加入' }).click()

  await page.locator('.toolrail-list').getByRole('button', { name: '弃去' }).click()
  await clickUid(page, flask.uid, 'flask-250')
  await expect(page.locator('.modal-title')).toHaveText('弃去器材')
  await expect(page.locator('.modal-desc')).toContainText('5 mL')
  await page.locator('.modal').getByRole('button', { name: '弃去' }).click()
  expect(await instances(page)).toHaveLength(0)
  await expect(page.locator('.step-label', { hasText: '丢弃' })).toBeVisible()
})

test('右键菜单：开合盖、贴标签、弃去', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  const box = await canvasBox(page)
  const flask = (await instances(page))[0]
  const x = box.x + flask.x + 37
  const y = box.y + flask.y + 48

  await page.mouse.click(x, y, { button: 'right' })
  await expect(page.locator('.context-menu')).toBeVisible()
  await page.locator('.context-menu').getByRole('button', { name: '贴标签' }).click()
  await page.locator('#label-text').fill('右键标签')
  await page.getByRole('button', { name: '确定' }).click()
  expect((await instances(page))[0].label).toBe('右键标签')

  await page.mouse.click(x, y, { button: 'right' })
  await page.locator('.context-menu').getByRole('button', { name: '盖盖' }).click()
  await page.getByRole('button', { name: '确定' }).click()
  expect((await instances(page))[0].capped).toBe(true)

  await page.mouse.click(x, y, { button: 'right' })
  await page.locator('.context-menu').getByRole('button', { name: '开盖' }).click()
  expect((await instances(page))[0].capped).toBe(false)

  await page.mouse.click(x, y, { button: 'right' })
  await page.locator('.context-menu').getByRole('button', { name: '弃去' }).click()
  await page.locator('.modal').getByRole('button', { name: '弃去' }).click()
  expect(await instances(page)).toHaveLength(0)
})

test('时间线：删除、恢复、回放查看、从这里继续', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 150, 200)
  const box = await canvasBox(page)
  const flask = (await instances(page))[0]
  await page.mouse.click(box.x + flask.x + 37, box.y + flask.y + 48)
  await page.getByLabel('体积').fill('10')
  await page.getByRole('button', { name: '加入' }).click()
  await page.getByRole('button', { name: '记录' }).click()

  // 第 0 个是「初始状态」，第 1 步放置，第 2 步加液，第 3 步观察。
  await page.locator('.step-chip').nth(2).hover()
  await page.getByRole('button', { name: '删除此步' }).click()
  await expect(page.locator('.step-chip').nth(2)).toHaveClass(/deleted/)
  expect((await instances(page))[0].volumeUl).toBe(0)

  await page.locator('.step-chip').nth(2).hover()
  await page.getByRole('button', { name: '恢复此步' }).click()
  await expect(page.locator('.step-chip').nth(2)).not.toHaveClass(/deleted/)
  expect((await instances(page))[0].volumeUl).toBe(10_000)

  await page.locator('.step-chip').nth(2).hover()
  await page.getByRole('button', { name: '回放查看' }).click()
  await expect(page.locator('.replay-banner')).toContainText('回放查看')
  await page.getByRole('button', { name: '退出回放' }).click()
  await expect(page.locator('.replay-banner')).toHaveCount(0)

  const before = await actions(page)
  await page.locator('.step-chip').nth(1).hover()
  await page.getByRole('button', { name: '从这里继续' }).click()
  expect((await actions(page)).length).toBe(1)
  await page.getByRole('button', { name: '撤销' }).click()
  expect((await actions(page)).length).toBe(before.length)
})

test('Inspector 显示大小滑条：改缩放后容量数字不变（US-61、D-84）', async ({ page }) => {
  await ready(page)
  await place(page, 'flask-250', 200, 220)
  const flask = (await instances(page))[0]
  await clickUid(page, flask.uid, 'flask-250')
  await page.getByLabel('体积').fill('50')
  await page.getByRole('button', { name: '加入' }).click()

  const slider = page.getByLabel('显示大小')
  await expect(slider).toBeVisible()
  await expect(slider).toHaveValue('1')

  // 松手提交（ParamSlider onPointerUp）
  await slider.fill('1.6')
  await slider.dispatchEvent('pointerup')
  let list = await instances(page)
  expect(list[0].displayScale).toBeCloseTo(1.6)
  expect(list[0].volumeUl).toBe(50_000)
  await expect(page.locator('.prop').filter({ hasText: '容量' })).toContainText('250 mL')
  await expect(page.locator('.prop').filter({ hasText: '液面' })).toContainText('50 mL')

  await slider.fill('0.6')
  await slider.dispatchEvent('pointerup')
  list = await instances(page)
  expect(list[0].displayScale).toBeCloseTo(0.6)
  expect(list[0].volumeUl).toBe(50_000)

  // 时间线摘要含显示大小
  const labels = (await actions(page)).map((action) => action.type)
  expect(labels).toContain('SET_DISPLAY_SCALE')
})
