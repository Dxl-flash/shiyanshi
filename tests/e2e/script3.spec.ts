import { expect, test, type Page } from '@playwright/test'

/** TC-E2E-003 剧本三：自定义试剂与删除步骤（spec 8.8）。 */

interface LabApi {
  place: (id: string, x: number, y: number) => string
  addLiquid: (uid: string, reagentId: string, ml: number) => unknown
  move: (uid: string, x: number, y: number) => unknown
  actions: () => { id: string; type: string; targetUid?: string; deleted?: boolean }[]
  timeline: () => { step: number; actionId: string | null; label: string; deleted: boolean }[]
  instances: () => { itemId: string; uid: string; contents?: { reagentId: string }[] }[]
  deleteStep: (id: string) => void
  exportJson: () => string
  importJson: (raw: unknown) => { ok: boolean; message?: string }
  clearAll: () => void
  saveReagent: (input: {
    name: string; color: string
    appearance: 'clear' | 'slightlyTurbid' | 'turbid' | 'viscous'
    bottleVolumeUl: number
  }) => { ok: boolean; message: string }
  customReagents: () => { id: string; name: string }[]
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

test('TC-E2E-003 剧本三：自定义试剂、删移动步、导出清空导入后一致', async ({ page }) => {
  await ready(page)

  // 1. 新建名为「诱导剂」的绿色试剂
  const saved = await callLab<{ ok: boolean; message: string }>(page, 'saveReagent', {
    name: '诱导剂',
    color: '#3DBB72',
    appearance: 'clear' as const,
    bottleVolumeUl: 500_000,
  })
  expect(saved.ok).toBe(true)
  const customs = await callLab<{ id: string; name: string }[]>(page, 'customReagents')
  const reagent = customs.find((item) => item.name === '诱导剂')
  expect(reagent).toBeDefined()

  // 2. 放摇瓶并加入诱导剂
  const flask = await callLab<string>(page, 'place', 'flask-250', 200, 200)
  expect(flask).toBeTruthy()
  const added = await callLab<{ ok: boolean; message?: string }>(
    page, 'addLiquid', flask, reagent!.id, 20,
  )
  expect(added.ok).toBe(true)

  // 3. 误操作移动了摇瓶 → 记录 MOVE
  await callLab(page, 'move', flask, 320, 260)
  const beforeDelete = await callLab<{ id: string; type: string; targetUid?: string }[]>(page, 'actions')
  const move = beforeDelete.find((a) => a.type === 'MOVE' && a.targetUid === flask)
  expect(move).toBeDefined()

  // 4. 在时间线删除这一步
  const timelineBefore = await callLab<{ actionId: string | null; deleted: boolean; label: string }[]>(
    page, 'timeline',
  )
  const moveStep = timelineBefore.find((s) => s.actionId === move!.id)
  expect(moveStep).toBeDefined()
  expect(moveStep!.deleted).toBe(false)
  await callLab(page, 'deleteStep', move!.id)
  const timelineAfter = await callLab<{ actionId: string | null; deleted: boolean }[]>(
    page, 'timeline',
  )
  expect(timelineAfter.find((s) => s.actionId === move!.id)?.deleted).toBe(true)

  // 5. 导出方案
  const exported = await callLab<string>(page, 'exportJson')
  const parsed = JSON.parse(exported) as {
    formatVersion: number
    customReagents: { name: string }[]
    actions: { type: string; deleted?: boolean }[]
  }
  expect(parsed.formatVersion).toBe(2)
  expect(parsed.customReagents.some((r) => r.name === '诱导剂')).toBe(true)
  expect(parsed.actions.some((a) => a.type === 'MOVE' && a.deleted)).toBe(true)

  // 6. 清空 → 导入
  await callLab(page, 'clearAll')
  const afterClear = await callLab<{ itemId: string }[]>(page, 'instances')
  expect(afterClear).toHaveLength(0)
  const imported = await callLab<{ ok: boolean; message?: string }>(page, 'importJson', JSON.parse(exported))
  expect(imported.ok).toBe(true)

  // 7. 确认试剂、台面、时间线一致
  const customsAfter = await callLab<{ name: string }[]>(page, 'customReagents')
  expect(customsAfter.some((r) => r.name === '诱导剂')).toBe(true)
  const instances = await callLab<{ itemId: string; contents?: { reagentId: string }[] }[]>(
    page, 'instances',
  )
  expect(instances.some((i) => i.itemId === 'flask-250')).toBe(true)
  const timeline = await callLab<{ label: string; deleted: boolean }[]>(page, 'timeline')
  expect(timeline.some((s) => s.deleted)).toBe(true)
  expect(timeline.length).toBeGreaterThanOrEqual(4)
})
