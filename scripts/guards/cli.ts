/**
 * Guard runner.
 *   node scripts/guards/cli.ts deps | hosts [dir] | flags | licenses | privacy
 * Exits 1 if any violation is found. Runs on Node 22's built-in TypeScript support (no tsx).
 */
import path from 'node:path'
import { auditDependencies } from './deps.ts'
import { auditFlags } from './flags.ts'
import { defaultHostScanTargets, scanForHosts } from './hosts.ts'
import { auditLicenses } from './licenses.ts'
import { auditPublicData } from './privacy.ts'
import { formatViolation, type Violation } from './types.ts'

const rootDir = process.cwd()
const [guard, argument] = process.argv.slice(2)

async function run(): Promise<Violation[]> {
  switch (guard) {
    case 'deps':
      return auditDependencies(rootDir)
    case 'hosts':
      return scanForHosts(
        argument ? [path.resolve(rootDir, argument)] : defaultHostScanTargets(rootDir),
        rootDir,
      )
    case 'flags':
      return auditFlags(rootDir)
    case 'licenses':
      return auditLicenses(rootDir)
    case 'privacy':
      return auditPublicData(rootDir)
    default:
      console.error('Usage: node scripts/guards/cli.ts <deps|hosts [dir]|flags|licenses|privacy>')
      process.exit(2)
  }
}

const label = argument ? `${guard} ${argument}` : String(guard)
const violations = await run()
if (violations.length > 0) {
  console.error(`guard ${label} FAILED (${violations.length}):`)
  for (const violation of violations) console.error(formatViolation(violation))
  process.exit(1)
}
console.log(`guard ${label} passed`)
