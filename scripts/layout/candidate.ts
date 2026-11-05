/**
 * Candidate layout preview: the rounded-octagon bowl (layout version 2) next to the approved
 * rounded-rectangle bowl (version 1), generated through the same M1 generator with `identityFrom`.
 *
 *   node scripts/layout/candidate.ts [--lock] [--docs]
 *
 * Writes to generated/candidate/ (git-ignored): top-down SVGs of both layouts, a side-by-side HTML
 * page and comparison.json / comparison.md with the exact identity and hash comparison.
 *   --docs  also copies the SVGs and the report to docs/stadium-3d/candidate/
 *   --lock  writes src/venues/arthur-ashe/layout.candidate.lock.json (the CANDIDATE's golden lock).
 *           The approved layout.lock.json is never touched by this script.
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { renderLayoutSvg } from '../../src/domain/seats/debug-svg.ts'
import { SEAT_INVENTORIES, SEAT_TIERS } from '../../src/domain/seats/enums.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import { seatCodeAt, type SeatLayout } from '../../src/domain/seats/layout.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { createArthurAsheVenue } from '../../src/venues/arthur-ashe/index.ts'

const root = process.cwd()
const OUT = path.join(root, 'generated', 'candidate')
const DOCS = path.join(root, 'docs', 'stadium-3d', 'candidate')
const CANDIDATE_LOCK = path.join(root, 'src', 'venues', 'arthur-ashe', 'layout.candidate.lock.json')
const args = new Set(process.argv.slice(2))

const current = createArthurAsheVenue()
const currentLayout = generateSeatLayout({ venue: current.venue, spec: current.spec })
const candidateVenue = createArthurAsheVenue({ shape: 'octagon' })
const candidateLayout = generateSeatLayout({
  venue: candidateVenue.venue,
  spec: candidateVenue.spec,
  identityFrom: currentLayout,
})

/** Smallest distance between two neighbouring seats of the same row, over the whole layout. */
function spacing(layout: SeatLayout): { min: number; p01: number; median: number; max: number } {
  const gaps: number[] = []
  for (const section of layout.sections) {
    let at = section.startIndex
    for (const count of section.rowSeatCounts) {
      for (let k = 0; k + 1 < count; k++) {
        const i = at + k
        gaps.push(
          Math.hypot(
            layout.positionsMm[i * 3]! - layout.positionsMm[(i + 1) * 3]!,
            layout.positionsMm[i * 3 + 2]! - layout.positionsMm[(i + 1) * 3 + 2]!,
          ) / 1000,
        )
      }
      at += count
    }
  }
  gaps.sort((a, b) => a - b)
  return {
    min: gaps[0]!,
    p01: gaps[Math.floor(gaps.length * 0.01)]!,
    median: gaps[gaps.length >> 1]!,
    max: gaps[gaps.length - 1]!,
  }
}

function distribution(layout: SeatLayout) {
  const tiers = Object.fromEntries(SEAT_TIERS.map((t) => [t, 0]))
  const inventories = Object.fromEntries(SEAT_INVENTORIES.map((t) => [t, 0]))
  for (let i = 0; i < layout.seatCount; i++) {
    tiers[SEAT_TIERS[layout.tier[i]!]!]!++
    inventories[SEAT_INVENTORIES[layout.inventory[i]!]!]!++
  }
  return { tiers, inventories }
}

function bounds(layout: SeatLayout) {
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let i = 0; i < layout.seatCount; i++) {
    minX = Math.min(minX, layout.positionsMm[i * 3]!)
    maxX = Math.max(maxX, layout.positionsMm[i * 3]!)
    minZ = Math.min(minZ, layout.positionsMm[i * 3 + 2]!)
    maxZ = Math.max(maxZ, layout.positionsMm[i * 3 + 2]!)
  }
  return { x: [minX / 1000, maxX / 1000], z: [minZ / 1000, maxZ / 1000] }
}

