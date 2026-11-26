import { expect, test } from '@playwright/test'

test('主界面可以打开', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await expect(page.getByText('器材库')).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('smoke.png') })
})
