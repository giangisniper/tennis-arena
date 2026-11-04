import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Violation } from './types.ts'

/**
 * Licence and provenance ledger guard (docs/licenses.md).
 *
 * - Every direct dependency must have a row in the ledger, with the licence matching what is
 *   installed, and the licence must be on the permissive allow-list.
 * - Every binary/creative asset under public/ must be listed in the assets table with source,
 *   licence and verification date. This is cheap now and is what B2B due diligence will ask for.
 */
export const ALLOWED_LICENSES: ReadonlySet<string> = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
])

const ASSET_EXTENSIONS = new Set([
  '.glb',
  '.gltf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.avif',
  '.gif',
  '.svg',
  '.ico',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp3',
  '.wav',
  '.ogg',
  '.mp4',
  '.webm',
  '.hdr',
  '.exr',
  '.ktx2',
])

export function isLicenseAllowed(expression: string): boolean {
  const alternatives = expression.replace(/[()]/g, '').split(/\s+OR\s+/i)
  return alternatives.some((alt) =>
    alt
      .split(/\s+AND\s+/i)
      .map((id) => id.trim())
      .every((id) => ALLOWED_LICENSES.has(id)),
  )
}

export function getSection(markdown: string, headingPrefix: string): string | null {
  const lines = markdown.split('\n')
  const start = lines.findIndex(
    (l) => l.startsWith('## ') && l.slice(3).trim().startsWith(headingPrefix),
  )
  if (start === -1) return null
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => l.startsWith('## '))
  return (end === -1 ? rest : rest.slice(0, end)).join('\n')
}

/** Returns the data rows of the first markdown table in the text (header and separator removed). */
export function parseTableRows(sectionText: string): string[][] {
  const tableLines = sectionText.split('\n').filter((l) => l.trim().startsWith('|'))
  if (tableLines.length < 2) return []
  return tableLines.slice(2).map((line) =>
    line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((cell) => cell.trim().replace(/^`|`$/g, '')),
  )
}

interface PackageJsonLike {
  readonly dependencies?: Record<string, string>
  readonly devDependencies?: Record<string, string>
}

async function installedLicense(rootDir: string, name: string): Promise<string | null> {
  try {
    const pkg = JSON.parse(
      await readFile(path.join(rootDir, 'node_modules', name, 'package.json'), 'utf8'),
    ) as { license?: string | { type?: string }; licenses?: { type?: string }[] }
    if (typeof pkg.license === 'string') return pkg.license
    if (pkg.license && typeof pkg.license === 'object') return pkg.license.type ?? null
    if (pkg.licenses?.length) return pkg.licenses.map((l) => l.type).join(' OR ')
    return null
  } catch {
    return null
  }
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

export async function auditLicenses(rootDir: string): Promise<Violation[]> {
  const violations: Violation[] = []
  const ledgerPath = 'docs/licenses.md'
  let ledger: string
  try {
    ledger = await readFile(path.join(rootDir, ledgerPath), 'utf8')
  } catch {
    return [{ guard: 'licenses', message: 'docs/licenses.md is missing.', location: ledgerPath }]
  }

  const pkg = JSON.parse(
    await readFile(path.join(rootDir, 'package.json'), 'utf8'),
  ) as PackageJsonLike
  const direct = [...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.devDependencies ?? {})]

  const depSection = getSection(ledger, 'Direct dependencies')
  if (depSection === null) {
    violations.push({
      guard: 'licenses',
      message: 'Ledger lacks a "Direct dependencies" section.',
      location: ledgerPath,
    })
  } else {
    const rows = new Map(parseTableRows(depSection).map((cells) => [cells[0] ?? '', cells]))
    for (const name of direct) {
      const row = rows.get(name)
      const installed = await installedLicense(rootDir, name)
      if (!row) {
        violations.push({
          guard: 'licenses',
          message: `Dependency "${name}" has no row in the ledger.`,
          location: ledgerPath,
        })
        continue
      }
      if (installed === null) {
        violations.push({
          guard: 'licenses',
          message: `Cannot read the installed licence of "${name}" (run pnpm install).`,
        })
        continue
      }
      if ((row[2] ?? '') !== installed) {
        violations.push({
          guard: 'licenses',
          message: `Ledger says "${name}" is "${row[2] ?? ''}" but the installed package declares "${installed}".`,
          location: ledgerPath,
        })
      }
      if (!isLicenseAllowed(installed)) {
        violations.push({
          guard: 'licenses',
          message: `Licence "${installed}" of "${name}" is not on the allow-list.`,
        })
      }
    }
    for (const name of rows.keys()) {
      if (name && !direct.includes(name)) {
        violations.push({
          guard: 'licenses',
          message: `Ledger lists "${name}" which is not a direct dependency.`,
          location: ledgerPath,
        })
      }
    }
  }

  const assetSection = getSection(ledger, 'Third-party assets')
  if (assetSection === null) {
    violations.push({
      guard: 'licenses',
      message: 'Ledger lacks a "Third-party assets" section.',
      location: ledgerPath,
    })
    return violations
  }
  const assetRows = parseTableRows(assetSection).filter((cells) => !/^none/i.test(cells[0] ?? ''))
  const listed = new Set<string>()
  for (const cells of assetRows) {
    if (cells.length < 5 || cells.slice(0, 5).some((c) => c === '')) {
      violations.push({
        guard: 'licenses',
        message: `Asset row "${cells[0] ?? ''}" must have path, source, licence, attribution and verification date.`,
        location: ledgerPath,
      })
    }
    listed.add((cells[0] ?? '').replace(/^public\//, ''))
  }

  const publicDir = path.join(rootDir, 'public')
  for await (const file of walkFiles(publicDir)) {
    const relative = path.relative(publicDir, file).split(path.sep).join('/')
    if (relative.startsWith('data/')) continue // generated snapshots are not third-party assets
    if (!ASSET_EXTENSIONS.has(path.extname(file).toLowerCase())) continue
    if (!listed.has(relative)) {
      violations.push({
        guard: 'licenses',
        message: `Asset "public/${relative}" is not listed in the provenance ledger.`,
        location: ledgerPath,
      })
    }
  }
  return violations
}
