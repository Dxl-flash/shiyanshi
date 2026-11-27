import { expect, test } from '@playwright/test'

test.use({ video: 'on' })
test.setTimeout(60_000)

interface LabTestApi {
  place: (itemId: string, x: number, y: number) => string
  addLiquid: (targetUid: string, reagentId: string, ml: number) => unknown
  loadDevice: (deviceUid: string, containerUid: string, slotId: string) => unknown
  startDevice: (uid: string) => unknown
}

/** TC-PERF-001：50 实例 + 1 台运行设备，渲染每帧耗时 ≤16 ms。 */
test('TC-PERF-001 50 实例 + 运行设备帧耗时', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await expect(page.getByText('虚拟生物实验台')).toBeVisible()
  await page.waitForFunction(() => Boolean((window as unknown as { __labTest?: unknown }).__labTest))

  const metrics = await page.evaluate(async () => {
    const api = (window as unknown as { __labTest: LabTestApi }).__labTest
    // 50 个实例：摇瓶/离心管/培养皿/试剂瓶混布
    const kinds = ['flask-250', 'flask-125', 'tube-15', 'dish-90', 'lb-broth']
    for (let i = 0; i < 50; i += 1) {
      const itemId = kinds[i % kinds.length]
      const uid = api.place(itemId, 60 + (i % 10) * 95, 60 + Math.floor(i / 10) * 130)
      if (itemId.startsWith('flask') || itemId === 'tube-15') {
        api.addLiquid(uid, 'lb-broth', 20)
      }
    }
    // 1 台运行中的摇床
    const shakerUid = api.place('shaker', 620, 480)
    const loaded = api.place('flask-125', 760, 480)
    api.loadDevice(shakerUid, loaded, '1')
    api.startDevice(shakerUid)

    // 采样 5 秒渲染耗时（window.__frameTimes 由 LabCanvas 填充）
    const frames: number[] = []
    ;(window as unknown as { __frameTimes: number[] }).__frameTimes = frames
    await new Promise((resolve) => setTimeout(resolve, 5000))
    ;(window as unknown as { __frameTimes?: number[] }).__frameTimes = undefined

    const sorted = [...frames].sort((a, b) => a - b)
    const avg = frames.reduce((sum, value) => sum + value, 0) / Math.max(1, frames.length)
    const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0
    const max = sorted[sorted.length - 1] ?? 0
    return { count: frames.length, avg, p95, max }
  })

  console.log(`TC-PERF-001 frames=${metrics.count} avg=${metrics.avg.toFixed(2)}ms p95=${metrics.p95.toFixed(2)}ms max=${metrics.max.toFixed(2)}ms`)
  await test.info().attach('perf', {
    body: JSON.stringify(metrics, null, 2),
    contentType: 'application/json',
  })

  expect(metrics.count).toBeGreaterThan(100)
  expect(metrics.p95).toBeLessThanOrEqual(16)
  expect(metrics.avg).toBeLessThanOrEqual(16)
})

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
