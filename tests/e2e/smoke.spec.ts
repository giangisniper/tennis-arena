import { expect, test } from '@playwright/test'

/**
 * Foundation guarantees that must survive every milestone. M2 turned the placeholder page into the
 * interactive stadium, so the "no buttons, no forms" assertion of M0 was replaced by a precise one:
 * the page may have viewing controls and one seat-code lookup, but nothing that sells, collects
 * payment or credentials, or leaves the origin.
 */
test('home page shows the stadium experience with the unofficial, commerce-disabled notices', async ({
  page,
}) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'COURT CROWD' })).toBeVisible()
  await expect(page.getByRole('note')).toContainText('Unofficial concept')
  await expect(page.getByRole('note')).toContainText('No prizes, seats or rewards are offered')
  await expect(page.getByLabel('Build status')).toContainText('Disabled')
  await expect(page.getByText('DEMO DATA', { exact: true }).first()).toBeVisible()
  await expect(page.locator('canvas')).toBeVisible()
})

test('the page makes no third-party network requests, including while using the arena', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin
  const external: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.origin !== origin) external.push(request.url())
  })
  await page.goto('/?diag=1', { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__courtCrowd?.diagnostics().drawCalls)
  await page.getByRole('button', { name: 'Tier', exact: true }).click()
  await page.getByRole('button', { name: 'Overview' }).click()
  await page.getByRole('textbox', { name: 'Go to a seat by code' }).fill('AAS-L19-B-10')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await page.waitForTimeout(1500)
  expect(external).toEqual([])
})

test('the private build is not indexable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})

test('there is no payment, donation, store or sign-in UI', async ({ page }) => {
  await page.goto('/')
  const commerce =
    /donate|support us|buy|checkout|subscribe|purchase|store|shop|cart|upgrade|pay\b|tip jar/i
  await expect(page.getByRole('link', { name: commerce })).toHaveCount(0)
  await expect(page.getByRole('button', { name: commerce })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: /sign in|log in|login|sign up|connect (instagram|tiktok)/i }),
  ).toHaveCount(0)
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(
    page.locator(
      'input[type="email"], input[type="password"], input[type="tel"], input[autocomplete^="cc-"]',
    ),
  ).toHaveCount(0)
  // The only free-text field is the seat-code lookup.
  const fields = page.locator('input:not([type="hidden"]), textarea')
  for (const field of await fields.all()) {
    await expect(field).toHaveAttribute('placeholder', 'AAS-L19-B-10')
  }
})
