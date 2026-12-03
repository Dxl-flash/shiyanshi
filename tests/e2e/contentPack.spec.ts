import { expect, test, type Page } from '@playwright/test'

/** TC-API-CP-006：内容包版本不一致提示、缺失条目其余正常；全局配置非法提示。 */

interface LabApi {
  place: (id: string, x: number, y: number) => string
  addLiquid: (uid: string, reagentId: string, ml: number) => unknown
  instances: () => { itemId: string; uid: string }[]
  timeline: () => { label: string; invalid: boolean }[]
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

test('TC-API-CP-006a 存档与内容包版本不一致：提示且实验正常', async ({ page }) => {
  await ready(page)
  // 建一个有动作的场景（存档记录 packVersion 1.0.0）
  const flaskUid = await callLab<string>(page, 'place', 'flask-250', 120, 180)
  await callLab(page, 'addLiquid', flaskUid, 'lb-broth', 10)
  await callLab(page, 'place', 'shaker', 620, 120)

  // 替换内容包版本（模拟部署了不同版本的包后刷新）
  await page.route('**/content/content-pack.json', async (route) => {
    const response = await route.fetch()
    const json = (await response.json()) as Record<string, unknown>
    json.packVersion = '0.9.0'
    await route.fulfill({ json })
  })
  await page.reload()
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  await expect(page.locator('.toast')).toContainText('内容包版本已变化')
  // 其余正常：场景仍在
  const instances = await callLab<{ itemId: string }[]>(page, 'instances')
  expect(instances.some((item) => item.itemId === 'flask-250')).toBe(true)
  expect(instances.some((item) => item.itemId === 'shaker')).toBe(true)
})

test('TC-API-CP-006b 内容包缺少存档引用的条目：未知实例存活，其余正常（US-57）', async ({ page }) => {
  await ready(page)
  const flaskUid = await callLab<string>(page, 'place', 'flask-250', 120, 180)
  await callLab(page, 'addLiquid', flaskUid, 'lb-broth', 10)
  await callLab(page, 'place', 'shaker', 620, 120)

  // 替换内容包：删除 flask-250 条目（模拟包升级后旧条目缺失）
  await page.route('**/content/content-pack.json', async (route) => {
    const response = await route.fetch()
    const json = (await response.json()) as { containers: { id: string }[] }
    json.containers = json.containers.filter((item) => item.id !== 'flask-250')
    await route.fulfill({ json })
  })
  await page.reload()
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  // US-57 / BR-21：缺定义的 PLACE 建「未知」实例而非标失效；摇床正常；不白屏
  const timeline = await callLab<{ label: string; invalid: boolean }[]>(page, 'timeline')
  const flaskPlace = timeline.find((step) => step.label.includes('flask-250'))
  expect(flaskPlace?.invalid).toBe(false)
  const shakerPlace = timeline.find((step) => step.label.includes('摇床'))
  expect(shakerPlace?.invalid).toBe(false)
  const instances = await callLab<{ itemId: string }[]>(page, 'instances')
  expect(instances.some((item) => item.itemId === 'flask-250')).toBe(true)
  await expect(page.locator('.toast, .replay-banner')).toHaveCount(0)
})

test('全局配置非法：提示并使用默认值（BR-20 config）', async ({ page }) => {
  await page.route('**/config/app.json', async (route) => {
    await route.fulfill({ json: { formatVersion: 1, constraintMode: 'banana', overflowPolicy: 'partial' } })
  })
  await ready(page)
  await expect(page.locator('.toast')).toContainText('constraintMode')
  await expect(page.locator('.toast')).toContainText('默认值')
})
