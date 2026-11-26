import { expect, test } from '@playwright/test'

test.use({ video: 'on' })
test.setTimeout(60_000)

test('第 1 步 S1-06：新渲染器帧率与 10 次交互录屏', async ({ page }) => {
  await page.goto('/spikes/render/index.html?ui=1&animate=1&volume=125&compare=1&shake=1')
  await page.waitForFunction('window.__spikeReady === true')

  const metrics = await page.evaluate(
    () =>
      new Promise<{ fps: number; p95Ms: number; frames: number }>((resolve) => {
        const deltas: number[] = []
        let previous = performance.now()
        const start = previous
        const tick = (now: number) => {
          deltas.push(now - previous)
          previous = now
          if (now - start >= 3000) {
            const sorted = [...deltas].sort((a, b) => a - b)
            const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
            resolve({
              fps: (deltas.length * 1000) / (now - start),
              p95Ms: p95,
              frames: deltas.length,
            })
          } else {
            requestAnimationFrame(tick)
          }
        }
        requestAnimationFrame(tick)
      }),
  )

  console.log(`S1-06 FPS: ${metrics.fps.toFixed(1)}, p95: ${metrics.p95Ms.toFixed(1)} ms, frames: ${metrics.frames}`)
  await test.info().attach('fps', {
    body: JSON.stringify(metrics, null, 2),
    contentType: 'application/json',
  })

  const setVolume = async (value: number) => {
    await page.locator('#volume').evaluate((element, nextValue) => {
      const input = element as HTMLInputElement
      input.value = String(nextValue)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    }, value)
  }

  for (const value of [100, 150, 80, 200, 125]) {
    await setVolume(value)
  }

  await page.locator('#shake').click()
  await page.locator('#seal').click()
  await page.locator('#compare').click()

  await page.mouse.move(672, 600)
  await page.mouse.down()
  await page.mouse.move(712, 600, { steps: 8 })
  await page.mouse.up()

  await page.mouse.move(712, 600)
  await page.mouse.down()
  await page.mouse.move(752, 600, { steps: 8 })
  await page.mouse.up()

  await expect(page.locator('#history')).toHaveText('拖动记录：2 条')
  await page.screenshot({ path: 'spikes/render/screenshots/s1-06-after-10-actions.png' })

  expect(metrics.fps).toBeGreaterThan(30)
})
