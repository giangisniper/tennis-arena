/**
 * Raised end-stand candidates A, B and C against the approved stadium and the rejected 3.55 m
 * surround, with the measurements the review asks for:
 *
 *   node scripts/layout/stands.ts [--docs] [--lock]
 *
 * Writes to generated/stands/ (git-ignored): 2D cross-sections (SVG), seat-eye renders (PNG) from
 * exact seated eye positions, sightline.json / comparison.json / report.md.
 *   --docs  also copies everything to docs/stadium-3d/stands/
 *   --lock  writes src/venues/arthur-ashe/layout.stands.lock.json (geometry hashes of A/B/C, both bowl shapes)
 */
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { SEAT_INVENTORIES, SEAT_TIERS } from '../../src/domain/seats/enums.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import { seatCodeAt, type SeatLayout } from '../../src/domain/seats/layout.ts'
import { angleUnitsToRadians } from '../../src/domain/seats/transform.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { buildArchitectureModel } from '../../src/stadium3d/architecture/index.ts'
import { surroundHeightAt, backdropRows } from '../../src/stadium3d/architecture/court-surround.ts'
import { meshSightlines } from '../../src/stadium3d/mesh-sightlines.ts'
import { analyzeSightlines, courtTargets } from '../../src/stadium3d/sightline-analysis.ts'
import { courtDeckHeight, tierGeometries } from '../../src/stadium3d/tiers.ts'
import { createArthurAsheVenue, STANDS_DESIGNS } from '../../src/venues/arthur-ashe/index.ts'
import type { StandsVariant } from '../../src/venues/arthur-ashe/index.ts'
import { Raster, type Rgb } from './raster.ts'

const root = process.cwd()
const OUT = path.join(root, 'generated', 'stands')
const DOCS = path.join(root, 'docs', 'stadium-3d', 'stands')
const LOCK = path.join(root, 'src', 'venues', 'arthur-ashe', 'layout.stands.lock.json')
const args = new Set(process.argv.slice(2))

const approved = createArthurAsheVenue()
const approvedLayout = generateSeatLayout({ venue: approved.venue, spec: approved.spec })

interface Scenario {
  readonly key: string
  readonly label: string
  readonly stands?: StandsVariant
  /** Wall behind the baselines: the current 0.95 m barrier, or the surround at this height. */
  readonly wallEndHeightM: number | null
}
const SCENARIOS: Scenario[] = [
  {
    key: 'v2',
    label: 'V2 octagon layout as it is today (0.95 m barrier, 3 backdrop bands)',
    wallEndHeightM: null,
  },
  {
    key: 'A',
    stands: 'A',
    label: `${STANDS_DESIGNS.A.label}: V2 octagon + ${STANDS_DESIGNS.A.wallEndHeightM} m backdrop`,
    wallEndHeightM: STANDS_DESIGNS.A.wallEndHeightM,
  },
]

function build(sc: Scenario, shape: 'rounded_rect' | 'octagon' = 'octagon') {
  const v = createArthurAsheVenue({ shape, ...(sc.stands ? { stands: sc.stands } : {}) })
  const layout = generateSeatLayout({ venue: v.venue, spec: v.spec, identityFrom: approvedLayout })
  const d = sc.stands ? STANDS_DESIGNS[sc.stands] : undefined
  const model = buildArchitectureModel(
    v.venue,
    v.spec,
    'high',
    sc.key === 'v2' ? 'approved' : 'candidate',
    d
      ? {
          variant: d.variant,
          wallEndHeightM: d.wallEndHeightM,
          railHeightM: d.railHeightM,
          steppedBackdrop: d.steppedBackdrop,
        }
      : undefined,
  )
  return { venue: v.venue, spec: v.spec, layout, design: d, model }
}

