import { expect, test, type Page } from '@playwright/test'

/**
 * TC-E2E-006（US-07）：只改配置扩展——新增一种试剂 + 一种摇瓶规格，
 * 界面自动出现且可用，全程不改代码。
 *
 * 用路由拦截向站点注入增强版内容包，等价于「替换
 * public/content/content-pack.json 后刷新」的验收操作（不改动仓库文件）。
 */

interface LabApi {
  place: (id: string, x: number, y: number) => string
  addLiquid: (uid: string, reagentId: string, ml: number) => unknown
  instances: () => { itemId: string; uid: string; volumeUl: number }[]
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

test('TC-E2E-006 只改配置：新增试剂与摇瓶规格，界面自动出现且可用', async ({ page }) => {
  // 注入「用户改过的」内容包：+NaOH 试剂、+2500 mL 摇瓶（仅数据，无代码改动）
  await page.route('**/content/content-pack.json', async (route) => {
    const response = await route.fetch()
    const json = (await response.json()) as {
      reagents: Record<string, unknown>[]
      containers: Record<string, unknown>[]
    }
    json.reagents.push({
      id: 'naoh',
      name: '氢氧化钠',
      shortName: 'NaOH',
      color: '#5fa8e0',
      appearance: 'clear',
      bottleVolumeUl: 500_000,
      source: 'builtin',
      desc: '强碱，只改配置注入的验收试剂',
    })
    json.containers.push({
      id: 'flask-2500',
      name: '2500 mL 三角摇瓶',
      shortName: '2.5L摇瓶',
      kind: 'flask',
      visual: 'flask',
      material: 'plastic',
      capacityUl: 2_500_000,
      recommendedFillRatio: [0.1, 0.2],
      defaultSealId: 'screw-cap',
      initialSealState: 'open',
      singleUse: 'none',
      stock: false,
      geometry: {
        unit: 'mm',
        segments: [
          { heightMm: 0, innerDiameterMm: 150 },
          { heightMm: 170, innerDiameterMm: 60 },
          { heightMm: 215, innerDiameterMm: 50 },
        ],
        mouth: { heightMm: 215, outerDiameterMm: 60 },
        wallThicknessMm: 1.5,
        graduationsMl: [],
        outer: { heightMm: 216, baseDiameterMm: 155, neckDiameterMm: 60 },
      },
    })
    await route.fulfill({ json })
  })

  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  // ① 界面自动出现：器材库列出新试剂与新摇瓶
  await expect(page.locator('.item-name', { hasText: 'NaOH' })).toBeVisible()
  await expect(page.locator('.item-name', { hasText: '2.5L摇瓶' })).toBeVisible()

  // ② 新试剂可用：放置出库存瓶
  const naohUid = await callLab<string>(page, 'place', 'naoh', 120, 320)
  expect(naohUid).toBeTruthy()
  let instances = await callLab<ReturnType<LabApi['instances']>>(page, 'instances')
  expect(instances.some((item) => item.itemId === 'naoh')).toBe(true)

  // ③ 新摇瓶可用：放置 + 加液，容量按新定义生效
  const flaskUid = await callLab<string>(page, 'place', 'flask-2500', 320, 300)
  expect(flaskUid).toBeTruthy()
  await callLab(page, 'addLiquid', flaskUid, 'naoh', 200)
  instances = await callLab<ReturnType<LabApi['instances']>>(page, 'instances')
  const flask = instances.find((item) => item.uid === flaskUid)!
  expect(flask.volumeUl).toBe(200_000)

  // ④ 双击放置同样可用（库交互路径）
  await page.locator('.item-name').filter({ hasText: /^2\.5L摇瓶$/ }).first().dblclick()
  instances = await callLab<ReturnType<LabApi['instances']>>(page, 'instances')
  expect(instances.filter((item) => item.itemId === 'flask-2500')).toHaveLength(2)
})
