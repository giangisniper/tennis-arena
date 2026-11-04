import {
  SEAT_INVENTORIES,
  SEAT_TIERS,
  SEAT_ZONES,
  inventoryFromCode,
  tierFromCode,
  type SeatInventory,
  type SeatTier,
  type SeatZone,
} from './enums.ts'
import { deriveSeatId } from './ids.ts'
import { layoutBounds, seatCodeAt, type LayoutBounds, type SeatLayoutBody } from './layout.ts'
import { ANGLE_UNITS_PER_TURN } from './transform.ts'

/**
 * Independent quality checks on a layout (generated or decoded): the evidence behind "valid".
 * Nothing here trusts the generator.
 */
export interface DistributionTargetsLike {
  readonly totalSeats: number
  readonly totalTolerancePct: number
  readonly tiers: Partial<
    Record<SeatTier, { readonly seats: number; readonly tolerancePct: number }>
  >
}

export interface AnalyzeOptions {
  /** Court size; seats inside the court area (plus a 1 m margin) are invalid. */
  readonly court?: { readonly lengthM: number; readonly widthM: number }
  /** Also derive every seat UUID and check uniqueness (slower: one SHA-256 per seat). */
  readonly verifyIds?: boolean
  /** Minimum allowed distance between seat centres. Default 0.42 m. */
  readonly minSeparationM?: number
  /** Largest allowed angle between a seat's facing and the direction to the court centre. */
  readonly maxFacingAngleDeg?: number
  readonly targets?: DistributionTargetsLike
  readonly maxExamples?: number
}

export interface DistributionRow {
  readonly tier: SeatTier
  readonly target: number
  readonly actual: number
  readonly deviationPct: number
  readonly withinTolerance: boolean
}

export interface LayoutReport {
  readonly seatCount: number
  readonly sectionCount: number
  readonly countsByTier: Readonly<Record<SeatTier, number>>
  readonly countsByInventory: Readonly<Record<SeatInventory, number>>
  readonly countsByZone: Readonly<Record<SeatZone, number>>
  readonly duplicates: { readonly codes: number; readonly ids: number | null }
  readonly invalidTransforms: { readonly count: number; readonly examples: readonly string[] }
  readonly overlaps: {
    readonly pairs: number
    readonly examples: readonly string[]
    /** Smallest centre-to-centre distance between any two seats, metres. */
    readonly minNeighbourM: number
  }
  readonly membership: { readonly outsideSection: number; readonly examples: readonly string[] }
  readonly bounds: LayoutBounds
  readonly distribution: {
    readonly checked: boolean
    readonly totalActual: number
    readonly totalTarget: number | null
    readonly totalDeviationPct: number | null
    readonly tiers: readonly DistributionRow[]
    readonly ok: boolean
  }
  /** True when there are no duplicates, invalid transforms, overlaps or membership errors, and the distribution (if targets were given) is within tolerance. */
  readonly ok: boolean
}

function zeroRecord<K extends string>(keys: readonly K[]): Record<K, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<K, number>
}