// ---- Seat identity comparison vs the approved layout --------------------------------------------
function identity(layout: SeatLayout, ref: SeatLayout) {
  let codes = 0
  let ids = 0
  let rowSeat = 0
  let planMoved = 0
  let raised = 0
  let maxLift = 0
  for (let i = 0; i < approvedLayout.seatCount; i++) {
    const a = seatCodeAt(approvedLayout, i)
    const b = seatCodeAt(layout, i)
    if (a === b) codes++
    if (deriveSeatId(approvedLayout.venueId, a) === deriveSeatId(layout.venueId, b)) ids++
    if (
      approvedLayout.rowIndex[i] === layout.rowIndex[i] &&
      approvedLayout.seatNumber[i] === layout.seatNumber[i] &&
      approvedLayout.tier[i] === layout.tier[i] &&
      approvedLayout.inventory[i] === layout.inventory[i]
    )
      rowSeat++
    if (
      ref.positionsMm[i * 3] !== layout.positionsMm[i * 3] ||
      ref.positionsMm[i * 3 + 2] !== layout.positionsMm[i * 3 + 2]
    )
      planMoved++
    const dy = (layout.positionsMm[i * 3 + 1]! - ref.positionsMm[i * 3 + 1]!) / 1000
    if (Math.abs(dy) > 0.0005) raised++
    maxLift = Math.max(maxLift, dy)
  }
  const sections = approvedLayout.sections.every((s, i) => {
    const c = layout.sections[i]!
    return (
      s.code === c.code && s.seatCount === c.seatCount && s.zone === c.zone && s.kind === c.kind
    )
  })
  const dist = (l: SeatLayout) => ({
    tiers: SEAT_TIERS.map((_, t) => l.tier.filter((x) => x === t).length),
    inventories: SEAT_INVENTORIES.map((_, t) => l.inventory.filter((x) => x === t).length),
  })
  return {
    seats: layout.seatCount,
    sameSeatCode: codes,
    sameSeatId: ids,
    sameRowSeatTierInventory: rowSeat,
    sectionsIdentical: sections,
    tierInventoryDistributionIdentical:
      JSON.stringify(dist(layout)) === JSON.stringify(dist(approvedLayout)),
    planPositionsChanged: planMoved,
    seatsRaised: raised,
    maxLiftMetres: Number(maxLift.toFixed(3)),
    identityHash: layout.identityHash,
    identityHashEqual: layout.identityHash === approvedLayout.identityHash,
    geometryHash: layout.hash,
    layoutVersion: layout.layoutVersion,
  }
}

// ---- Cross-section (x-y plane through z = 0, east end) -----------------------------------------
interface Window {
  x0: number
  x1: number
  scale: number
  yMax?: number
  tick: number
}
const WIDE: Window = { x0: 8, x1: 54, scale: 17, tick: 5 }