// ---- Identity comparison (exact) ---------------------------------------------------------------
let codesEqual = 0
let idsEqual = 0
let rowSeatEqual = 0
let moved = 0
let maxMoveM = 0
for (let i = 0; i < currentLayout.seatCount; i++) {
  const a = seatCodeAt(currentLayout, i)
  const b = seatCodeAt(candidateLayout, i)
  if (a === b) codesEqual++
  if (deriveSeatId(currentLayout.venueId, a) === deriveSeatId(candidateLayout.venueId, b))
    idsEqual++
  if (
    currentLayout.rowIndex[i] === candidateLayout.rowIndex[i] &&
    currentLayout.seatNumber[i] === candidateLayout.seatNumber[i] &&
    currentLayout.tier[i] === candidateLayout.tier[i] &&
    currentLayout.inventory[i] === candidateLayout.inventory[i]
  ) {
    rowSeatEqual++
  }
  const d =
    Math.hypot(
      currentLayout.positionsMm[i * 3]! - candidateLayout.positionsMm[i * 3]!,
      currentLayout.positionsMm[i * 3 + 2]! - candidateLayout.positionsMm[i * 3 + 2]!,
    ) / 1000
  if (d > 0.001) moved++
  maxMoveM = Math.max(maxMoveM, d)
}
const sectionsEqual = currentLayout.sections.every((s, i) => {
  const c = candidateLayout.sections[i]!
  return (
    s.code === c.code &&
    s.seatCount === c.seatCount &&
    s.zone === c.zone &&
    s.kind === c.kind &&
    s.rowSeatCounts.join(',') === c.rowSeatCounts.join(',')
  )
})

const report = {
  note: 'Candidate rounded-octagon layout (v2) vs approved rounded-rectangle layout (v1).',
  seatCount: { current: currentLayout.seatCount, candidate: candidateLayout.seatCount },
  sectionCount: {
    current: currentLayout.sections.length,
    candidate: candidateLayout.sections.length,
  },
  layoutVersion: { current: currentLayout.layoutVersion, candidate: candidateLayout.layoutVersion },
  identityHash: {
    current: currentLayout.identityHash,
    candidate: candidateLayout.identityHash,
    equal: currentLayout.identityHash === candidateLayout.identityHash,
  },
  geometryHash: {
    current: currentLayout.hash,
    candidate: candidateLayout.hash,
    changed: currentLayout.hash !== candidateLayout.hash,
  },
  seats: {
    total: currentLayout.seatCount,
    sameSeatCode: codesEqual,
    sameSeatId: idsEqual,
    sameRowSeatTierInventory: rowSeatEqual,
    sameLayoutIndexOrder: codesEqual === currentLayout.seatCount,
    moved,
    maxMoveMetres: Number(maxMoveM.toFixed(2)),
  },
  sectionsIdentical: sectionsEqual,
  distribution: { current: distribution(currentLayout), candidate: distribution(candidateLayout) },
  spacingMetres: { current: spacing(currentLayout), candidate: spacing(candidateLayout) },
  minSeatSpacingMetres: candidateVenue.spec.minSeatSpacingM,
  footprintSeatsMetres: { current: bounds(currentLayout), candidate: bounds(candidateLayout) },
}

function write(file: string, data: string): void {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, data)
  console.log(`  wrote ${path.relative(root, file)} (${(data.length / 1024).toFixed(1)} KiB)`)
}

const svg = (layout: SeatLayout, court: typeof current.venue.court, colorBy: 'tier' | 'zone') =>
  renderLayoutSvg(layout, { colorBy, court })

const files = {
  'current-tier.svg': svg(currentLayout, current.venue.court, 'tier'),
  'candidate-tier.svg': svg(candidateLayout, candidateVenue.venue.court, 'tier'),
  'current-zone.svg': svg(currentLayout, current.venue.court, 'zone'),
  'candidate-zone.svg': svg(candidateLayout, candidateVenue.venue.court, 'zone'),
}
for (const [name, content] of Object.entries(files)) write(path.join(OUT, name), content)

