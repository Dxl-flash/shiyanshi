import { expect, test, type Page } from '@playwright/test'

/** TC-VIDEO-001/002/005 + TC-PERF-003：录制入口、字幕覆盖、空时间线、悬停反馈。 */

interface LabApi {
  place: (id: string, x: number, y: number) => string
  addLiquid: (uid: string, reagentId: string, ml: number) => unknown
  actions: () => { id: string; type: string; deleted?: boolean }[]
  timeline: () => { step: number; actionId: string | null; label: string; deleted: boolean }[]
  setCaption: (id: string, text: string) => void
  captions: () => Record<string, string>
  deleteStep: (id: string) => void
  exportJson: () => string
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

test('TC-VIDEO-005 空时间线：提示先做几步实验，不生成文件', async ({ page }) => {
  await ready(page)
  const downloads: string[] = []
  page.on('download', (d) => downloads.push(d.suggestedFilename()))
  await page.getByRole('button', { name: '录制教学视频' }).click()
  await expect(page.getByText('先做几步实验才能录制')).toBeVisible()
  const startBtn = page.getByRole('button', { name: /开始录制并导出/ })
  await expect(startBtn).toBeDisabled()
  expect(downloads).toHaveLength(0)
  await page.getByRole('button', { name: '取消' }).click()
})

test('TC-VIDEO-001/002 已删除不录 + 字幕覆盖写入存档且时间线不变', async ({ page }) => {
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 10)
  await callLab(page, 'place', 'flask-125', 500, 220)

  const actions = await callLab<{ id: string; type: string; deleted?: boolean }[]>(page, 'actions')
  expect(actions.length).toBe(3)
  const last = actions[2]
  await callLab(page, 'deleteStep', last.id)

  const afterDelete = await callLab<{ id: string; deleted?: boolean }[]>(page, 'actions')
  expect(afterDelete[2].deleted).toBe(true)

  const timeline = await callLab<{ actionId: string | null; deleted: boolean; label: string; step: number }[]>(
    page, 'timeline',
  )
  const live = timeline.filter((s) => s.actionId && !s.deleted)
  expect(live).toHaveLength(2)
  expect(timeline.find((s) => s.actionId === last.id)?.deleted).toBe(true)

  // 字幕覆盖：改第 2 步字幕
  const second = timeline.find((s) => s.step === 2 && s.actionId && !s.deleted)
  expect(second).toBeDefined()
  const originalLabel = second!.label
  await callLab(page, 'setCaption', second!.actionId!, '加入转染试剂')
  const captions = await callLab<Record<string, string>>(page, 'captions')
  expect(captions[second!.actionId!]).toBe('加入转染试剂')

  // 时间线记录不变
  const timeline2 = await callLab<{ step: number; label: string }[]>(page, 'timeline')
  expect(timeline2.find((s) => s.step === 2)?.label).toBe(originalLabel)

  // 存档里带 captionOverrides
  const exported = await callLab<string>(page, 'exportJson')
  const parsed = JSON.parse(exported) as { captionOverrides: Record<string, string> }
  expect(parsed.captionOverrides[second!.actionId!]).toBe('加入转染试剂')

  // 清空字幕回退默认
  await callLab(page, 'setCaption', second!.actionId!, '')
  const captions2 = await callLab<Record<string, string>>(page, 'captions')
  expect(captions2[second!.actionId!]).toBeUndefined()
})

test('录制弹窗含每步停留选项（D-39 默认 2 秒）', async ({ page }) => {
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 5)
  await page.getByRole('button', { name: '录制教学视频' }).click()
  const dwell = page.getByLabel('每步停留秒数')
  await expect(dwell).toBeVisible()
  await expect(dwell).toHaveValue('2')
  await expect(page.getByRole('option', { name: /2 秒（默认）/ })).toBeAttached()
})

