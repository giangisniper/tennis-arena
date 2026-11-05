import { angleUnitsToRadians } from '@/domain/seats/transform'
import { buildCurve, offsetCurve, pointAtU, type PlanCurve } from '@/domain/venue/curve'
import type { VenueDefinition } from '@/domain/venue/definition'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import type { SeatZone } from '@/domain/seats/enums'
import type { SeatLayoutBody } from '@/domain/seats/layout'
import { RAIL_HEIGHT } from './architecture/bowls'
import { SURROUND_BACK_M, SURROUND_FRONT_M, surroundHeightAt } from './architecture/court-surround'
import { ringParameters } from './ring'
import { courtDeckHeight, tierGeometries } from './tiers'

/**
 * Sightline analysis: which seats can see which parts of the court?
 *
 * Eyes are realistic: a seated eye is 0.7 m above the cushion centre (1.1 m above the tread) and
 * 0.1 m in front of it. Each seat is tested against 16 court targets, not just the centre; a seat
 * is BLOCKED if ANY target is hidden, and the report says which. Obstacles are the court wall with
 * its coping (solid: anything below its top is hidden) and the tier handrails (thin bars at their
 * true heights). Terraces and heads of other spectators are not modelled (the rake is steeper than
 * any sightline here), and the net and umpire chair are part of play, not architecture.
 */
export const SEATED_EYE_UP_M = 0.7
export const SEATED_EYE_FORWARD_M = 0.1
/** Coping on top of the court wall. */
export const WALL_COPING_M = 0.05
/** A handrail bar is this thick (metres, vertical). */
export const RAIL_BAR_M = 0.05

export interface CourtTarget {
  readonly id: string
  readonly label: string
  readonly x: number
  readonly y: number
  readonly z: number
}

/** The 16 targets: baselines, centre, service lines, court corners and the net. */
export function courtTargets(courtLengthM: number, courtWidthM: number): CourtTarget[] {
  const hx = courtLengthM / 2
  const hz = courtWidthM / 2
  const service = 6.4
  const singles = 8.23 / 2
  const t = (id: string, label: string, x: number, y: number, z: number): CourtTarget => ({
    id,
    label,
    x,
    y,
    z,
  })
  return [
    t('baseline-e', 'East baseline centre', hx, 0, 0),
    t('baseline-w', 'West baseline centre', -hx, 0, 0),
    t('centre', 'Court centre', 0, 0, 0),
    t('service-e', 'East service line centre (T)', service, 0, 0),
    t('service-w', 'West service line centre (T)', -service, 0, 0),
    t('service-e-n', 'East service line, north singles', service, 0, -singles),
    t('service-e-s', 'East service line, south singles', service, 0, singles),
    t('service-w-n', 'West service line, north singles', -service, 0, -singles),
    t('service-w-s', 'West service line, south singles', -service, 0, singles),
    t('corner-e-n', 'North-east court corner', hx, 0, -hz),
    t('corner-e-s', 'South-east court corner', hx, 0, hz),
    t('corner-w-n', 'North-west court corner', -hx, 0, -hz),
    t('corner-w-s', 'South-west court corner', -hx, 0, hz),
    t('net-n', 'Net post (north), top', 0, 1.07, -(hz + 0.914)),
    t('net-s', 'Net post (south), top', 0, 1.07, hz + 0.914),
    t('net-centre', 'Net centre, top', 0, 0.914, 0),
  ]
}

interface Obstacle {
  readonly id: string
  readonly kind: 'solid' | 'bar'
  /** Offsets (from the apron boundary) of the planes the ray must clear. */
  readonly offsets: readonly number[]
  /** Absolute height of the top at plan x. */
  readonly topAt: (x: number) => number
}

export interface PerimeterModel {
  /** "current": the 0.95 m barrier with its LED rail; "surround": the variable-height court wall. */
  readonly kind: 'current' | 'surround'
  readonly endHeightM?: number
}

export interface SightlineReport {
  readonly seats: number
  readonly targets: readonly CourtTarget[]
  /** Seats for which at least one target is hidden. */
  readonly blocked: number
  readonly blockedByZone: Readonly<Record<SeatZone, number>>
  /** Seats that cannot see each target, by target id. */
  readonly blockedByTarget: Readonly<Record<string, number>>
  /** Seats blocked by each obstacle (first obstacle that hides any target). */
  readonly blockedByObstacle: Readonly<Record<string, number>>
  readonly blockedIndices: readonly number[]
  /** Smallest clearance (metres) of any visible ray over its obstacle, for margin reporting. */
  readonly minClearanceM: number
  /** The visible ray with the least clearance: which seat, target and obstacle set `minClearanceM`. */
  readonly tightest: {
    readonly seat: number
    readonly target: string
    readonly obstacle: string
  } | null
}

