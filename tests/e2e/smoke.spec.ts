import { expect, test } from '@playwright/test'

test('home page renders the unofficial, commerce-disabled foundation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'COURT CROWD' })).toBeVisible()
  await expect(page.getByRole('note')).toContainText('Unofficial concept')
  await expect(page.getByRole('note')).toContainText('No prizes, seats or rewards are offered')
  await expect(page.getByLabel('Build status')).toContainText('Disabled')
})

test('the page makes no third-party network requests', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://127.0.0.1:4173').origin
  const external: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.protocol.startsWith('http') && url.origin !== origin) external.push(request.url())
  })
  await page.goto('/', { waitUntil: 'networkidle' })
  expect(external).toEqual([])
})

test('the private build is not indexable', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
})

test('there is no payment, donation or store UI', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('button')).toHaveCount(0)
  await expect(
    page.getByRole('link', { name: /donate|support|buy|checkout|subscribe|premium|store|shop/i }),
  ).toHaveCount(0)
  await expect(page.locator('form, input, iframe')).toHaveCount(0)
})