function section(sc: Scenario, ctx: ReturnType<typeof build>, win: Window = WIDE): string {
  const S = win.scale
  const X0 = win.x0
  const X1 = win.x1
  const { spec, venue } = ctx
  const hx = spec.curve.halfLengthM
  const deck = courtDeckHeight(spec)
  const tiers = tierGeometries(spec)
  const endX = hx
  const yTop = win.yMax ?? Math.max(...tiers.map((t) => t.floorAt(t.rows - 1, endX + t.outer))) + 4
  const Y0 = -1.2
  const W = (X1 - X0) * S
  const H = (yTop - Y0) * S
  const px = (x: number): number => (x - X0) * S
  const py = (y: number): number => (yTop - y) * S
  const wallH = sc.wallEndHeightM === null ? 0.95 : surroundHeightAt(endX, hx, sc.wallEndHeightM)
  const wallTop = deck + wallH
  const wallFront = 0.06
  const wallBack = sc.wallEndHeightM === null ? 0.18 : 0.46
  const stepped = sc.stands ? STANDS_DESIGNS[sc.stands].steppedBackdrop : false
  const rail = sc.stands ? STANDS_DESIGNS[sc.stands].railHeightM : 1.05
  const out: string[] = []
  const poly = (pts: [number, number][], fill: string, extra = ''): void => {
    out.push(
      `<polygon points="${pts.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ')}" fill="${fill}" ${extra}/>`,
    )
  }
  const line = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    stroke: string,
    w = 1,
    d = '',
  ): void => {
    out.push(
      `<line x1="${px(x0).toFixed(1)}" y1="${py(y0).toFixed(1)}" x2="${px(x1).toFixed(1)}" y2="${py(y1).toFixed(1)}" stroke="${stroke}" stroke-width="${w}" ${d ? `stroke-dasharray="${d}"` : ''}/>`,
    )
  }
  // Ground profile as a function of x (for ray tests) and the filled structure under each tier.
  const profile: { x0: number; x1: number; y: number }[] = []
  // Court deck and concrete.
  poly(
    [
      [X0, Y0],
      [endX + tiers[0]!.outer, Y0],
      [endX + tiers[0]!.outer, tiers[0]!.floorAt(0, endX)],
      [endX, deck],
      [X0, deck],
    ],
    '#1b2a55',
  )
  tiers.forEach((tier, k) => {
    const below = tiers[k - 1]
    const rows: [number, number][] = []
    for (let r = 0; r < tier.rows; r++) {
      const xr = endX + (tier.rowFront(r) + tier.rowBack(r)) / 2
      const y = tier.floorAt(r, xr)
      rows.push([endX + tier.rowFront(r), y], [endX + tier.rowBack(r), y])
      profile.push({ x0: endX + tier.rowFront(r), x1: endX + tier.rowBack(r), y })
    }
    // Mass under the terrace, down to the ground (concrete).
    poly([[endX + tier.inner, Y0], ...rows, [endX + tier.outer, Y0]], '#464f66')
    out.push(
      `<polyline points="${rows.map(([x, y]) => `${px(x).toFixed(1)},${py(y).toFixed(1)}`).join(' ')}" fill="none" stroke="#9aa6c4" stroke-width="1.4"/>`,
    )
    if (below) {
      const bottom =
        below.band.zone === 'courtside'
          ? below.floorAt(0, endX + below.outer)
          : below.floorAt(below.rows - 1, endX + below.outer)
      const topY = tier.floorAt(0, endX + tier.inner)
      const x = endX + tier.inner
      // Deck behind the tier below, wall up to this tier.
      poly(
        [
          [endX + below.outer, Y0],
          [endX + below.outer, bottom],
          [x, bottom],
          [x, topY],
          [x + 0.01, topY],
          [x + 0.01, Y0],
        ],
        '#3a4259',
      )
      profile.push({ x0: endX + below.outer, x1: x, y: bottom })
    }
    // Handrail.
    if (below && tier.band.zone !== 'suite') {
      const x = endX + tier.inner + 0.05
      const y = tier.floorAt(0, x) + rail
      line(x, y - rail, x, y, '#c9d1e3', 1.6)
      line(x - 0.12, y, x + 0.12, y, '#c9d1e3', 2.4)
    }
    // Chairs: cushion and back, one per row.
    for (let r = 0; r < tier.rows; r++) {
      const xr = endX + (tier.rowFront(r) + tier.rowBack(r)) / 2
      const y = tier.floorAt(r, xr)
      poly(
        [
          [xr - 0.25, y + 0.35],
          [xr + 0.2, y + 0.35],
          [xr + 0.2, y + 0.45],
          [xr - 0.25, y + 0.45],
        ],
        '#3aa0ff',
      )
      poly(
        [
          [xr + 0.12, y + 0.45],
          [xr + 0.2, y + 0.45],
          [xr + 0.2, y + 0.95],
          [xr + 0.12, y + 0.95],
        ],
        '#2b7fd0',
      )
    }
  })
  // Court wall (or barrier), coping, backdrop panels, stepped plinth, pilasters.
  const wx0 = endX + wallFront
  const wx1 = endX + wallBack
  if (stepped) {
    const baseTop = deck + 1.0
    poly(
      [
        [wx0, deck],
        [wx1, deck],
        [wx1, baseTop],
        [wx0, baseTop],
      ],
      '#232d5e',
    )
    poly(
      [
        [wx0 + 0.25, baseTop],
        [wx1 + 0.25, baseTop],
        [wx1 + 0.25, wallTop],
        [wx0 + 0.25, wallTop],
      ],
      '#1b2347',
    )
    poly(
      [
        [wx0 - 0.035, baseTop],
        [wx1 + 0.25, baseTop],
        [wx1 + 0.25, baseTop + 0.05],
        [wx0 - 0.035, baseTop + 0.05],
      ],
      '#6a77b5',
    )
  } else {
    poly(
      [
        [wx0, deck],
        [wx1, deck],
        [wx1, wallTop],
        [wx0, wallTop],
      ],
      '#1b2347',
    )
  }
  poly(
    [
      [wx0 - 0.035 + (stepped ? 0.25 : 0), wallTop],
      [wx1 + (stepped ? 0.25 : 0), wallTop],
      [wx1 + (stepped ? 0.25 : 0), wallTop + 0.05],
      [wx0 - 0.035 + (stepped ? 0.25 : 0), wallTop + 0.05],
    ],
    '#6a77b5',
  )
  if (sc.wallEndHeightM !== null) {
    const faceX = endX + 0.045 + (stepped ? 0.25 : 0)
    for (const [a, b] of backdropRows(sc.wallEndHeightM)) {
      poly(
        [
          [faceX - 0.04, deck + a],
          [faceX, deck + a],
          [faceX, deck + b],
          [faceX - 0.04, deck + b],
        ],
        '#5f7ad6',
      )
    }
  }
  if (sc.stands) {
    const back = wallBack + (stepped ? 0.25 : 0)
    poly(
      [
        [endX + back, deck],
        [endX + back + 0.12, deck],
        [endX + back + 0.12, wallTop + 0.05],
        [endX + back, wallTop + 0.05],
      ],
      '#6b7390',
    )
  }
  if (sc.wallEndHeightM !== null) {
    // The continuous lower LED band (existing modules, same ids) at the foot of the wall.
    poly(
      [
        [endX + 0.01, deck + 0.12],
        [endX + 0.045, deck + 0.12],
        [endX + 0.045, deck + 0.95],
        [endX + 0.01, deck + 0.95],
      ],
      '#35d0ee',
    )
  }
  // Sightlines from representative eyes to the near baseline, the centre and the far baseline.
  const hl = venue.court.lengthM / 2
  const targets: [number, string][] = [
    [hl, '#ffb347'],
    [0, '#6ee7b7'],
    [-hl, '#a78bfa'],
  ]
  const groundAt = (x: number): number => {
    let y = -Infinity
    if (x >= wx0 && x <= wx1 + (stepped ? 0.25 : 0)) y = Math.max(y, wallTop + 0.05)
    for (const p of profile) if (x >= p.x0 && x <= p.x1) y = Math.max(y, p.y)
    return y
  }
  const eyes: { tier: number; row: number; label: string }[] = [
    { tier: 0, row: 0, label: 'courtside' },
    { tier: 1, row: 0, label: 'lower row 1' },
    { tier: 1, row: 5, label: 'lower row 6' },
    { tier: 1, row: 11, label: 'lower row 12' },
    { tier: 3, row: 0, label: 'middle row 1' },
  ]
  let blockedRays = 0
  for (const e of eyes) {
    const tier = tiers[e.tier]
    if (!tier) continue
    const xr = endX + (tier.rowFront(e.row) + tier.rowBack(e.row)) / 2
    const ex = xr - 0.1
    const ey = tier.floorAt(e.row, xr) + 0.4 + 0.7
    out.push(`<circle cx="${px(ex).toFixed(1)}" cy="${py(ey).toFixed(1)}" r="3.2" fill="#fff"/>`)
    for (const [tx, color] of targets) {
      let hit = false
      for (let s = 1; s < 400 && !hit; s++) {
        const t = s / 400
        const x = ex + (tx - ex) * t
        const y = ey + (0 - ey) * t
        if (y < groundAt(x) - 1e-6 && x > hl - 0.0) hit = true
        if (x > endX + 0.045 && x < wx1 + 0.3 && y < wallTop + 0.05) hit = true
      }
      if (hit) blockedRays++
      line(ex, ey, tx, 0, hit ? '#ff4d4d' : color, hit ? 1.4 : 0.8, hit ? '' : '3 3')
    }
  }
  // Court target marks and ruler.
  for (const [tx, color] of targets)
    out.push(`<circle cx="${px(tx).toFixed(1)}" cy="${py(0).toFixed(1)}" r="3" fill="${color}"/>`)
  for (let m = Math.ceil(X0 / win.tick) * win.tick; m <= X1; m += win.tick) {
    line(m, Y0, m, Y0 + 0.5, '#7b86a6', 1)
    out.push(
      `<text x="${px(m)}" y="${py(Y0 + 0.9)}" fill="#9aa6c4" font-size="10" text-anchor="middle">${m}</text>`,
    )
  }
  for (let m = 0; m <= yTop; m += win.tick) {
    out.push(`<text x="4" y="${py(m) - 2}" fill="#9aa6c4" font-size="10">${m} m</text>`)
    line(X0, m, X0 + 0.6, m, '#7b86a6', 1)
  }
  const dim = `wall top ${wallH.toFixed(2)} m above deck` + (stepped ? ', stepped plinth' : '')
  const header = `<text x="8" y="16" fill="#e8edf7" font-size="13" font-weight="600">${sc.label}</text><text x="8" y="32" fill="#9aa6c4" font-size="11">${dim}; rays: orange = near baseline, green = centre, purple = far baseline; red = blocked</text>`
  void blockedRays
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui,sans-serif"><rect width="${W}" height="${H}" fill="#070b14"/>${out.join('')}${header}</svg>`
}

