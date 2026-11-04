import { describe, expect, it } from 'vitest'
import {
  auditDependencies,
  classifyPackage,
  extractLockfilePackageNames,
  findForbiddenInLockfile,
  findForbiddenInPackageJson,
} from '../../scripts/guards/deps.ts'
import { repoRoot } from '../helpers/tmp.ts'

describe('guard: forbidden dependencies', () => {
  it.each([
    ['stripe', 'payment'],
    ['@stripe/stripe-js', 'payment'],
    ['paypal-rest-sdk', 'payment'],
    ['@paddle/paddle-js', 'payment'],
    ['@lemonsqueezy/lemonsqueezy.js', 'payment'],
    ['@vercel/analytics', 'tracking'],
    ['@sentry/nextjs', 'tracking'],
    ['posthog-js', 'tracking'],
    ['openai', 'cloud'],
    ['@aws-sdk/client-s3', 'cloud'],
    ['tiktok-api', 'social'],
  ])('rejects %s', (name, category) => {
    const result = classifyPackage(name)
    expect(result).not.toBeNull()
    expect(result).toContain(category)
  })

  it.each([
    'next',
    'react',
    'three',
    '@react-three/fiber',
    'zustand',
    'zod',
    'vitest',
    'square-root',
  ])('accepts %s', (name) => {
    expect(classifyPackage(name)).toBeNull()
  })

  it('flags a forbidden direct dependency in any bucket', () => {
    const violations = findForbiddenInPackageJson({
      dependencies: { next: '16.0.0', stripe: '^14.0.0' },
      devDependencies: { '@sentry/nextjs': '^8' },
    })
    expect(violations).toHaveLength(2)
    expect(violations.every((v) => v.guard === 'deps')).toBe(true)
  })

  it('parses the lockfile package section and flags transitive offenders', () => {
    const lock = [
      'lockfileVersion: 9.0',
      '',
      'packages:',
      '',
      "  '@stripe/stripe-js@1.2.3':",
      '    resolution: {integrity: x}',
      '',
      '  next@16.4.5:',
      '    resolution: {integrity: y}',
      '',
      'snapshots:',
      '',
      "  'paypal-rest-sdk@1.0.0': {}",
    ].join('\n')
    expect([...extractLockfilePackageNames(lock)].sort()).toEqual(['@stripe/stripe-js', 'next'])
    expect(findForbiddenInLockfile(lock)).toHaveLength(1)
  })

  it('passes on the real repository', async () => {
    expect(await auditDependencies(repoRoot)).toEqual([])
  })
})