export function buildObstacles(
  spec: LayoutSpec,
  perimeter: PerimeterModel,
  railHeightM: number = RAIL_HEIGHT,
): Obstacle[] {
  const deck = courtDeckHeight(spec)
  const hx = spec.curve.halfLengthM
  const tiers = tierGeometries(spec)
  const obstacles: Obstacle[] = []
  if (perimeter.kind === 'current') {
    obstacles.push({
      id: 'court-barrier',
      kind: 'solid',
      offsets: [0.06, 0.18],
      topAt: () => deck + 1.03,
    })
  } else {
    obstacles.push({
      id: 'court-wall',
      kind: 'solid',
      offsets: [SURROUND_FRONT_M, SURROUND_BACK_M],
      topAt: (x) => deck + surroundHeightAt(x, hx, perimeter.endHeightM) + WALL_COPING_M,
    })
  }
  tiers.forEach((tier, k) => {
    if (k === 0 || tier.band.zone === 'suite') return
    obstacles.push({
      id: `rail-${tier.band.zone}`,
      kind: 'bar',
      offsets: [tier.inner + 0.05],
      topAt: (x) => tier.floorAt(0, x) + railHeightM,
    })
  })
  return obstacles
}

function ringPolyline(curve: PlanCurve, offset: number): { x: Float64Array; z: Float64Array } {
  const us = ringParameters(curve, 18)
  const x = new Float64Array(us.length)
  const z = new Float64Array(us.length)
  us.forEach((u, i) => {
    const p = pointAtU(curve, u, offset)
    x[i] = p.x
    z[i] = p.z
  })
  return { x, z }
}

export function analyzeSightlines(
  layout: Pick<SeatLayoutBody, 'seatCount' | 'positionsMm' | 'yaw' | 'sections' | 'sectionIndex'>,
  spec: LayoutSpec,
  venue: Pick<VenueDefinition, 'court'>,
  perimeter: PerimeterModel,
  options: { readonly railHeightM?: number; readonly eyeUpM?: number } = {},
): SightlineReport {
  const curve = buildCurve(
    spec.curve.kind === 'chamfered_rect' ? spec.curve : { ...spec.curve, samples: 2048 },
  )
  const targets = courtTargets(venue.court.lengthM, venue.court.widthM)
  const obstacles = buildObstacles(spec, perimeter, options.railHeightM)
  const rings = obstacles.map((o) => o.offsets.map((off) => ringPolyline(curve, off)))
  void offsetCurve

  const blockedByZone: Record<SeatZone, number> = {
    courtside: 0,
    lower: 0,
    suite: 0,
    middle: 0,
    upper: 0,
  }
  const blockedByTarget: Record<string, number> = Object.fromEntries(targets.map((t) => [t.id, 0]))
  const blockedByObstacle: Record<string, number> = Object.fromEntries(
    obstacles.map((o) => [o.id, 0]),
  )
  const blockedIndices: number[] = []
  let minClearance = Infinity
  let tightest: SightlineReport['tightest'] = null

  for (let i = 0; i < layout.seatCount; i++) {
    const yaw = angleUnitsToRadians(layout.yaw[i]!)
    const ex = layout.positionsMm[i * 3]! / 1000 + Math.sin(yaw) * SEATED_EYE_FORWARD_M
    const ey = layout.positionsMm[i * 3 + 1]! / 1000 + (options.eyeUpM ?? SEATED_EYE_UP_M)
    const ez = layout.positionsMm[i * 3 + 2]! / 1000 + Math.cos(yaw) * SEATED_EYE_FORWARD_M
    let seatBlocked = false
    let firstObstacle: string | null = null
    for (const target of targets) {
      const dx = target.x - ex
      const dz = target.z - ez
      let hidden = false
      for (let o = 0; o < obstacles.length && !hidden; o++) {
        const obstacle = obstacles[o]!
        for (const ring of rings[o]!) {
          for (let k = 0; k + 1 < ring.x.length; k++) {
            const ax = ring.x[k]!
            const az = ring.z[k]!
            const sx = ring.x[k + 1]! - ax
            const sz = ring.z[k + 1]! - az
            const denom = dx * sz - dz * sx
            if (Math.abs(denom) < 1e-12) continue
            const t = ((ax - ex) * sz - (az - ez) * sx) / denom
            const u = ((ax - ex) * dz - (az - ez) * dx) / denom
            if (t < 0 || t > 1 || u < 0 || u > 1) continue
            const rayY = ey + t * (target.y - ey)
            const top = obstacle.topAt(ex + t * dx)
            if (obstacle.kind === 'solid') {
              if (rayY < top) {
                hidden = true
                if (!firstObstacle) firstObstacle = obstacle.id
              } else if (rayY - top < minClearance) {
                minClearance = rayY - top
                tightest = { seat: i, target: target.id, obstacle: obstacle.id }
              }
            } else if (rayY <= top && rayY >= top - RAIL_BAR_M) {
              hidden = true
              if (!firstObstacle) firstObstacle = obstacle.id
            }
            break // a ray crosses a convex ring once
          }
          if (hidden) break
        }
      }
      if (hidden) {
        seatBlocked = true
        blockedByTarget[target.id]!++
      }
    }
    if (seatBlocked) {
      blockedIndices.push(i)
      blockedByZone[layout.sections[layout.sectionIndex[i]!]!.zone]++
      if (firstObstacle) blockedByObstacle[firstObstacle]!++
    }
  }
  return {
    seats: layout.seatCount,
    targets,
    blocked: blockedIndices.length,
    blockedByZone,
    blockedByTarget,
    blockedByObstacle,
    blockedIndices,
    minClearanceM: minClearance === Infinity ? 0 : minClearance,
    tightest,
  }
}