/** Even-odd point-in-polygon on a flat [x, z, ...] outline. */
function insideOutline(x: number, z: number, outline: readonly number[]): boolean {
  let inside = false
  const n = outline.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = outline[i * 2]!
    const zi = outline[i * 2 + 1]!
    const xj = outline[j * 2]!
    const zj = outline[j * 2 + 1]!
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function analyzeLayout(layout: SeatLayoutBody, options: AnalyzeOptions = {}): LayoutReport {
  const maxExamples = options.maxExamples ?? 5
  const minSeparationMm = Math.round((options.minSeparationM ?? 0.42) * 1000)
  const maxFacing = ((options.maxFacingAngleDeg ?? 80) * Math.PI) / 180
  const n = layout.seatCount
  const p = layout.positionsMm

  const countsByTier = zeroRecord(SEAT_TIERS)
  const countsByInventory = zeroRecord(SEAT_INVENTORIES)
  const countsByZone = zeroRecord(SEAT_ZONES)
  for (let i = 0; i < n; i++) {
    countsByTier[tierFromCode(layout.tier[i]!)!]++
    countsByInventory[inventoryFromCode(layout.inventory[i]!)!]++
    countsByZone[layout.sections[layout.sectionIndex[i]!]!.zone]++
  }

  // Duplicates.
  const codes = new Set<string>()
  let duplicateCodes = 0
  for (let i = 0; i < n; i++) {
    const code = seatCodeAt(layout, i)
    if (codes.has(code)) duplicateCodes++
    codes.add(code)
  }
  let duplicateIds: number | null = null
  if (options.verifyIds) {
    const ids = new Set<string>()
    duplicateIds = 0
    for (const code of codes) {
      const id = deriveSeatId(layout.venueId, code)
      if (ids.has(id)) duplicateIds++
      ids.add(id)
    }
  }

  // Transform plausibility.
  const invalidExamples: string[] = []
  let invalidCount = 0
  const halfLengthMm = options.court ? (options.court.lengthM / 2 + 1) * 1000 : 0
  const halfWidthMm = options.court ? (options.court.widthM / 2 + 1) * 1000 : 0
  const flag = (i: number, why: string) => {
    invalidCount++
    if (invalidExamples.length < maxExamples)
      invalidExamples.push(`${seatCodeAt(layout, i)}: ${why}`)
  }
  for (let i = 0; i < n; i++) {
    const x = p[i * 3]!
    const y = p[i * 3 + 1]!
    const z = p[i * 3 + 2]!
    if (Math.abs(x) > 1_000_000 || Math.abs(z) > 1_000_000 || y < -1000 || y > 400_000) {
      flag(i, 'position out of range')
      continue
    }
    const pitch = layout.pitch[i]!
    if (Math.abs(pitch) > ANGLE_UNITS_PER_TURN / 6) {
      flag(i, 'rake angle above 60 degrees')
      continue
    }
    if (options.court && Math.abs(x) < halfLengthMm && Math.abs(z) < halfWidthMm) {
      flag(i, 'inside the court area')
      continue
    }
    const distance = Math.hypot(x, z)
    if (distance > 1000) {
      const yaw = (layout.yaw[i]! / ANGLE_UNITS_PER_TURN) * Math.PI * 2
      const dot = (Math.sin(yaw) * -x + Math.cos(yaw) * -z) / distance
      if (Math.acos(Math.min(1, Math.max(-1, dot))) > maxFacing) flag(i, 'does not face the court')
    }
  }

  // Overlaps and nearest neighbour, using a uniform grid (O(n)).
  const cell = Math.max(minSeparationMm, 1000)
  const grid = new Map<number, number[]>()
  const keyOf = (cx: number, cz: number) => (cx + 8192) * 16384 + (cz + 8192)
  for (let i = 0; i < n; i++) {
    const key = keyOf(Math.floor(p[i * 3]! / cell), Math.floor(p[i * 3 + 2]! / cell))
    const bucket = grid.get(key)
    if (bucket) bucket.push(i)
    else grid.set(key, [i])
  }
  let overlapPairs = 0
  const overlapExamples: string[] = []
  let minNeighbourSq = Infinity
  for (let i = 0; i < n; i++) {
    const x = p[i * 3]!
    const y = p[i * 3 + 1]!
    const z = p[i * 3 + 2]!
    const cx = Math.floor(x / cell)
    const cz = Math.floor(z / cell)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const bucket = grid.get(keyOf(cx + dx, cz + dz))
        if (!bucket) continue
        for (const j of bucket) {
          if (j <= i) continue
          const ex = x - p[j * 3]!
          const ey = y - p[j * 3 + 1]!
          const ez = z - p[j * 3 + 2]!
          const d2 = ex * ex + ey * ey + ez * ez
          if (d2 < minNeighbourSq) minNeighbourSq = d2
          if (d2 < minSeparationMm * minSeparationMm) {
            overlapPairs++
            if (overlapExamples.length < maxExamples) {
              overlapExamples.push(`${seatCodeAt(layout, i)} / ${seatCodeAt(layout, j)}`)
            }
          }
        }
      }
    }
  }

  // Section membership: each seat must lie inside its own section outline.
  let outside = 0
  const outsideExamples: string[] = []
  for (let i = 0; i < n; i++) {
    const section = layout.sections[layout.sectionIndex[i]!]!
    if (!insideOutline(p[i * 3]!, p[i * 3 + 2]!, section.outlineMm)) {
      outside++
      if (outsideExamples.length < maxExamples) outsideExamples.push(seatCodeAt(layout, i))
    }
  }

  // Distribution against targets.
  const rows: DistributionRow[] = []
  let distributionOk = true
  let totalDeviationPct: number | null = null
  const targets = options.targets
  if (targets) {
    totalDeviationPct = (Math.abs(n - targets.totalSeats) / targets.totalSeats) * 100
    if (totalDeviationPct > targets.totalTolerancePct) distributionOk = false
    for (const tier of SEAT_TIERS) {
      const target = targets.tiers[tier]
      if (!target) continue
      const actual = countsByTier[tier]
      const deviationPct =
        target.seats === 0
          ? actual === 0
            ? 0
            : 100
          : (Math.abs(actual - target.seats) / target.seats) * 100
      const withinTolerance = deviationPct <= target.tolerancePct
      if (!withinTolerance) distributionOk = false
      rows.push({ tier, target: target.seats, actual, deviationPct, withinTolerance })
    }
  }

  const ok =
    duplicateCodes === 0 &&
    (duplicateIds ?? 0) === 0 &&
    invalidCount === 0 &&
    overlapPairs === 0 &&
    outside === 0 &&
    distributionOk

  return {
    seatCount: n,
    sectionCount: layout.sections.length,
    countsByTier,
    countsByInventory,
    countsByZone,
    duplicates: { codes: duplicateCodes, ids: duplicateIds },
    invalidTransforms: { count: invalidCount, examples: invalidExamples },
    overlaps: {
      pairs: overlapPairs,
      examples: overlapExamples,
      minNeighbourM: Number.isFinite(minNeighbourSq) ? Math.sqrt(minNeighbourSq) / 1000 : Infinity,
    },
    membership: { outsideSection: outside, examples: outsideExamples },
    bounds: layoutBounds(layout),
    distribution: {
      checked: targets !== undefined,
      totalActual: n,
      totalTarget: targets?.totalSeats ?? null,
      totalDeviationPct,
      tiers: rows,
      ok: distributionOk,
    },
    ok,
  }
}
