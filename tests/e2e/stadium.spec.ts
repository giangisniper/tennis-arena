import { expect, test, type Page } from '@playwright/test'

/**
 * Behaviour of the 3D stadium in a real browser against the static export. Headless Chromium here
 * renders with software WebGL (SwiftShader), so these tests check behaviour and counters, never
 * frame rate.
 */
async function openArena(page: Page, query = ''): Promise<void> {
  await page.goto(`/?diag=1${query}`)
  await page.waitForFunction(() => (window.__courtCrowd?.diagnostics().drawCalls ?? 0) > 0, null, {
    timeout: 60_000,
  })
}

const diagnostics = (page: Page) => page.evaluate(() => window.__courtCrowd!.diagnostics())

test.describe('3D arena', () => {
  test('renders all 11,588 seats as instanced chunks, within the draw-call budget', async ({
    page,
  }) => {
    await openArena(page)
    const d = await diagnostics(page)
    expect(d.scene.seats).toBe(11_588)
    expect(d.scene.seatChunks).toBeGreaterThan(100)
    expect(d.scene.seatChunks).toBeLessThan(250)
    expect(d.scene.adPanels).toBeGreaterThanOrEqual(70) // LED modules + rear billboards
    expect(d.drawCalls).toBeGreaterThan(100)
    expect(d.drawCalls).toBeLessThan(260)
    expect(d.triangles).toBeGreaterThan(100_000)
    // One geometry and a handful of programs: seats share a single geometry and material.
    expect(d.programs).toBeLessThan(12)
  })

  test('selects a seat by code and shows its details with a fictional holder', async ({ page }) => {
    await openArena(page)
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('aas-l19-b-10')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    const panel = page.getByRole('region', { name: 'Selected seat' })
    await expect(panel).toContainText('AAS-L19-B-10')
    await expect(panel).toContainText('Lower Bowl North 3')
    await expect(panel).toContainText('Front row')
    await expect(panel).toContainText('Claimed (demo)')
    await expect(panel).toContainText(/DemoFan-\d{5} \(fictional\)/)
    await expect(panel).toContainText('DEMO DATA')
    await expect(panel).toContainText('Position in the arena')
  })

  test('rejects an unknown seat code without changing the selection', async ({ page }) => {
    await openArena(page)
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-9999')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    await expect(
      page.getByRole('alert').filter({ hasText: 'No seat with that code' }),
    ).toBeVisible()
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('Click or tap')
  })

  test('hover shows a tooltip and a real click selects the seat under the pointer', async ({
    page,
  }) => {
    await openArena(page)
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    // The camera glides to the seat; wait until it has settled on it.
    await expect
      .poll(async () => (await diagnostics(page)).camera?.distance ?? 99, { timeout: 15_000 })
      .toBeLessThan(40)
    await page.waitForTimeout(1200)
    const box = (await page.locator('canvas').boundingBox())!
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await page.mouse.move(cx - 30, cy - 30)
    await page.mouse.move(cx, cy)
    const tooltip = page.getByRole('tooltip')
    await expect(tooltip).toBeVisible()
    await expect(tooltip).toContainText('AAS-L19-B-10')
    // Select a different seat first, so the click is what makes it selected again.
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('Click or tap')
    await page.mouse.click(cx, cy)
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('AAS-L19-B-10')
  })

  test('Escape clears the selection', async ({ page }) => {
    await openArena(page)
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('AAS-L19-B-10')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('Click or tap')
  })

  test('colour mode, legend filter and roof toggle respond', async ({ page }) => {
    await openArena(page)
    const status = page.getByRole('button', { name: 'Status', exact: true })
    const tier = page.getByRole('button', { name: 'Tier', exact: true })
    await expect(status).toHaveAttribute('aria-pressed', 'true')
    await expect(tier).toHaveAttribute('aria-pressed', 'false')

    const legendTotal = async (): Promise<number> => {
      const legend = page.getByRole('region', { name: /legend and filter/ })
      const numbers = await legend.locator('button span.tabular-nums').allInnerTexts()
      return numbers.reduce((sum, text) => sum + Number(text.replace(/,/g, '')), 0)
    }
    expect(await legendTotal()).toBe(11_588)
    await expect(page.getByRole('button', { name: /Claimed \(demo\)/ })).toBeVisible()

    await tier.click()
    await expect(tier).toHaveAttribute('aria-pressed', 'true')
    expect(await legendTotal()).toBe(11_588)
    const vip = page.getByRole('button', { name: /VIP box/ })
    await expect(vip).toContainText('320')
    await expect(page.getByRole('button', { name: /Sponsor box/ })).toContainText('240')
    await vip.click()
    await expect(vip).toHaveAttribute('aria-pressed', 'true')
    await vip.click()
    await expect(vip).toHaveAttribute('aria-pressed', 'false')

    const roof = page.getByRole('button', { name: /^Roof (on|off)$/ })
    await expect(roof).toHaveText('Roof on')
    await roof.click()
    await expect(roof).toHaveText('Roof off')
    await roof.click()
    await expect(roof).toHaveText('Roof on')
  })

  test('camera presets move the camera and the limits keep it above the court', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await openArena(page)
    const settle = async () => {
      await page.waitForTimeout(1500)
      return (await diagnostics(page)).camera!
    }
    const initial = await settle()
    expect(initial.position[1]).toBeGreaterThan(20) // elevated three-quarter view

    await page.getByRole('button', { name: 'Top-down view' }).click()
    const top = await settle()
    expect(top.position[1]).toBeGreaterThan(top.distance * 0.99) // looking straight down
    expect(Math.abs(top.position[0])).toBeLessThan(2)

    await page.getByRole('button', { name: 'Court view' }).click()
    const court = await settle()
    expect(court.distance).toBeLessThan(initial.distance)

    // One real zoom click moves the camera closer...
    await page.getByRole('button', { name: 'Zoom in' }).click()
    const stepped = await settle()
    expect(stepped.distance).toBeLessThan(court.distance)

    // ...and extreme requests are clamped: the camera cannot enter the court or get lost.
    await page.evaluate(() => window.__courtCrowd!.viewport.zoomBy(0.0001))
    const near = await settle()
    expect(near.distance).toBeGreaterThanOrEqual(9)
    expect(near.position[1]).toBeGreaterThanOrEqual(2.2)
    await page.evaluate(() => window.__courtCrowd!.viewport.zoomBy(10_000))
    const far = await settle()
    expect(far.distance).toBeLessThanOrEqual(250)
    expect(far.distance).toBeGreaterThan(200)

    await page.getByRole('button', { name: 'Reset view' }).click()
    const reset = await settle()
    expect(reset.position[0]).toBeCloseTo(initial.position[0], 0)
    expect(reset.position[1]).toBeCloseTo(initial.position[1], 0)
  })

  test('mouse drag orbits the camera and the wheel zooms it', async ({ page }) => {
    test.setTimeout(120_000)
    await openArena(page)
    await page.waitForTimeout(1000)
    const before = (await diagnostics(page)).camera!
    const box = (await page.locator('canvas').boundingBox())!
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    await page.mouse.move(cx, cy)
    await page.mouse.down()
    await page.mouse.move(cx + 160, cy + 40, { steps: 3 })
    await page.mouse.up()
    await page.waitForTimeout(2500)
    const dragged = (await diagnostics(page)).camera!
    expect(dragged.position[0]).not.toBeCloseTo(before.position[0], 0)
    await page.mouse.wheel(0, -600)
    await page.waitForTimeout(2500)
    const zoomed = (await diagnostics(page)).camera!
    expect(zoomed.distance).toBeLessThan(dragged.distance)
  })

  test('a quality change rebuilds the scene and releases the old GPU resources', async ({
    page,
  }) => {
    test.setTimeout(120_000)
    await openArena(page, '&quality=low')
    const low = await diagnostics(page)
    await page.getByLabel('Quality').selectOption('high')
    await expect
      .poll(async () => (await diagnostics(page)).scene.chairTriangles, { timeout: 30_000 })
      .toBeGreaterThan(low.scene.chairTriangles)
    const high = await diagnostics(page)
    expect(high.scene.seats).toBe(11_588)
    expect(low.scene.chairTriangles).toBeLessThan(high.scene.chairTriangles)

    // Round trip back to the first preset: the renderer must hold the same number of geometries
    // as before, i.e. nothing from the discarded scenes is still alive on the GPU side.
    await page.getByLabel('Quality').selectOption('low')
    await expect
      .poll(async () => (await diagnostics(page)).scene.chairTriangles, { timeout: 30_000 })
      .toBe(low.scene.chairTriangles)
    await page.waitForFunction(() => (window.__courtCrowd?.diagnostics().drawCalls ?? 0) > 0)
    await expect
      .poll(async () => (await diagnostics(page)).geometries, { timeout: 15_000 })
      .toBe(low.geometries)
  })

  test('draws nothing while the scene is still (demand rendering)', async ({ page }) => {
    await openArena(page)
    await page.waitForTimeout(2500) // let any camera damping finish
    const before = (await diagnostics(page)).frame
    await page.waitForTimeout(3000)
    expect((await diagnostics(page)).frame).toBe(before)
  })
})

