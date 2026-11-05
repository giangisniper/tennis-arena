import { expect, test, type Page } from '@playwright/test'

/**
 * The rounded-octagon CANDIDATE layout is previewable with ?layout=candidate but is never the
 * default: the approved layout stays the final configuration until the founders approve replacing it.
 */
async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?diag=1${query}`)
  await page.waitForFunction(() => (window.__courtCrowd?.diagnostics().drawCalls ?? 0) > 0, null, {
    timeout: 60_000,
  })
}

test('the default page is the approved layout and carries no candidate marking', async ({
  page,
}) => {
  await open(page, '')
  await expect(page.getByText('CANDIDATE LAYOUT (preview)')).toHaveCount(0)
  expect((await page.evaluate(() => window.__courtCrowd!.diagnostics())).scene.seats).toBe(11_588)
})

test('the candidate renders all 11,588 seats, is clearly labelled and keeps seat identities', async ({
  page,
}) => {
  await open(page, '&layout=candidate')
  await expect(page.getByText('CANDIDATE LAYOUT (preview)')).toBeVisible()
  const d = await page.evaluate(() => window.__courtCrowd!.diagnostics())
  expect(d.scene.seats).toBe(11_588)
  expect(d.scene.adPanels).toBeGreaterThanOrEqual(70)
  await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  const panel = page.getByRole('region', { name: 'Selected seat' })
  await expect(panel).toContainText('AAS-L19-B-10')
  await expect(panel).toContainText('Lower Bowl North 3')
  await expect(panel).toContainText('Front row')
  await expect(panel).toContainText('Claimed (demo)')
})

test('the candidate makes no third-party requests either', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin
  const external: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol.startsWith('http') && u.origin !== origin) external.push(r.url())
  })
  await open(page, '&layout=candidate')
  expect(external).toEqual([])
})

test.describe('court surround candidate (?surround=candidate)', () => {
  test('is off by default: no badge and the current number of advertising panels', async ({
    page,
  }) => {
    await open(page, '')
    await expect(page.getByText('COURT SURROUND CANDIDATE (preview)')).toHaveCount(0)
    expect((await page.evaluate(() => window.__courtCrowd!.diagnostics())).scene.adPanels).toBe(89)
  })

  test('is labelled, adds 20 backdrop panels and leaves every seat and interaction working', async ({
    page,
  }) => {
    await open(page, '&surround=candidate')
    await expect(page.getByText('COURT SURROUND CANDIDATE (preview)')).toBeVisible()
    const d = await page.evaluate(() => window.__courtCrowd!.diagnostics())
    expect(d.scene.seats).toBe(11_588)
    expect(d.scene.adPanels).toBe(109) // 53 LED + 36 rear + 20 backdrop
    expect(d.drawCalls).toBeLessThan(260)
    await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
    await page.getByRole('button', { name: 'Go', exact: true }).click()
    await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('AAS-L19-B-10')
    await page.getByRole('button', { name: 'Court view' }).click()
    await page.getByRole('button', { name: 'Reset view' }).click()
  })

  test('combines with the octagon layout candidate and makes no third-party requests', async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin
    const external: string[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (u.protocol.startsWith('http') && u.origin !== origin) external.push(r.url())
    })
    await open(page, '&layout=candidate&surround=candidate')
    await expect(page.getByText('COURT SURROUND CANDIDATE (preview)')).toBeVisible()
    await expect(page.getByText('CANDIDATE LAYOUT (preview)')).toBeVisible()
    expect((await page.evaluate(() => window.__courtCrowd!.diagnostics())).scene.seats).toBe(11_588)
    expect(external).toEqual([])
  })
})

test.describe('raised end-stand candidates (?stands=A|B|C)', () => {
  test('are off by default: no raised-stand badge', async ({ page }) => {
    await open(page, '')
    await expect(page.getByText(/RAISED END STANDS/)).toHaveCount(0)
  })

  for (const variant of ['A']) {
    test(`${variant}: labelled, all 11,588 seats, the seat panel and camera presets work`, async ({
      page,
    }) => {
      await open(page, `&stands=${variant}`)
      await expect(page.getByText(`RAISED END STANDS ${variant} (preview)`)).toBeVisible()
      const d = await page.evaluate(() => window.__courtCrowd!.diagnostics())
      expect(d.scene.seats).toBe(11_588)
      expect(d.scene.adPanels).toBe(99) // 53 LED + 36 rear + 10 backdrop
      expect(d.drawCalls).toBeLessThan(260)
      await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L01-A-14')
      await page.getByRole('button', { name: 'Go', exact: true }).click()
      await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText(
        'AAS-L01-A-14',
      )
      await page.getByRole('button', { name: 'Court view' }).click()
      await page.getByRole('button', { name: 'Reset view' }).click()
    })
  }

  test('combine with the octagon layout and make no third-party requests', async ({
    page,
    baseURL,
  }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin
    const external: string[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (u.protocol.startsWith('http') && u.origin !== origin) external.push(r.url())
    })
    await open(page, '&layout=candidate&stands=A')
    await expect(page.getByText('RAISED END STANDS A (preview)')).toBeVisible()
    await expect(page.getByText('CANDIDATE LAYOUT (preview)')).toBeVisible()
    expect((await page.evaluate(() => window.__courtCrowd!.diagnostics())).scene.seats).toBe(11_588)
    expect(external).toEqual([])
  })
})