test('TC-V11-REC 录制范围：起点与排除只影响导出（US-59）', async ({ page }) => {
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 5)
  await callLab(page, 'place', 'flask-125', 500, 220)
  await callLab(page, 'place', 'flask-125', 620, 220)

  const before = await callLab<{ id: string; deleted?: boolean }[]>(page, 'actions')
  expect(before).toHaveLength(4)

  await page.getByRole('button', { name: '录制教学视频' }).click()
  await page.getByRole('radio', { name: /自定义/ }).check()
  await expect(page.getByLabel('起始步')).toBeVisible()
  await page.getByLabel('起始步').fill('2')
  // 排除第 3 步
  await page.getByLabel('排除第3步').check()

  // 关闭弹窗（不真正导出）：时间线不变
  await page.getByRole('button', { name: '取消' }).click()
  const after = await callLab<{ id: string; deleted?: boolean }[]>(page, 'actions')
  expect(after).toHaveLength(4)
  expect(after.every((a) => !a.deleted)).toBe(true)
  expect(after.map((a) => a.id)).toEqual(before.map((a) => a.id))
})

test('TC-V11-REC-003 每步停留默认来自 config holdSec（US-64）', async ({ page }) => {
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 5)
  await page.getByRole('button', { name: '录制教学视频' }).click()
  // 默认 app.json holdSec=2 → 弹窗初值 2
  await expect(page.getByLabel('每步停留秒数')).toHaveValue('2')
  await expect(page.getByText(/默认取 config 的 holdSec/)).toBeVisible()
})

test('TC-PERF-003 悬停步骤菜单反馈 <100 ms', async ({ page }) => {
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 5)
  await callLab(page, 'place', 'flask-125', 500, 220)

  // 页内测量：mouseenter → 菜单出现在 DOM 的耗时（不含 Playwright 动作开销）
  const ms = await page.evaluate(() => new Promise<number>((resolve) => {
    const chips = document.querySelectorAll('.step-chip')
    const el = chips[1]
    if (!el) { resolve(9999); return }
    const t0 = performance.now()
    let done = false
    const finish = (value: number) => {
      if (done) return
      done = true
      observer.disconnect()
      window.clearTimeout(timer)
      resolve(value)
    }
    const observer = new MutationObserver(() => {
      if (document.querySelector('.step-menu-fixed')) finish(performance.now() - t0)
    })
    observer.observe(document.body, { childList: true, subtree: true })
    const timer = window.setTimeout(() => finish(9999), 400)
    // React 17+ 从 root 监听 mouseover：派发冒泡的 mouseover/mouseenter
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: document.body }))
    el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }))
  }))
  console.log(`TC-PERF-003 mouseenter→menu = ${ms.toFixed(1)}ms`)
  expect(ms).toBeLessThan(100)

  // 菜单确实可见（真实指针路径兜底）
  const chip = page.locator('.step-chip').nth(1)
  await chip.hover()
  await expect(page.locator('.step-menu-fixed')).toBeVisible()
})

test('TC-VIDEO-004 Chrome/Edge 导出得到可播放 WebM', async ({ page }) => {
  test.setTimeout(60_000)
  await ready(page)
  const flask = await callLab<string>(page, 'place', 'flask-250', 300, 220)
  await callLab(page, 'addLiquid', flask, 'lb-broth', 5)

  const downloadPromise = page.waitForEvent('download', { timeout: 45_000 })
  await page.getByRole('button', { name: '录制教学视频' }).click()
  const modal = page.locator('.modal')
  // 慢速会拖长录制：选最快 + 最短停留（弹窗内，避免和时间线同名控件冲突）
  await modal.getByLabel('回放速度').selectOption('4')
  await modal.getByLabel('每步停留秒数').selectOption('1')
  await modal.getByRole('button', { name: /开始录制并导出/ }).click()
  const download = await downloadPromise
  const name = download.suggestedFilename()
  expect(name).toMatch(/\.webm$/)
  const path = await download.path()
  expect(path).toBeTruthy()
  const { statSync } = await import('node:fs')
  expect(statSync(path!).size).toBeGreaterThan(1000)
})
