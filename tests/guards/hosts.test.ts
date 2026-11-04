import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  defaultHostScanTargets,
  findForbiddenHosts,
  scanForHosts,
} from '../../scripts/guards/hosts.ts'
import { makeTempProject, repoRoot, type TempProject } from '../helpers/tmp.ts'

let project: TempProject | undefined
afterEach(() => project?.cleanup())

describe('guard: forbidden hosts', () => {
  it.each([
    'https://js.stripe.com/v3/',
    'fetch("https://api.stripe.com/v1/charges")',
    "src='https://www.paypal.com/sdk/js'",
    'https://www.google-analytics.com/collect',
    'https://www.googletagmanager.com/gtm.js',
    '@import url(https://fonts.googleapis.com/css2?family=Inter)',
    'https://graph.instagram.com/me',
    'https://open.tiktokapis.com/v2/',
    'https://ko-fi.com/someone',
    'https://api.openai.com/v1',
  ])('flags %s', (text) => {
    expect(findForbiddenHosts(text, 'x.ts').length).toBeGreaterThan(0)
  })

  it.each([
    'https://example.com/path',
    'https://nextjs.org/docs',
    'const x = "notstripe.com"',
    'https://github.com/org/repo',
    'plain text with no hosts',
  ])('ignores %s', (text) => {
    expect(findForbiddenHosts(text, 'x.ts')).toEqual([])
  })

  it('scans files recursively, skips node_modules and tolerates missing targets', async () => {
    project = makeTempProject({
      'src/clean.ts': 'export const ok = 1',
      'src/deep/bad.ts': 'const u = "https://checkout.paddle.com/pay"',
      'node_modules/pkg/index.js': 'https://js.stripe.com/v3',
      'public/logo.png': 'js.stripe.com in a binary-ish file is ignored by extension',
    })
    const violations = await scanForHosts(
      [
        path.join(project.dir, 'src'),
        path.join(project.dir, 'public'),
        path.join(project.dir, 'does-not-exist'),
      ],
      project.dir,
    )
    expect(violations).toHaveLength(1)
    expect(violations[0]?.location).toBe(path.join('src', 'deep', 'bad.ts'))
  })

  it('passes on the real source tree', async () => {
    expect(await scanForHosts(defaultHostScanTargets(repoRoot), repoRoot)).toEqual([])
  })
})
