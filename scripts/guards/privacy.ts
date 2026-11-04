import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Violation } from './types.ts'

/**
 * Privacy-snapshot guard (STUB for M0; ADR 0003, ADR 0006).
 *
 * Everything under public/data/ is world-readable. It may contain only anonymous aggregates and
 * the explicitly opted-in public fields of fans. No M0 snapshot exists yet, so today this scans an
 * empty set; the rules are real and tested so the snapshot publisher (later milestone) inherits them.
 *
 * Rules:
 *  1. No key that smells like personal or payment data may appear anywhere in a public file.
 *  2. Fan records (arrays under `fans`, `holders` or `publicFans`) must have `optedIn: true`
 *     and contain only allow-listed public fields.
 */
/**
 * Matched against the key lower-cased with `_` and `-` removed, so `open_id`, `openId` and
 * `open-id` are all caught. Deliberately conservative: false positives are cheap, leaks are not.
 */
export const FORBIDDEN_KEY_PATTERN =
  /(email|handle|username|igsid|iguser|openid|externaluser|tiktokid|instagram|phone|address|birth|fullname|realname|ipaddress|device|useragent|evidence|screenshot|rawpayload|commenttext|payment|card|iban|purchase|subscri|supporter|donat|invoice|orderid|price|cosmetic)/

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_KEY_PATTERN.test(key.toLowerCase().replace(/[_-]/g, ''))
}

export const FAN_ARRAY_KEYS: ReadonlySet<string> = new Set(['fans', 'holders', 'publicFans'])

export const PUBLIC_FAN_FIELDS: ReadonlySet<string> = new Set([
  'nickname',
  'avatarKey',
  'seatCode',
  'optedIn',
  'achievements',
])

export function findPrivacyViolations(value: unknown, location: string, trail = ''): Violation[] {
  const violations: Violation[] = []
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      violations.push(...findPrivacyViolations(item, location, `${trail}[${index}]`))
    })
    return violations
  }
  if (typeof value !== 'object' || value === null) return violations

  for (const [key, child] of Object.entries(value)) {
    const here = trail ? `${trail}.${key}` : key
    if (isForbiddenKey(key)) {
      violations.push({
        guard: 'privacy',
        message: `Forbidden key "${here}" in a public snapshot.`,
        location,
      })
    }
    if (FAN_ARRAY_KEYS.has(key) && Array.isArray(child)) {
      child.forEach((fan, index) => {
        const where = `${here}[${index}]`
        if (typeof fan !== 'object' || fan === null) return
        const record = fan as Record<string, unknown>
        if (record.optedIn !== true) {
          violations.push({
            guard: 'privacy',
            message: `Fan record ${where} is not opted in (optedIn must be true).`,
            location,
          })
        }
        for (const field of Object.keys(record)) {
          if (!PUBLIC_FAN_FIELDS.has(field)) {
            violations.push({
              guard: 'privacy',
              message: `Fan record ${where} has non-public field "${field}".`,
              location,
            })
          }
        }
      })
    }
    violations.push(...findPrivacyViolations(child, location, here))
  }
  return violations
}

async function* walkFiles(dir: string): AsyncGenerator<string> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walkFiles(full)
    else yield full
  }
}

export async function auditPublicData(rootDir: string): Promise<Violation[]> {
  const violations: Violation[] = []
  const dataDir = path.join(rootDir, 'public', 'data')
  for await (const file of walkFiles(dataDir)) {
    const relative = path.relative(rootDir, file)
    if (file.endsWith('.json')) {
      try {
        violations.push(
          ...findPrivacyViolations(JSON.parse(await readFile(file, 'utf8')), relative),
        )
      } catch {
        violations.push({
          guard: 'privacy',
          message: 'Public JSON file cannot be parsed.',
          location: relative,
        })
      }
    } else if (!file.endsWith('.bin')) {
      violations.push({
        guard: 'privacy',
        message: 'Unexpected file type in public/data (only .json and .bin allowed).',
        location: relative,
      })
    }
  }
  return violations
}
