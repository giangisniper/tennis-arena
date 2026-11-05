/**
 * Sightline analysis of the raised end-stand candidates.
 *
 *   node scripts/layout/sightlines.ts [--json file]
 *
 * For each scenario, every one of the 11,588 seats is tested against 16 court targets from a
 * realistic seated eye (see src/stadium3d/sightline-analysis.ts). A seat is BLOCKED if any target
 * is hidden. Scenarios: the approved layout with its current barrier (baseline), the rejected court
 * surround on the unchanged stands, and the three raised-stand designs A, B and C.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { seatCodeAt } from '../../src/domain/seats/layout.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { analyzeSightlines } from '../../src/stadium3d/sightline-analysis.ts'
import { createArthurAsheVenue, STANDS_DESIGNS } from '../../src/venues/arthur-ashe/index.ts'
import type { StandsVariant } from '../../src/venues/arthur-ashe/index.ts'

const root = process.cwd()
const jsonIdx = process.argv.indexOf('--json')
const jsonOut = jsonIdx >= 0 ? process.argv[jsonIdx + 1] : null

const approved = createArthurAsheVenue()
const approvedLayout = generateSeatLayout({ venue: approved.venue, spec: approved.spec })

interface Scenario {
  readonly key: string
  readonly label: string
  readonly shape: 'rounded_rect' | 'octagon'
  readonly stands?: StandsVariant
  readonly perimeter: { kind: 'current' | 'surround'; endHeightM?: number }
}
const scenarios: Scenario[] = [
  {
    key: 'current',
    label: 'Approved layout, current barrier',
    shape: 'rounded_rect',
    perimeter: { kind: 'current' },
  },
  {
    key: 'surround-3.55',
    label: 'Rejected: 3.55 m surround, stands not raised',
    shape: 'rounded_rect',
    perimeter: { kind: 'surround', endHeightM: 3.55 },
  },
  ...(['A', 'B', 'C'] as const).flatMap((s): Scenario[] => [
    {
      key: `${s}-round`,
      label: `${s}: ${STANDS_DESIGNS[s].label} (rounded-rectangle bowl)`,
      shape: 'rounded_rect',
      stands: s,
      perimeter: { kind: 'surround', endHeightM: STANDS_DESIGNS[s].wallEndHeightM },
    },
    {
      key: `${s}-octagon`,
      label: `${s}: ${STANDS_DESIGNS[s].label} (octagon bowl)`,
      shape: 'octagon',
      stands: s,
      perimeter: { kind: 'surround', endHeightM: STANDS_DESIGNS[s].wallEndHeightM },
    },
  ]),
]

const results: Record<string, unknown> = {}
for (const sc of scenarios) {
  const v = createArthurAsheVenue({ shape: sc.shape, ...(sc.stands ? { stands: sc.stands } : {}) })
  const layout =
    sc.key === 'current'
      ? approvedLayout
      : generateSeatLayout({ venue: v.venue, spec: v.spec, identityFrom: approvedLayout })
  const railOpt = sc.stands ? { railHeightM: STANDS_DESIGNS[sc.stands].railHeightM } : {}
  const r = analyzeSightlines(layout, v.spec, v.venue, sc.perimeter, railOpt)
  const low = analyzeSightlines(layout, v.spec, v.venue, sc.perimeter, { ...railOpt, eyeUpM: 0.6 })
  const failing = Object.entries(r.blockedByTarget).filter(([, n]) => n > 0)
  console.log(`\n${sc.label}`)
  console.log(`  sensitivity, eyes 10 cm lower: ${low.blocked} blocked`)
  if (low.blocked > 0 && low.blocked < 400) {
    const sections = new Map<string, number>()
    for (const i of low.blockedIndices) {
      const code = seatCodeAt(layout, i).split('-')[1]!
      sections.set(code, (sections.get(code) ?? 0) + 1)
    }
    console.log(
      `    by zone ${JSON.stringify(low.blockedByZone)} by obstacle ${JSON.stringify(low.blockedByObstacle)}`,
    )
    console.log(`    sections: ${[...sections].map(([c, n]) => `${c}x${n}`).join(' ')}`)
  }
  console.log(
    `  blocked seats: ${r.blocked} of ${r.seats} (${((100 * r.blocked) / r.seats).toFixed(2)}%)  by zone ${JSON.stringify(r.blockedByZone)}`,
  )
  console.log(
    `  by obstacle ${JSON.stringify(r.blockedByObstacle)}  min clearance ${r.minClearanceM.toFixed(3)} m${r.tightest ? ` (tightest: seat ${seatCodeAt(layout, r.tightest.seat)} to ${r.tightest.target} over ${r.tightest.obstacle})` : ''}`,
  )
  console.log(`  failing targets: ${failing.map(([id, n]) => `${id}=${n}`).join(', ') || 'none'}`)
  if (r.blocked > 0 && r.blocked <= 12) {
    for (const i of r.blockedIndices) console.log(`    exception ${seatCodeAt(layout, i)}`)
  }
  results[sc.key] = {
    label: sc.label,
    blocked: r.blocked,
    byZone: r.blockedByZone,
    byTarget: r.blockedByTarget,
    byObstacle: r.blockedByObstacle,
    minClearanceM: r.minClearanceM,
    exceptions: r.blocked <= 200 ? r.blockedIndices.map((i) => seatCodeAt(layout, i)) : undefined,
  }
}
if (jsonOut) {
  const file = path.resolve(root, jsonOut)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(results, null, 2))
  console.log(`\nwrote ${path.relative(root, file)}`)
}