// ---- Seat-eye renders ---------------------------------------------------------------------------
const COLOURS: Record<string, Rgb> = {
  courtSurface: [47, 103, 201],
  courtApron: [23, 48, 107],
  courtLine: [242, 245, 255],
  tread: [82, 90, 108],
  riser: [64, 71, 88],
  aisle: [143, 152, 171],
  deck: [70, 77, 94],
  wall: [44, 53, 80],
  structure: [91, 99, 119],
  rail: [201, 209, 227],
  neon: [126, 232, 255],
  trimVip: [139, 75, 214],
  trimSponsor: [214, 71, 154],
  portalGlow: [242, 180, 90],
  ledBoard: [34, 48, 100],
  adLedFace: [38, 62, 130],
  adBillboardFace: [50, 70, 140],
  adFrame: [20, 26, 48],
  adBackdropFace: [78, 108, 196],
  surroundWall: [27, 35, 71],
  surroundTrim: [106, 119, 181],
  net: [22, 26, 40],
  netTape: [240, 240, 240],
}

function eyeView(
  ctx: ReturnType<typeof build>,
  code: string,
  look: [number, number, number],
  file: string,
): void {
  const { layout, model } = ctx
  let index = -1
  for (let i = 0; i < layout.seatCount; i++) {
    if (seatCodeAt(layout, i) === code) {
      index = i
      break
    }
  }
  const x = layout.positionsMm[index * 3]! / 1000
  const y = layout.positionsMm[index * 3 + 1]! / 1000
  const z = layout.positionsMm[index * 3 + 2]! / 1000
  const yaw = angleUnitsToRadians(layout.yaw[index]!)
  const eye: [number, number, number] = [x + Math.sin(yaw) * 0.1, y + 0.7, z + Math.cos(yaw) * 0.1]
  const r = new Raster({ eye, target: look, fovDeg: 78, width: 960, height: 540 }, [14, 22, 48])
  for (const part of model.parts) {
    if (part.group === 'shell' || part.group === 'roof') continue
    const col = COLOURS[part.material]
    if (!col) continue
    const p = part.positions
    for (let k = 0; k + 8 < p.length; k += 9) {
      r.tri(
        [p[k]!, p[k + 1]!, p[k + 2]!],
        [p[k + 3]!, p[k + 4]!, p[k + 5]!],
        [p[k + 6]!, p[k + 7]!, p[k + 8]!],
        col,
      )
    }
  }
  for (let i = 0; i < layout.seatCount; i++) {
    if (i === index) continue
    const sx = layout.positionsMm[i * 3]! / 1000
    const sz = layout.positionsMm[i * 3 + 2]! / 1000
    if (Math.hypot(sx - eye[0], sz - eye[2]) < 0.5) continue
    r.box(
      sx,
      layout.positionsMm[i * 3 + 1]! / 1000 + 0.2,
      sz,
      0.21,
      0.4,
      0.2,
      angleUnitsToRadians(layout.yaw[i]!),
      [58, 160, 255],
    )
  }
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, r.png())
}

