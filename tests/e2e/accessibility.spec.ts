import { expect, test, type Page } from '@playwright/test'

/** TC-ACC-002/003：键盘完成一次加液；状态提示不只靠颜色。 */

interface LabApi {
  place: (id: string, x: number, y: number) => string
  instances: () => { uid: string; itemId: string; running?: boolean }[]
  timeline: () => { actionId: string | null; label: string; deleted: boolean; invalid: boolean }[]
  deleteStep: (id: string) => void
}

async function ready(page: Page): Promise<void> {
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))
}

async function callLab<T>(page: Page, method: keyof LabApi, ...args: unknown[]): Promise<T> {
  return page.evaluate(
    ([name, rest]) => {
      const api = (window as unknown as { __labTest: LabApi }).__labTest
      return (api[name as keyof LabApi] as (...a: unknown[]) => unknown)(...(rest as unknown[])) as T
    },
    [method, args] as const,
  )
}

test('TC-ACC-002 只用 Tab/Enter/Esc 完成一次加液（面板路径）', async ({ page }) => {
  await ready(page)
  await callLab<string>(page, 'place', 'flask-250', 400, 280)

  // 点击画布选中摇瓶 → 右侧出现面板加液（键盘从这里开始）
  const canvas = page.locator('canvas')
  await canvas.click({ position: { x: 400, y: 280 } })
  const reagentSelect = page.locator('select[aria-label="选择试剂"]')
  await expect(reagentSelect).toBeVisible({ timeout: 5000 })

  await reagentSelect.focus()
  await expect(reagentSelect).toBeFocused()

  await page.keyboard.press('Tab')
  await expect(page.locator('input[aria-label="体积"]')).toBeFocused()

  await page.keyboard.press('Tab')
  const addBtn = page.getByRole('button', { name: '加入', exact: true })
  await expect(addBtn).toBeFocused()
  await page.keyboard.press('Enter')

  const timeline = await page.evaluate(() => (window as unknown as {
    __labTest: { timeline: () => { label: string }[] }
  }).__labTest.timeline())
  expect(timeline.some((s) => s.label.includes('加'))).toBe(true)

  await page.keyboard.press('Escape')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
})

test('TC-ACC-003 运行中/失效/已使用 都有文字，不只靠颜色', async ({ page }) => {
  await ready(page)

  // —— 运行中：启动摇床后画布/面板有「运行中」文字 ——
  const shaker = await callLab<string>(page, 'place', 'shaker', 500, 120)
  const flask = await callLab<string>(page, 'place', 'flask-125', 700, 200)
  await page.evaluate(([dev, box]) => {
    const api = (window as unknown as {
      __labTest: { loadDevice: (a: string, b: string, c: string) => unknown; startDevice: (a: string) => unknown }
    }).__labTest
    api.loadDevice(dev, box, '1')
    api.startDevice(dev)
  }, [shaker, flask] as const)

  const instances = await callLab<{ running?: boolean }[]>(page, 'instances')
  expect(instances.some((i) => i.running)).toBe(true)

  // 选中摇床 → Inspector 显示文字「运行中」
  await page.locator('canvas').click({ position: { x: 500, y: 160 } })
  await expect(page.getByText('运行中', { exact: true })).toBeVisible({ timeout: 5000 })

  // —— 失效/已删除：时间线有文字标记 ——
  const timeline0 = await callLab<{ actionId: string | null; label: string }[]>(page, 'timeline')
  const placeStep = timeline0.find((s) => s.actionId && s.label.includes('放置'))
  expect(placeStep).toBeDefined()
  await callLab(page, 'deleteStep', placeStep!.actionId!)
  const flags = await page.locator('.step-flag').allTextContents()
  expect(flags.some((t) => t.includes('已删除') || t.includes('已失效'))).toBe(true)

  // —— 已使用/新枪头：工具条按钮 title 含状态文字 ——
  await page.getByRole('button', { name: '移液枪' }).click()
  const tipButtons = page.locator('.tool-mini[title]')
  await expect(tipButtons.first()).toBeVisible()
  const titles = await tipButtons.evaluateAll((els) => els.map((el) => el.getAttribute('title') ?? ''))
  expect(titles.length).toBeGreaterThan(0)
  expect(titles.some((t) => /新枪头|使用中|已使用|未装枪头/.test(t))).toBe(true)
})
