import { expect, test } from '@playwright/test'

/**
 * TC-INT-013 器材库：切换分类、搜索、双击、拖出；过滤正确、双击放置、拖出后库可收起。
 * HTML5 拖放在 Chromium 里用页面内 DragEvent 序列模拟（Playwright 鼠标拖拽不触发 dragstart）。
 */
test('TC-INT-013 器材库：分类过滤、搜索、双击放置、拖出、可收起', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  // ① 切换分类：设备分类只显示设备
  await page.getByRole('button', { name: '设备', exact: true }).click()
  await expect(page.locator('.item-name', { hasText: '摇床' })).toBeVisible()
  await expect(page.locator('.item-name', { hasText: 'LB培养基' })).toHaveCount(0)

  // ② 搜索过滤
  await page.getByRole('button', { name: '全部' }).click()
  await page.getByLabel('搜索器材').fill('烧杯')
  await expect(page.locator('.item-name')).toHaveCount(1)
  await expect(page.locator('.item-name')).toHaveText('烧杯')
  await page.getByLabel('搜索器材').fill('')

  // ③ 双击放置
  await page.locator('.item-name').filter({ hasText: /^烧杯$/ }).first().dblclick()
  const hasBeaker = await page.evaluate(() => (window as unknown as {
    __labTest: { instances: () => { itemId: string }[] }
  }).__labTest.instances().some((item) => item.itemId === 'beaker-250'))
  expect(hasBeaker).toBe(true)

  // ④ 拖出：卡片 → 画布（页面内合成 DragEvent）
  const droppedItemId = await page.evaluate(() => {
    const card = [...document.querySelectorAll('.item-card')].find(
      (node) => node.querySelector('.item-name')?.textContent === '培养皿',
    )
    const canvas = document.querySelector('canvas')
    if (!card || !canvas) return null
    const dataTransfer = new DataTransfer()
    card.dispatchEvent(new DragEvent('dragstart', { dataTransfer, bubbles: true }))
    canvas.dispatchEvent(new DragEvent('dragover', { dataTransfer, bubbles: true }))
    canvas.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true }))
    card.dispatchEvent(new DragEvent('dragend', { dataTransfer, bubbles: true }))
    return dataTransfer.getData('text/plain')
  })
  expect(droppedItemId).toBe('dish-90')
  const hasDish = await page.evaluate(() => (window as unknown as {
    __labTest: { instances: () => { itemId: string }[] }
  }).__labTest.instances().some((item) => item.itemId === 'dish-90'))
  expect(hasDish).toBe(true)

  // ⑤ 拖出后库可收起，再展开恢复
  await page.getByRole('button', { name: '收起器材库' }).click()
  await expect(page.locator('.library')).toHaveAttribute('data-collapsed', 'true')
  await expect(page.getByLabel('搜索器材')).toHaveCount(0)
  await page.getByRole('button', { name: '展开器材库' }).click()
  await expect(page.locator('.library')).toHaveAttribute('data-collapsed', 'false')
  await expect(page.getByLabel('搜索器材')).toBeVisible()
})
