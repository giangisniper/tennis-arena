/**
 * Seat layout tooling. Run from the repository root (Node 22+, no extra tooling):
 *
 *   node scripts/layout/cli.ts generate [standard|small|stress]   write binary layout + report
 *   node scripts/layout/cli.ts debug                              write the interactive HTML inspector
 *   node scripts/layout/cli.ts docs                               refresh the committed docs SVGs
 *   node scripts/layout/cli.ts bench                              benchmark 1k / 11.5k / 50k seats
 *   node scripts/layout/cli.ts lock [--force] [--force-identity]  update the golden layout lock
 *
 * Generated files go to `generated/` (git-ignored). Only the docs SVGs and the lock file are committed.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { renderLayoutSvg } from '../../src/domain/seats/debug-svg.ts'
import { generateDemoOccupancy } from '../../src/domain/seats/demo-occupancy.ts'
import { serializeSeatLayout } from '../../src/domain/seats/layout-binary.ts'
import {
  encodeOccupancy,
  summarizeOccupancy,
  validateOccupancy,
} from '../../src/domain/seats/occupancy.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { ASHE_DEMO_OCCUPANCY_OPTIONS } from '../../src/venues/arthur-ashe/demo.ts'
import {
  createArthurAsheVariant,
  type AsheVariantName,
} from '../../src/venues/arthur-ashe/variants.ts'
import { formatBenchmark, runBenchmark } from './benchmark.ts'
import { renderDebugHtml } from './debug-html.ts'

const root = process.cwd()
const OUT = path.join(root, 'generated', 'arthur-ashe')
const DOCS_ASSETS = path.join(root, 'docs', 'assets')
const LOCK = path.join(root, 'src', 'venues', 'arthur-ashe', 'layout.lock.json')

function write(file: string, data: string | Uint8Array): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, data)
  console.log(`  wrote ${path.relative(root, file)} (${(data.length / 1024).toFixed(1)} KiB)`)
}

function build(variant: AsheVariantName) {
  const { venue, spec } = createArthurAsheVariant(variant)
  const layout = generateSeatLayout({ venue, spec })
  const demo = generateDemoOccupancy(layout, ASHE_DEMO_OCCUPANCY_OPTIONS)
  return { venue, spec, layout, demo }
}

function generate(variant: AsheVariantName): void {
  const { venue, spec, layout, demo } = build(variant)
  const report = analyzeLayout(layout, {
    court: venue.court,
    verifyIds: true,
    targets: spec.targets,
  })
  const issues = validateOccupancy(layout, demo.snapshot)
  console.log(`Variant ${variant}: ${layout.seatCount} seats, ${layout.sections.length} sections`)
  write(
    path.join(OUT, `layout.v${layout.layoutVersion}.${variant}.bin`),
    serializeSeatLayout(layout),
  )
  write(path.join(OUT, `occupancy.demo.${variant}.bin`), encodeOccupancy(demo.snapshot))
  write(path.join(OUT, `holders.demo.${variant}.json`), JSON.stringify(demo.holders, null, 2))
  write(
    path.join(OUT, `report.${variant}.json`),
    JSON.stringify(
      {
        layoutHash: layout.hash,
        identityHash: layout.identityHash,
        report,
        occupancy: summarizeOccupancy(layout, demo.snapshot),
        occupancyIssues: issues,
      },
      null,
      2,
    ),
  )
  console.log(`  layout hash   ${layout.hash}`)
  console.log(`  identity hash ${layout.identityHash}`)
  console.log(`  valid: ${report.ok && issues.length === 0}`)
  if (!report.ok || issues.length > 0) process.exitCode = 1
}

function svgs() {
  const { venue, layout, demo } = build('standard')
  return {
    venue,
    layout,
    demo,
    tier: renderLayoutSvg(layout, { colorBy: 'tier', court: venue.court }),
    status: renderLayoutSvg(layout, {
      colorBy: 'status',
      occupancy: demo.snapshot,
      court: venue.court,
    }),
    zone: renderLayoutSvg(layout, { colorBy: 'zone', court: venue.court }),
  }
}

function debug(): void {
  const s = svgs()
  const html = renderDebugHtml({
    layout: s.layout,
    occupancy: s.demo.snapshot,
    holders: s.demo.holders,
    svgs: { tier: s.tier, status: s.status, zone: s.zone },
    title: `${s.venue.displayName} · layout v${s.layout.layoutVersion}`,
    summary: `${s.layout.seatCount} virtual seats · ${s.layout.sections.length} sections · hash ${s.layout.hash.slice(0, 12)}`,
  })
  write(path.join(OUT, 'layout-debug.html'), html)
  console.log(`\nOpen it in a browser:\n  file://${path.join(OUT, 'layout-debug.html')}`)
}

function docs(): void {
  const s = svgs()
  write(path.join(DOCS_ASSETS, 'arthur-ashe-layout-tiers.svg'), s.tier)
  write(path.join(DOCS_ASSETS, 'arthur-ashe-layout-status-demo.svg'), s.status)
}

function bench(): void {
  const rows = runBenchmark()
  const table = formatBenchmark(rows)
  console.log(`\n${table}\n`)
  console.log(`Node ${process.version} on ${process.platform}/${process.arch}; medians of 5 runs.`)
  write(
    path.join(root, 'generated', 'benchmark.json'),
    JSON.stringify(
      { node: process.version, platform: `${process.platform}/${process.arch}`, rows },
      null,
      2,
    ),
  )
  if (rows.some((r) => !r.ok)) process.exitCode = 1
}

function lock(args: readonly string[]): void {
  const { layout, spec } = build('standard')
  const next = {
    venue: 'arthur-ashe',
    layoutVersion: layout.layoutVersion,
    seatCount: layout.seatCount,
    sectionCount: layout.sections.length,
    hash: layout.hash,
    identityHash: layout.identityHash,
    note: 'Golden lock. Seat identities (identityHash) must never change once seats are assigned. Geometry changes require a layoutVersion bump. Update only with `pnpm layout:lock`.',
    targets: spec.targets,
  }
  if (existsSync(LOCK)) {
    const current = JSON.parse(readFileSync(LOCK, 'utf8')) as typeof next
    if (current.identityHash !== next.identityHash && !args.includes('--force-identity')) {
      console.error(
        'Refusing: the seat identity set changed. Existing seat codes would be affected. Use --force-identity only before any seat has been assigned.',
      )
      process.exit(1)
    }
    if (
      current.hash !== next.hash &&
      current.layoutVersion === next.layoutVersion &&
      !args.includes('--force')
    ) {
      console.error(
        `Refusing: the layout changed but layoutVersion is still ${next.layoutVersion}. Bump ARTHUR_ASHE_LAYOUT_VERSION first (or pass --force).`,
      )
      process.exit(1)
    }
  }
  write(LOCK, JSON.stringify(next, null, 2) + '\n')
}

const [command, ...args] = process.argv.slice(2)
switch (command) {
  case 'generate':
    generate((args[0] ?? 'standard') as AsheVariantName)
    break
  case 'debug':
    debug()
    break
  case 'docs':
    docs()
    break
  case 'bench':
    bench()
    break
  case 'lock':
    lock(args)
    break
  default:
    console.error(
      'Usage: node scripts/layout/cli.ts <generate [variant]|debug|docs|bench|lock [--force] [--force-identity]>',
    )
    process.exit(2)
}
