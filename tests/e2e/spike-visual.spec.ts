import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const outputDir = 'spikes/render/screenshots'
mkdirSync(outputDir, { recursive: true })

const scenes = [
  { name: 'v01-empty-250', query: 'ui=0&animate=0&volume=0&compare=0&reagent=lb-broth' },
  { name: 'v02-half-250', query: 'ui=0&animate=0&volume=125&compare=0&reagent=lb-broth' },
  { name: 'v03-shaking-250', query: 'ui=0&animate=0&volume=150&compare=0&shake=1&reagent=lb-broth' },
  { name: 'v04-sealed-250', query: 'ui=0&animate=0&volume=125&compare=0&sealed=1' },
  { name: 'v08-colorless-water', query: 'ui=0&animate=0&volume=125&compare=0&reagent=water' },
  { name: 'v09-proportion', query: 'ui=0&animate=0&volume=0&compare=1' },
  { name: 'ui-overview', query: 'ui=1&animate=0&volume=125&compare=1&reagent=lb-broth' },
]

for (const scene of scenes) {
  test(`2.5D 摇瓶 ${scene.name} @visual`, async ({ page }) => {
    await page.goto(`/spikes/render/index.html?${scene.query}`)
    await page.waitForFunction('window.__spikeReady === true')
    await page.screenshot({ path: `${outputDir}/${scene.name}.png` })
  })
}

test('一次拖动只记一条，撤销回到起点', async ({ page }) => {
  await page.goto('/spikes/render/index.html?ui=1&animate=0&volume=125&compare=0')
  await page.waitForFunction('window.__spikeReady === true')

  await expect(page.locator('#history')).toHaveText('拖动记录：0 条')

  await page.mouse.move(672, 600)
  await page.mouse.down()
  await page.mouse.move(772, 600, { steps: 8 })
  await page.mouse.move(872, 600, { steps: 8 })
  await page.mouse.up()

  await expect(page.locator('#history')).toHaveText('拖动记录：1 条')

  await page.getByRole('button', { name: '撤销' }).click()
  await expect(page.locator('#history')).toHaveText('拖动记录：0 条')
})
