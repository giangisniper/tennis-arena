import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Violation } from './types.ts'

/**
 * Forbidden-dependency guard (ADR 0005, ADR 0006).
 *
 * M0 forbids any package that would connect the project to a payment service, a tracking or
 * analytics service, a paid cloud/AI API, or a social-platform SDK. Direct dependencies AND the
 * full lockfile (transitive) are checked.
 *
 * To permit a package later, change this list in the same reviewed change that adds it, citing
 * the founder authorization.
 */
interface Rule {
  readonly category: string
  readonly pattern: RegExp
}

export const FORBIDDEN_PACKAGE_RULES: readonly Rule[] = [
  {
    category: 'payment',
    pattern:
      /^(stripe|@stripe\/.+|paypal.*|@paypal\/.+|braintree.*|@braintree\/.+|adyen.*|@adyen\/.+|mollie.*|@mollie\/.+|paddle.*|@paddle\/.+|lemonsqueezy.*|@lemonsqueezy\/.+|square|squareup|@square\/.+|razorpay.*|klarna.*|@klarna\/.+|@checkout\.com\/.+|checkout-sdk-node|gocardless.*|@gocardless\/.+|sumup.*|@sumup\/.+|@polar-sh\/.+|gumroad.*|@coinbase\/.+|coinbase.*|web3|ethers|viem|wagmi|bitcoinjs-lib|@solana\/.+)$/,
  },
  {
    category: 'tracking/analytics/monitoring',
    pattern:
      /^(react-ga.*|ga-gtag|@vercel\/analytics|@vercel\/speed-insights|@next\/third-parties|mixpanel.*|posthog.*|@segment\/.+|analytics-node|amplitude.*|@amplitude\/.+|hotjar.*|@hotjar\/.+|fullstory.*|@fullstory\/.+|logrocket.*|@sentry\/.+|@datadog\/.+|@bugsnag\/.+|plausible-tracker|@plausible-analytics\/.+|fathom-client|@microsoft\/clarity)$/,
  },
  {
    category: 'paid cloud / AI / OCR API',
    pattern:
      /^(openai|@anthropic-ai\/.+|@google\/generative-ai|@google-cloud\/.+|aws-sdk|@aws-sdk\/.+|@azure\/.+|cohere-ai|replicate|@mistralai\/.+|tesseract\.js-core-cloud)$/,
  },
  {
    category: 'social-platform SDK (no integrations before Phase 6)',
    pattern:
      /^(instagram-.+|instagram|node-tiktok.*|tiktok-.+|tiktok|facebook-.+|fb|@facebook\/.+|react-facebook.*)$/,
  },
]

interface PackageJsonLike {
  readonly dependencies?: Record<string, string>
  readonly devDependencies?: Record<string, string>
  readonly optionalDependencies?: Record<string, string>
  readonly peerDependencies?: Record<string, string>
}

export function classifyPackage(name: string): string | null {
  for (const rule of FORBIDDEN_PACKAGE_RULES) {
    if (rule.pattern.test(name)) return rule.category
  }
  return null
}

export function findForbiddenInPackageJson(pkg: PackageJsonLike): Violation[] {
  const violations: Violation[] = []
  const buckets = [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
    'peerDependencies',
  ] as const
  for (const bucket of buckets) {
    for (const name of Object.keys(pkg[bucket] ?? {})) {
      const category = classifyPackage(name)
      if (category !== null) {
        violations.push({
          guard: 'deps',
          message: `Forbidden ${category} package "${name}" in ${bucket}.`,
          location: 'package.json',
        })
      }
    }
  }
  return violations
}

/** Extracts package names from the `packages:` section of a pnpm-lock.yaml (v9 format). */
export function extractLockfilePackageNames(lockfileText: string): Set<string> {
  const names = new Set<string>()
  let inPackages = false
  for (const line of lockfileText.split('\n')) {
    if (/^packages:\s*$/.test(line)) {
      inPackages = true
      continue
    }
    if (inPackages && /^[a-z]/i.test(line)) break // next top-level section (e.g. snapshots:)
    if (!inPackages) continue
    const match = /^ {2}'?((?:@[^/@'\s]+\/)?[^@'\s]+)@[^'\s]+'?:\s*$/.exec(line)
    if (match?.[1]) names.add(match[1])
  }
  return names
}

export function findForbiddenInLockfile(lockfileText: string): Violation[] {
  const violations: Violation[] = []
  for (const name of extractLockfilePackageNames(lockfileText)) {
    const category = classifyPackage(name)
    if (category !== null) {
      violations.push({
        guard: 'deps',
        message: `Forbidden ${category} package "${name}" in the dependency tree.`,
        location: 'pnpm-lock.yaml',
      })
    }
  }
  return violations
}

export async function auditDependencies(rootDir: string): Promise<Violation[]> {
  const pkg = JSON.parse(
    await readFile(path.join(rootDir, 'package.json'), 'utf8'),
  ) as PackageJsonLike
  const violations = findForbiddenInPackageJson(pkg)
  try {
    violations.push(
      ...findForbiddenInLockfile(await readFile(path.join(rootDir, 'pnpm-lock.yaml'), 'utf8')),
    )
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    violations.push({ guard: 'deps', message: 'pnpm-lock.yaml is missing; commit the lockfile.' })
  }
  return violations
}
