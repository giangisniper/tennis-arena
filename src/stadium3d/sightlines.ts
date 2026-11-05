import { buildCurve, offsetCurve } from '@/domain/venue/curve'
import type { SeatZone } from '@/domain/seats/enums'
import type { SeatLayoutBody } from '@/domain/seats/layout'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import { courtDeckHeight } from './tiers'

/** Height of a seated eye above the cushion centre, metres (the cushion is 0.4 m above its tread). */
export const SEATED_EYE_ABOVE_CUSHION_M = 0.7

export interface SightlineResult {
  readonly seats: number
  /** Seats whose line to the target passes through the wall. */
  readonly blocked: number
  readonly blockedByZone: Readonly<Record<SeatZone, number>>
  /** Layout indices of the blocked seats. */
  readonly blockedIndices: readonly number[]
}

/**
 * Which seats lose their direct view of a point on the court (default: the court centre, at court
 * level) because of the court-surround wall?
 *
 * The wall is the band between two offsets of the apron boundary; its top is `wallTopAt(x)` metres
 * above the deck. For each seat the line from the seated eye to the target is intersected, in plan,
 * with the middle of the band; the seat is blocked if the line is lower than the wall top there.
 * Seats are NOT changed in any way: this only measures.
 */
export function measureSightlines(
  layout: Pick<SeatLayoutBody, 'seatCount' | 'positionsMm' | 'sections' | 'sectionIndex'>,
  spec: LayoutSpec,
  wall: {
    readonly frontM: number
    readonly backM: number
    readonly wallTopAt: (x: number) => number
  },
  target: readonly [number, number, number] = [0, 0, 0],
): SightlineResult {
  const curve = buildCurve(
    spec.curve.kind === 'chamfered_rect'
      ? spec.curve
      : { ...spec.curve, samples: Math.min(spec.curve.samples, 2048) },
  )
  const ring = offsetCurve(curve, (wall.frontM + wall.backM) / 2)
  const deck = courtDeckHeight(spec)
  const n = ring.x.length
  const zones: Record<SeatZone, number> = { courtside: 0, lower: 0, suite: 0, middle: 0, upper: 0 }
  const blockedIndices: number[] = []

  for (let i = 0; i < layout.seatCount; i++) {
    const ex = layout.positionsMm[i * 3]! / 1000
    const ey = layout.positionsMm[i * 3 + 1]! / 1000 + SEATED_EYE_ABOVE_CUSHION_M
    const ez = layout.positionsMm[i * 3 + 2]! / 1000
    const dx = target[0] - ex
    const dz = target[2] - ez
    let blocked = false
    for (let k = 0; k + 1 < n && !blocked; k++) {
      const ax = ring.x[k]!
      const az = ring.z[k]!
      const bx = ring.x[k + 1]!
      const bz = ring.z[k + 1]!
      const sx = bx - ax
      const sz = bz - az
      const denom = dx * sz - dz * sx
      if (Math.abs(denom) < 1e-12) continue
      // Ray: e + t d, segment: a + u s.
      const t = ((ax - ex) * sz - (az - ez) * sx) / denom
      const u = ((ax - ex) * dz - (az - ez) * dx) / denom
      if (t < 0 || t > 1 || u < 0 || u > 1) continue
      const hitX = ex + t * dx
      const rayY = ey + t * (target[1] - ey)
      if (rayY < deck + wall.wallTopAt(hitX)) blocked = true
    }
    if (blocked) {
      blockedIndices.push(i)
      zones[layout.sections[layout.sectionIndex[i]!]!.zone]++
    }
  }
  return {
    seats: layout.seatCount,
    blocked: blockedIndices.length,
    blockedByZone: zones,
    blockedIndices,
  }
}
