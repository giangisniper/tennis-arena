import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { stripComments } from '../../scripts/guards/flags.ts'

export interface ImportEdge {
  /** Absolute path of the importing file. */
  readonly file: string
  readonly specifier: string
}

const SPECIFIER_PATTERNS = [
  /\bfrom\s+['"]([^'"]+)['"]/g, // import ... from 'x' / export ... from 'x'
  /\bimport\s+['"]([^'"]+)['"]/g, // import 'x'
  /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // import('x')
  /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g, // require('x')
]

export function extractImportSpecifiers(source: string): string[] {
  const code = stripComments(source)
  const specifiers = new Set<string>()
  for (const pattern of SPECIFIER_PATTERNS) {
    for (const match of code.matchAll(pattern)) {
      if (match[1]) specifiers.add(match[1])
    }
  }
  return [...specifiers]
}

export function listSourceFiles(dir: string): string[] {
  const files: string[] = []
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return files
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...listSourceFiles(full))
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
  return files
}

export function collectImports(dir: string): ImportEdge[] {
  return listSourceFiles(dir).flatMap((file) =>
    extractImportSpecifiers(readFileSync(file, 'utf8')).map((specifier) => ({ file, specifier })),
  )
}

const COMMERCE = /(^|\/)commerce(\/|$)/
const DEV = /(^|\/)dev(\/|$)/

/** Directories (relative to src) that must never see commerce or dev code. */
const WALL_DIRS = [
  'domain/community',
  'domain/social',
  'domain/identity',
  'domain/seats',
  'domain/venue',
  'stadium3d',
  'venues',
]

function resolveSpecifier(srcDir: string, edge: ImportEdge): string | null {
  if (edge.specifier.startsWith('@/')) return path.join(srcDir, edge.specifier.slice(2))
  if (edge.specifier.startsWith('.')) return path.resolve(path.dirname(edge.file), edge.specifier)
  return null // bare package
}

/**
 * Integrity-wall import rules (ADR 0006):
 *  - wall directories never import commerce or src/dev;
 *  - commerce imports only itself and src/domain/shared (and no packages at all);
 *  - nothing outside src/dev imports src/dev.
 */
export function findWallViolations(edges: readonly ImportEdge[], srcDir: string): string[] {
  const violations: string[] = []
  const commerceDir = path.join(srcDir, 'domain', 'commerce')
  const sharedDir = path.join(srcDir, 'domain', 'shared')
  const devDir = path.join(srcDir, 'dev')

  for (const edge of edges) {
    const rel = path.relative(srcDir, edge.file).split(path.sep).join('/')
    const where = `${rel} -> ${edge.specifier}`
    const target = resolveSpecifier(srcDir, edge)
    const inDev = edge.file.startsWith(devDir + path.sep)
    const inCommerce = edge.file.startsWith(commerceDir + path.sep)

    if (WALL_DIRS.some((d) => rel.startsWith(`${d}/`))) {
      if (
        COMMERCE.test(edge.specifier) ||
        (target !== null && (target + path.sep).startsWith(commerceDir + path.sep))
      ) {
        violations.push(`wall directory imports commerce: ${where}`)
      }
    }

    if (inCommerce) {
      const allowed =
        target !== null &&
        [commerceDir, sharedDir].some(
          (root) => target === root || target.startsWith(root + path.sep),
        )
      if (!allowed) violations.push(`commerce imports outside commerce/shared: ${where}`)
    }

    if (!inDev) {
      if (
        DEV.test(edge.specifier) ||
        (target !== null && (target + path.sep).startsWith(devDir + path.sep))
      ) {
        violations.push(`shipped code imports src/dev: ${where}`)
      }
    }
  }
  return violations
}
