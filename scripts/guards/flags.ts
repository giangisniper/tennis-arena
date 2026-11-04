import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Violation } from './types.ts'

/**
 * Flag audit (ADR 0006, docs/commerce/activation-checklist.md).
 *
 * Proves that commerce is disabled in code:
 *  - src/config/flags.ts exports COMMERCE_MODE = 'off' and only literal `false` flags;
 *  - that file stays pure: no imports, no environment reads, no network;
 *  - the CommerceMode type has not been widened;
 *  - no shipped code reads commerce-related environment variables.
 *
 * Enabling anything (changing a flag, widening the mode type) is only accepted when the written
 * founder authorization exists at docs/approvals/commerce-authorization.md. The purity rules
 * never relax, even with an approval.
 */
export const APPROVAL_FILE = 'docs/approvals/commerce-authorization.md'

export function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

interface FlagsAnalysis {
  readonly purity: string[]
  readonly enabling: string[]
}

export function analyzeFlagsSource(source: string): FlagsAnalysis {
  const code = stripComments(source)
  const purity: string[] = []
  const enabling: string[] = []

  if (/^\s*(import|export\s+\*?\s*\{?[^;]*\sfrom)\s/m.test(code) || /\brequire\s*\(/.test(code)) {
    purity.push('flags.ts must not import or require anything.')
  }
  if (/process\.env|import\.meta|Deno\.env|\bfetch\s*\(|XMLHttpRequest|WebSocket/.test(code)) {
    purity.push('flags.ts must not read the environment or touch the network.')
  }

  if (!/export\s+const\s+COMMERCE_MODE\s*=\s*'off'\s+as\s+const/.test(code)) {
    enabling.push("COMMERCE_MODE is not the literal 'off'.")
  }

  const match = /export\s+const\s+COMMERCE_FLAGS\s*=\s*\{([\s\S]*?)\}\s*as\s+const/.exec(code)
  if (!match?.[1]) {
    enabling.push('COMMERCE_FLAGS object not found or not declared `as const`.')
  } else {
    const entries = [...match[1].matchAll(/^\s*(\w+)\s*:\s*([^,\n]+?)\s*,?\s*$/gm)]
    if (entries.length === 0) enabling.push('COMMERCE_FLAGS has no entries.')
    for (const [, name, value] of entries) {
      if (value !== 'false')
        enabling.push(`Commerce flag "${name}" is "${value}", not the literal false.`)
    }
  }
  return { purity, enabling }
}

export function modeTypeIsOff(source: string): boolean {
  return /export\s+type\s+CommerceMode\s*=\s*'off'\s*$/m.test(stripComments(source))
}

const ENV_SMELL =
  /process\.env\.[A-Z0-9_]*(COMMERCE|PAYMENT|CHECKOUT|STRIPE|PAYPAL|DONAT|SUBSCRIPTION|STORE_ENABLED)/

async function* walkSource(dir: string): AsyncGenerator<string> {
  let entries
  try {
    entries = await readdir(dir, { withFileTypes: true })
  } catch {
    return
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walkSource(full)
    else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) yield full
  }
}

export async function approvalIsValid(rootDir: string): Promise<boolean> {
  try {
    const text = await readFile(path.join(rootDir, APPROVAL_FILE), 'utf8')
    return ['Authorized by:', 'Date:', 'Scope:'].every((label) =>
      new RegExp(`^\\s*${label}\\s*\\S+`, 'm').test(text),
    )
  } catch {
    return false
  }
}

export async function auditFlags(rootDir: string): Promise<Violation[]> {
  const violations: Violation[] = []
  const flagsPath = 'src/config/flags.ts'
  const modePath = 'src/domain/commerce/mode.ts'

  let flagsSource = ''
  try {
    flagsSource = await readFile(path.join(rootDir, flagsPath), 'utf8')
  } catch {
    return [{ guard: 'flags', message: 'src/config/flags.ts is missing.', location: flagsPath }]
  }

  const analysis = analyzeFlagsSource(flagsSource)
  for (const message of analysis.purity)
    violations.push({ guard: 'flags', message, location: flagsPath })

  const enabling = [...analysis.enabling]
  try {
    if (!modeTypeIsOff(await readFile(path.join(rootDir, modePath), 'utf8'))) {
      enabling.push("The CommerceMode type has been widened beyond 'off'.")
    }
  } catch {
    enabling.push('src/domain/commerce/mode.ts is missing.')
  }

  if (enabling.length > 0 && !(await approvalIsValid(rootDir))) {
    for (const message of enabling) {
      violations.push({
        guard: 'flags',
        message: `${message} Commerce changes require ${APPROVAL_FILE} (fields: Authorized by, Date, Scope).`,
        location: flagsPath,
      })
    }
  }

  for await (const file of walkSource(path.join(rootDir, 'src'))) {
    const code = stripComments(await readFile(file, 'utf8'))
    if (ENV_SMELL.test(code)) {
      violations.push({
        guard: 'flags',
        message: 'Shipped code must not read commerce-related environment variables.',
        location: path.relative(rootDir, file),
      })
    }
  }

  return violations
}