const LAYOUTS = [
  { name: 'desktop 1440', width: 1440, height: 900 },
  { name: 'laptop 1280', width: 1280, height: 800 },
  { name: 'tablet 820', width: 820, height: 1180 },
  { name: 'phone 390', width: 390, height: 844 },
] as const

test.describe('responsive layout', () => {
  for (const layout of LAYOUTS) {
    test(`${layout.name}: no page overflow, readable HUD that does not cover itself`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: layout.width, height: layout.height })
      await openArena(page)
      const overflow = await page.evaluate(() => ({
        x: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }))
      expect(overflow.x).toBeLessThanOrEqual(0)

      // The arena viewport is a usable size.
      const canvas = (await page.locator('canvas').boundingBox())!
      expect(canvas.width).toBeGreaterThan(Math.min(layout.width * 0.6, 340))
      expect(canvas.height).toBeGreaterThan(280)

      // Every visible HUD button is reachable: the element at its centre is the button itself.
      const hud = page.getByRole('main').getByRole('button')
      const count = await hud.count()
      expect(count).toBeGreaterThan(10)
      for (let i = 0; i < count; i++) {
        const button = hud.nth(i)
        if (!(await button.isVisible())) continue
        await button.scrollIntoViewIfNeeded()
        const covered = await button.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return !(top === el || el.contains(top))
        })
        const label = (await button.innerText()) || (await button.getAttribute('aria-label'))
        expect(covered, `button "${label}" is covered by another element`).toBe(false)
      }

      // Touch targets and text stay legible.
      const small = await page
        .getByRole('main')
        .getByRole('button')
        .evaluateAll(
          (els) =>
            els
              .filter((el) => el.getBoundingClientRect().width > 0)
              .filter((el) => {
                const r = el.getBoundingClientRect()
                return r.height < 32
              }).length,
        )
      expect(small).toBe(0)

      await expect(page.getByRole('note')).toBeVisible()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    })
  }

  test('phone: a selected seat opens a bottom sheet that does not hide the controls', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openArena(page)
    await page.getByText('Find a seat by code').click()
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    const sheet = page.getByRole('region', { name: 'Selected seat' })
    await expect(sheet).toBeVisible()
    await expect(sheet).toContainText('AAS-L19-B-10')
    const canvas = (await page.locator('canvas').boundingBox())!
    const sheetBox = (await sheet.boundingBox())!
    expect(sheetBox.y).toBeGreaterThanOrEqual(canvas.y) // inside the arena viewport
    expect(sheetBox.y + sheetBox.height).toBeLessThanOrEqual(canvas.y + canvas.height + 1)
    // The camera controls below the arena remain usable while the sheet is open.
    await expect(page.getByRole('button', { name: 'Reset view' })).toBeVisible()
    await page.getByRole('button', { name: 'Clear selection' }).click()
    await expect(sheet).toBeHidden()
  })
})