// ---- Run ------------------------------------------------------------------------------------------
mkdirSync(OUT, { recursive: true })
const v2Layout = build(SCENARIOS[0]!).layout
const report: Record<string, unknown> = {}
const mdRows: string[] = []
const dimensionRows: string[] = []
for (const sc of SCENARIOS) {
  const ctx = build(sc)
  const { layout, spec, venue, design, model } = ctx
  const perimeter =
    sc.wallEndHeightM === null
      ? ({ kind: 'current' } as const)
      : ({ kind: 'surround', endHeightM: sc.wallEndHeightM } as const)
  const railOpt = design ? { railHeightM: design.railHeightM } : {}
  const analytic = analyzeSightlines(layout, spec, venue, perimeter, railOpt)
  const low = analyzeSightlines(layout, spec, venue, perimeter, { ...railOpt, eyeUpM: 0.6 })
  const targets = courtTargets(venue.court.lengthM, venue.court.widthM)
  const mesh = meshSightlines(layout, model.parts, targets)
  const meshNoBoxes = meshSightlines(
    layout,
    model.parts.filter((p) => p.group !== 'boxes'),
    targets,
  )
  const meshLow = meshSightlines(
    layout,
    model.parts.filter((p) => p.group !== 'boxes'),
    targets,
    { eyeUpM: 0.6 },
  )
  const exceptions =
    analytic.blocked > 0 && analytic.blocked <= 2500
      ? analytic.blockedIndices.map((i) => seatCodeAt(layout, i))
      : undefined
  const tiers = tierGeometries(spec)
  const hx = spec.curve.halfLengthM
  const dims = tiers.map((t) => {
    const slope = (() => {
      let m = 0
      for (let xx = 0; xx < hx + t.outer; xx += 0.05)
        m = Math.max(m, Math.abs(t.floorAt(0, xx + 0.05) - t.floorAt(0, xx)) / 0.05)
      return m
    })()
    return {
      tier: t.band.zone,
      rows: t.rows,
      riserM: t.band.riserM,
      rowDepthM: t.band.rowDepthM,
      firstRowTreadAtEndM: Number(t.floorAt(0, hx + (t.rowFront(0) + t.rowBack(0)) / 2).toFixed(2)),
      lastRowTreadAtEndM: Number(t.floorAt(t.rows - 1, hx + t.outer).toFixed(2)),
      endLiftM: Number((t.band.endLiftM + t.band.baseLiftM).toFixed(2)),
      sideLiftM: Number(t.band.baseLiftM.toFixed(2)),
      maxTerraceSlope: Number(slope.toFixed(3)),
    }
  })
  const deck = courtDeckHeight(spec)
  const wallH = sc.wallEndHeightM
  const first = tiers[0]!
  const minGaps = (() => {
    const g = { belowSuiteM: Infinity, belowMiddleM: Infinity, belowUpperM: Infinity }
    for (let x = 0; x <= hx + 40; x += 0.1) {
      const [, lower, suite, middle, upper] = tiers as [unknown, ...typeof tiers]
      g.belowSuiteM = Math.min(
        g.belowSuiteM,
        suite!.floorAt(0, x) - lower!.floorAt(lower!.rows - 1, x),
      )
      g.belowMiddleM = Math.min(
        g.belowMiddleM,
        middle!.floorAt(0, x) - suite!.floorAt(suite!.rows - 1, x),
      )
      g.belowUpperM = Math.min(
        g.belowUpperM,
        upper!.floorAt(0, x) - middle!.floorAt(middle!.rows - 1, x),
      )
    }
    return {
      belowSuiteM: Number(g.belowSuiteM.toFixed(2)),
      belowMiddleM: Number(g.belowMiddleM.toFixed(2)),
      belowUpperM: Number(g.belowUpperM.toFixed(2)),
    }
  })()
  const structural = {
    minTierWallHeightsM: minGaps,
    wallTopAboveDeckM: wallH ?? 0.95,
    courtsideTreadAtEndAboveDeckM: Number(
      (first.floorAt(0, hx + (first.rowFront(0) + first.rowBack(0)) / 2) - deck).toFixed(2),
    ),
    parapetAboveCourtsideTreadM: Number(
      (
        deck +
        (wallH ?? 0.95) -
        first.floorAt(0, hx + (first.rowFront(0) + first.rowBack(0)) / 2)
      ).toFixed(2),
    ),
    railHeightM: design?.railHeightM ?? 1.05,
    steppedPlinth: design?.steppedBackdrop ?? false,
    pilasterSpacingM: sc.stands ? 3.4 : null,
    tiersRaised: tiers.filter((t) => t.raised).map((t) => t.band.zone),
  }
  const id = identity(layout, v2Layout)
  // Seat distribution by tier: counts are identical; heights are what the design changes.
  const byTier: Record<
    string,
    { seats: number; meanTreadM: number; maxM: number; liftedSeats: number; maxLiftM: number }
  > = {}
  for (let i = 0; i < layout.seatCount; i++) {
    const z = layout.sections[layout.sectionIndex[i]!]!.zone
    const y = layout.positionsMm[i * 3 + 1]! / 1000
    const dy = (layout.positionsMm[i * 3 + 1]! - v2Layout.positionsMm[i * 3 + 1]!) / 1000
    const e = (byTier[z] ??= { seats: 0, meanTreadM: 0, maxM: 0, liftedSeats: 0, maxLiftM: 0 })
    e.seats++
    e.meanTreadM += y
    e.maxM = Math.max(e.maxM, y)
    if (dy > 0.0005) e.liftedSeats++
    e.maxLiftM = Math.max(e.maxLiftM, dy)
  }
  for (const e of Object.values(byTier)) {
    e.meanTreadM = Number((e.meanTreadM / e.seats).toFixed(2))
    e.maxM = Number(e.maxM.toFixed(2))
    e.maxLiftM = Number(e.maxLiftM.toFixed(2))
  }
  // Ring continuity: along every row, height never decreases as |x| grows (so there is no local dip).
  let rowDips = 0
  {
    const groups = new Map<string, { ax: number; y: number }[]>()
    for (let i = 0; i < layout.seatCount; i++) {
      const sec = layout.sections[layout.sectionIndex[i]!]!
      const key = `${sec.zone}:${layout.rowIndex[i]}`
      const arr = groups.get(key) ?? []
      arr.push({ ax: Math.abs(layout.positionsMm[i * 3]!), y: layout.positionsMm[i * 3 + 1]! })
      groups.set(key, arr)
    }
    for (const arr of groups.values()) {
      arr.sort((p, q) => p.ax - q.ax)
      for (let k = 1; k < arr.length; k++) if (arr[k]!.y < arr[k - 1]!.y - 1) rowDips++
    }
  }
  report[sc.key] = {
    label: sc.label,
    sightlines: {
      model: 'analytic: wall + coping + handrails, 16 targets, eye 0.7 m above cushion',
      blocked: analytic.blocked,
      blockedPct: Number(((100 * analytic.blocked) / analytic.seats).toFixed(2)),
      byZone: analytic.blockedByZone,
      byTarget: analytic.blockedByTarget,
      byObstacle: analytic.blockedByObstacle,
      minClearanceM: Number(analytic.minClearanceM.toFixed(3)),
      eyes10cmLowerBlocked: low.blocked,
      exceptions,
    },
    meshSightlines: {
      model:
        'ray cast against the built architecture triangles (terraces, walls, rails, wall, pilasters)',
      excludingHospitalityBoxes: {
        blocked: meshNoBoxes.blocked,
        byZone: meshNoBoxes.blockedByZone,
        byPart: meshNoBoxes.blockedByPart,
        eyes10cmLowerBlocked: meshLow.blocked,
      },
      includingHospitalityBoxes: {
        blocked: mesh.blocked,
        byZone: mesh.blockedByZone,
        byPart: mesh.blockedByPart,
      },
      triangles: mesh.triangles,
    },
    structure: structural,
    tiers: dims,
    identity: id,
    seatDistribution: byTier,
    ringDipsAlongRows: rowDips,
  }
  mdRows.push(
    `| ${sc.key} | ${analytic.blocked} (${((100 * analytic.blocked) / analytic.seats).toFixed(2)}%) | ${low.blocked} | ${meshNoBoxes.blocked} | ${mesh.blocked} | ${analytic.minClearanceM.toFixed(3)} m |`,
  )
  dimensionRows.push(
    `| ${sc.key} | ${structural.wallTopAboveDeckM} | ${structural.courtsideTreadAtEndAboveDeckM} | ${structural.parapetAboveCourtsideTreadM} | ${dims.map((d) => `${d.tier} ${d.endLiftM}`).join(', ')} | ${Math.max(...dims.map((d) => d.maxTerraceSlope))} |`,
  )
  // Cross-section and seat-eye renders.
  writeFileSync(path.join(OUT, `section-${sc.key}.svg`), section(sc, ctx))
  writeFileSync(
    path.join(OUT, `wall-detail-${sc.key}.svg`),
    section(sc, ctx, { x0: 19.8, x1: 27, scale: 110, yMax: 5, tick: 1 }),
  )
  const looks: [string, [number, number, number]][] = [
    ['centre', [0, 0.3, 0]],
    ['baseline', [hx - 9.1, 0, 0]],
  ]
  const seats: [string, string][] = [
    ['courtside', 'AAS-C01-A-12'],
    ['lower-front', 'AAS-L01-A-14'],
    ['lower-back', 'AAS-L02-L-02'],
  ]
  for (const [seatName, code] of seats) {
    for (const [lookName, look] of looks) {
      eyeView(ctx, code, look, path.join(OUT, `eye-${sc.key}-${seatName}-${lookName}.png`))
    }
  }
  console.log(
    `${sc.key}: analytic ${analytic.blocked}, mesh (no boxes) ${meshNoBoxes.blocked}, mesh (all) ${mesh.blocked}`,
  )
}