const page = (title: string, left: string, right: string) => `<!doctype html>
<meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;background:#070b14;color:#e8edf7;font:14px system-ui}
.row{display:flex;gap:12px;padding:12px}.col{flex:1;min-width:0}
h2{margin:4px 0 8px;font-size:15px;letter-spacing:.04em}svg{width:100%;height:auto;display:block}</style>
<div class="row"><div class="col"><h2>CURRENT (approved) - rounded rectangle, layout v1</h2>${left}</div>
<div class="col"><h2>CANDIDATE - rounded octagon, layout v2</h2>${right}</div></div>`
write(
  path.join(OUT, 'side-by-side-tier.html'),
  page('Layout comparison (tier)', files['current-tier.svg'], files['candidate-tier.svg']),
)
write(path.join(OUT, 'comparison.json'), JSON.stringify(report, null, 2))

const f = (n: number) => n.toFixed(3)
const md = `# Candidate (v2, rounded octagon) vs approved (v1, rounded rectangle)

| Check | Current v1 | Candidate v2 |
| --- | --- | --- |
| Seats | ${report.seatCount.current} | ${report.seatCount.candidate} |
| Sections | ${report.sectionCount.current} | ${report.sectionCount.candidate} |
| Layout version | ${report.layoutVersion.current} | ${report.layoutVersion.candidate} |
| Identity hash | \`${report.identityHash.current}\` | \`${report.identityHash.candidate}\` (${report.identityHash.equal ? 'IDENTICAL' : 'DIFFERENT'}) |
| Geometry hash | \`${report.geometryHash.current}\` | \`${report.geometryHash.candidate}\` (${report.geometryHash.changed ? 'changed, expected' : 'unchanged'}) |

Seat identity (exact, ${report.seats.total} seats compared by layout index):
same seat code ${report.seats.sameSeatCode}, same UUID ${report.seats.sameSeatId}, same row/number/tier/inventory
${report.seats.sameRowSeatTierInventory}; same section table: ${report.sectionsIdentical}. Seats that moved:
${report.seats.moved} (largest move ${report.seats.maxMoveMetres} m).

Spacing between neighbouring seats in a row (m), minimum allowed ${report.minSeatSpacingMetres}:

| | min | 1st percentile | median | max |
| --- | --- | --- | --- | --- |
| Current | ${f(report.spacingMetres.current.min)} | ${f(report.spacingMetres.current.p01)} | ${f(report.spacingMetres.current.median)} | ${f(report.spacingMetres.current.max)} |
| Candidate | ${f(report.spacingMetres.candidate.min)} | ${f(report.spacingMetres.candidate.p01)} | ${f(report.spacingMetres.candidate.median)} | ${f(report.spacingMetres.candidate.max)} |

Tier and inventory distributions: ${JSON.stringify(report.distribution.current) === JSON.stringify(report.distribution.candidate) ? 'identical' : 'DIFFERENT'}.
`
write(path.join(OUT, 'comparison.md'), md)

if (args.has('--docs')) {
  mkdirSync(DOCS, { recursive: true })
  for (const name of [
    'current-tier.svg',
    'candidate-tier.svg',
    'comparison.md',
    'comparison.json',
  ]) {
    copyFileSync(path.join(OUT, name), path.join(DOCS, name))
  }
  console.log(`  copied to ${path.relative(root, DOCS)}`)
}

if (args.has('--lock')) {
  write(
    CANDIDATE_LOCK,
    JSON.stringify(
      {
        venue: 'arthur-ashe',
        shape: 'octagon',
        layoutVersion: candidateLayout.layoutVersion,
        seatCount: candidateLayout.seatCount,
        sectionCount: candidateLayout.sections.length,
        hash: candidateLayout.hash,
        identityHash: candidateLayout.identityHash,
        note: 'CANDIDATE lock (rounded octagon). Its identityHash must equal the approved layout.lock.json identityHash. The approved lock is unchanged until the founders approve replacing the layout.',
      },
      null,
      2,
    ) + '\n',
  )
}

console.log(
  `\nidentity hash ${report.identityHash.equal ? 'IDENTICAL' : 'DIFFERENT'}; seats ${report.seatCount.candidate}; ` +
    `codes ${codesEqual}/${currentLayout.seatCount}; ids ${idsEqual}/${currentLayout.seatCount}; ` +
    `min spacing ${f(report.spacingMetres.candidate.min)} m`,
)
