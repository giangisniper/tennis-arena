import { expect, test } from '@playwright/test'

/**
 * Browsers without WebGL 2 (hardware acceleration off, blocked, very old) must get a working page,
 * not an empty canvas. `--disable-3d-apis` makes this Chromium offer no WebGL at all.
 */
test.use({
  launchOptions: {
    executablePath: process.env['PW_CHROMIUM_PATH'] || undefined,
    args: ['--no-sandbox', '--disable-3d-apis', '--disable-gpu'],
  },
})

test('shows the 2D information view and still resolves seats by code', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('alert').filter({ hasText: 'The 3D arena is not available' }),
  ).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(0)
  const zones = page.getByRole('region', { name: 'Seats by zone' })
  await expect(zones).toContainText('Lower bowl')
  await expect(zones).toContainText('11,588')
  await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Selected seat' })).toContainText('AAS-L19-B-10')
  // The safeguards are unchanged without WebGL.
  await expect(page.getByRole('note')).toContainText('Unofficial concept')
  await expect(page.getByLabel('Build status')).toContainText('Disabled')
})