writeFileSync(path.join(OUT, 'comparison.json'), JSON.stringify(report, null, 2))
const md = `# Raised end stands: A / B / C

| Scenario | Blocked (analytic, 16 targets) | Eyes 10 cm lower | Mesh ray cast, no boxes | Mesh ray cast, incl. hospitality boxes | Min clearance |
| --- | --- | --- | --- | --- | --- |
${mdRows.join('\n')}

| Scenario | Wall top above deck (m) | Courtside tread at the end above deck (m) | Parapet above courtside tread (m) | Lift at the end by tier (m) | Steepest terrace slope |
| --- | --- | --- | --- | --- | --- |
${dimensionRows.join('\n')}
`
writeFileSync(path.join(OUT, 'report.md'), md)
console.log(md)

if (args.has('--lock')) {
  const lock: Record<string, unknown> = {}
  for (const s of ['A'] as const) {
    for (const shape of ['rounded_rect', 'octagon'] as const) {
      const v = createArthurAsheVenue({ shape, stands: s })
      const l = generateSeatLayout({ venue: v.venue, spec: v.spec, identityFrom: approvedLayout })
      lock[`${s}-${shape}`] = {
        hash: l.hash,
        identityHash: l.identityHash,
        seatCount: l.seatCount,
        layoutVersion: l.layoutVersion,
      }
    }
  }
  writeFileSync(LOCK, JSON.stringify(lock, null, 2) + '\n')
  console.log(`wrote ${path.relative(root, LOCK)}`)
}
if (args.has('--docs')) {
  mkdirSync(DOCS, { recursive: true })
  for (const f of readdirSync(OUT)) copyFileSync(path.join(OUT, f), path.join(DOCS, f))
  console.log(`copied to ${path.relative(root, DOCS)}`)
}
