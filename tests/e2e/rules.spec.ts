import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

/**
 * TC-E2E-004（剧本四：假想规则，spec 8.8 / 8.7）：
 * 注入两条假想规则 → 甲加入含乙摇瓶，变色出现在这一步 →
 * 再加入丙，画面不变 + 文字提示 + 时间线标注 →
 * 删除前一步（加乙），变色消失（重放推导）。
 *
 * 规则经路由注入，不改动 public/rules/rules.json（保持空规则集）。
 */

const here = dirname(fileURLToPath(import.meta.url))
const demoRules = JSON.parse(readFileSync(join(here, '../fixtures/rules-demo.json'), 'utf8')) as Record<string, unknown>

interface LabApi {
  place: (id: string, x: number, y: number) => string
  addLiquid: (uid: string, reagentId: string, ml: number) => { ok: boolean; message?: string }
  timeline: () => { step: number; actionId: string | null; matchedRuleIds: string[]; matchedRuleNames: string[]; label: string }[]
  actions: () => { id: string; type: string; payload?: Record<string, unknown>; matchedRuleIds: string[] }[]
  colorOf: (uid: string) => { color: string; progress: number } | null
  textOf: (uid: string) => { text: string; progress: number } | null
  deleteStep: (id: string) => void
  restoreStep: (id: string) => void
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

test('TC-E2E-004 剧本四：变色在操作步出现；无变化+提示；删除前一步变色消失', async ({ page }) => {
  await page.route('**/rules/rules.json', (route) => route.fulfill({ json: demoRules }))
  await page.goto('/')
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  // 搭景：摇瓶 + 含乙（lb-broth）
  const flask = await callLab<string>(page, 'place', 'flask-250', 160, 160)
  expect(flask).toBeTruthy()
  const addB = await callLab<{ ok: boolean }>(page, 'addLiquid', flask, 'lb-broth', 10)
  expect(addB.ok).toBe(true)

  // 甲（ampicillin）加入含乙摇瓶 → 变色出现在这一步
  const addA = await callLab<{ ok: boolean }>(page, 'addLiquid', flask, 'ampicillin', 1)
  expect(addA.ok).toBe(true)
  const colorAfterA = await callLab<{ color: string } | null>(page, 'colorOf', flask)
  expect(colorAfterA).not.toBeNull()
  expect(colorAfterA!.color).toBe('#d64545')

  const timeline1 = await callLab<ReturnType<LabApi['timeline']>>(page, 'timeline')
  const last1 = timeline1[timeline1.length - 1]
  expect(last1.matchedRuleIds).toContain('demo-a-into-b')
  expect(last1.matchedRuleNames).toContain('甲加入含乙的液体')

  // 丙（water）加入 → noChange + 文字提示 + 时间线标注
  const addC = await callLab<{ ok: boolean }>(page, 'addLiquid', flask, 'water', 1)
  expect(addC.ok).toBe(true)
  const textAfterC = await callLab<{ text: string } | null>(page, 'textOf', flask)
  expect(textAfterC).not.toBeNull()
  expect(textAfterC!.text).toBe('加入蒸馏水')

  const timeline2 = await callLab<ReturnType<LabApi['timeline']>>(page, 'timeline')
  const last2 = timeline2[timeline2.length - 1]
  expect(last2.matchedRuleIds).toContain('demo-water-note')

  // 变色仍在（colorChange durationSec=0 持续，直到条件消失）
  const colorStill = await callLab<{ color: string } | null>(page, 'colorOf', flask)
  expect(colorStill).not.toBeNull()

  // 删除前一步（加乙）→ 条件不再满足 → 重放后变色消失
  const actions = await callLab<ReturnType<LabApi['actions']>>(page, 'actions')
  const stepB = actions.find((a) => a.type === 'ADD_LIQUID' && a.payload?.reagentId === 'lb-broth')
  expect(stepB).toBeDefined()
  await callLab(page, 'deleteStep', stepB!.id)

  const colorAfterDelete = await callLab<{ color: string } | null>(page, 'colorOf', flask)
  expect(colorAfterDelete).toBeNull()

  const timeline3 = await callLab<ReturnType<LabApi['timeline']>>(page, 'timeline')
  const last3 = timeline3[timeline3.length - 1]
  expect(last3.matchedRuleIds).not.toContain('demo-a-into-b')

  // 恢复后变色回来（重放一致）
  await callLab(page, 'restoreStep', stepB!.id)
  const colorAfterRestore = await callLab<{ color: string } | null>(page, 'colorOf', flask)
  expect(colorAfterRestore).not.toBeNull()
  expect(colorAfterRestore!.color).toBe('#d64545')
})

test('TC-V11-RULE 规则界面：打开、新建保存到本地、列表出现（US-55）', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  await page.getByRole('button', { name: '规则', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '反应规则' })).toBeVisible()
  await expect(page.getByText(/来源：/)).toBeVisible()

  await page.getByRole('button', { name: '＋ 新建规则' }).click()
  await page.getByLabel('名称').fill('界面规则测试')

  // 加入物：恰好只有这一种试剂（默认模式）→ 搜索 id 回车选择
  const addedInput = page.getByLabel('加入的试剂，搜索')
  await addedInput.fill('lb-broth')
  await addedInput.press('Enter')

  // 目标：操作前已含（全部）
  const targetInput = page.getByLabel('操作前目标已含，搜索')
  await targetInput.fill('pbs')
  await targetInput.press('Enter')
  await expect(page.getByRole('status')).toContainText('操作前已含 PBS 缓冲液（pbs）')

  await page.getByRole('button', { name: '保存' }).click()

  await expect(page.getByText('界面规则测试')).toBeVisible()
  await expect(page.getByText(/已保存/)).toBeVisible()
  // 来源变为本地
  await expect(page.getByText(/来源：本地已修改/)).toBeVisible()

  // 本地键存在
  const hasLocal = await page.evaluate(() => localStorage.getItem('biolab-rules-user-v1') !== null)
  expect(hasLocal).toBe(true)

  // 恢复默认
  await page.getByRole('button', { name: '恢复默认' }).click()
  await expect(page.getByText(/已恢复|恢复失败/)).toBeVisible()
  const afterRestore = await page.evaluate(() => localStorage.getItem('biolab-rules-user-v1'))
  expect(afterRestore).toBeNull()
})
