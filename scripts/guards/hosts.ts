import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Violation } from './types.ts'

/**
 * Forbidden-host guard (ADR 0005, ADR 0006).
 *
 * Source files and the built static export must not reference payment, donation, tracking,
 * third-party font/CDN, social-API or paid cloud/AI hosts. This is the "no external network
 * calls" safety net: even if a forbidden SDK slipped in some other way, its endpoint shows up here.
 */
interface HostGroup {
  readonly category: string
  readonly hosts: readonly string[]
}

export const FORBIDDEN_HOST_GROUPS: readonly HostGroup[] = [
  {
    category: 'payment / donation',
    hosts: [
      'stripe.com',
      'stripe.network',
      'paypal.com',
      'paypalobjects.com',
      'paddle.com',
      'lemonsqueezy.com',
      'polar.sh',
      'adyen.com',
      'mollie.com',
      'braintreegateway.com',
      'braintree-api.com',
      'squareup.com',
      'squarecdn.com',
      'klarna.com',
      'gocardless.com',
      'sumup.com',
      'checkout.com',
      'razorpay.com',
      'gumroad.com',
      'ko-fi.com',
      'buymeacoffee.com',
      'patreon.com',
      'liberapay.com',
      'opencollective.com',
    ],
  },
  {
    category: 'tracking / analytics / monitoring',
    hosts: [
      'google-analytics.com',
      'googletagmanager.com',
      'doubleclick.net',
      'facebook.net',
      'hotjar.com',
      'segment.com',
      'segment.io',
      'mixpanel.com',
      'posthog.com',
      'plausible.io',
      'usefathom.com',
      'amplitude.com',
      'clarity.ms',
      'sentry.io',
      'datadoghq.com',
      'vercel-insights.com',
    ],
  },
  {
    category: 'third-party font / script CDN (self-host instead)',
    hosts: [
      'fonts.googleapis.com',
      'fonts.gstatic.com',
      'cdn.jsdelivr.net',
      'unpkg.com',
      'cdnjs.cloudflare.com',
    ],
  },
  {
    category: 'social-platform API (no integrations before Phase 6)',
    hosts: [
      'graph.facebook.com',
      'graph.instagram.com',
      'open.tiktokapis.com',
      'business-api.tiktok.com',
    ],
  },
  {
    category: 'paid cloud / AI API',
    hosts: ['api.openai.com', 'api.anthropic.com', 'amazonaws.com', 'googleapis.com'],
  },
]

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.html',
  '.css',
  '.txt',
  '.svg',
  '.map',
  '.xml',
  '.webmanifest',
  '.md',
])
const SKIP_DIRS = new Set(['node_modules', '.next', '.git'])

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const MATCHERS = FORBIDDEN_HOST_GROUPS.flatMap((group) =>
  group.hosts.map((host) => ({
    category: group.category,
    host,
    regex: new RegExp(`(?<![a-z0-9-])(?:[a-z0-9-]+\\.)*${escapeRegex(host)}(?![a-z0-9-])`, 'i'),
  })),
)

export function findForbiddenHosts(text: string, location: string): Violation[] {
  const violations: Violation[] = []
  for (const { category, host, regex } of MATCHERS) {
    if (regex.test(text)) {
      violations.push({
        guard: 'hosts',
        message: `Reference to forbidden ${category} host "${host}".`,
        location,
      })
    }
  }
  return violations
}

async function* walk(target: string): AsyncGenerator<string> {
  const info = await stat(target)
  if (info.isFile()) {
    yield target
    return
  }
  for (const entry of await readdir(target, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue
      yield* walk(path.join(target, entry.name))
    } else if (entry.isFile()) {
      yield path.join(target, entry.name)
    }
  }
}

/** Scans every text file under the given targets (files or directories) that exist. */
export async function scanForHosts(
  targets: readonly string[],
  baseDir: string,
): Promise<Violation[]> {
  const violations: Violation[] = []
  for (const target of targets) {
    try {
      await stat(target)
    } catch {
      continue // target not present (e.g. no public/ yet or no build output)
    }
    for await (const file of walk(target)) {
      if (!TEXT_EXTENSIONS.has(path.extname(file).toLowerCase())) continue
      const text = await readFile(file, 'utf8')
      violations.push(...findForbiddenHosts(text, path.relative(baseDir, file)))
    }
  }
  return violations
}

/** Default scan: shipped source and configuration. The build output is scanned separately. */
export function defaultHostScanTargets(rootDir: string): string[] {
  return [
    'src',
    'public',
    'next.config.ts',
    'package.json',
    'postcss.config.mjs',
    'eslint.config.mjs',
    '.env.example',
  ].map((p) => path.join(rootDir, p))
}
