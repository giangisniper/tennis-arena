import { offsetCurve, pointAtArc, type PlanCurve } from '@/domain/venue/curve'
import { MeshBuilder, type Vec3 } from './mesh-builder'

/**
 * Sweeping profiles around the venue's plan curve.
 *
 * Every row of seats in the layout is the reference curve offset outward by a distance, so a
 * stand's terraces, walls and rails are the same operation: take a profile (a polyline of
 * (offset, height) pairs) and sweep it along the closed curve. Using the layout's own curve keeps
 * the architecture exactly concentric with the seats it carries.
 */
export type ProfilePoint = readonly [offset: number, y: number]

export interface RingFrame {
  readonly x: number
  readonly z: number
  /** Unit outward normal. */
  readonly nx: number
  readonly nz: number
  /**
   * Direction a row's displacement takes per metre of offset (the section-boundary ray). Equal to the
   * normal on parallel-offset curves; longer and tilted on the chamfers of a mitered curve. Frames
   * that do not come from a curve parameter (pointsAlongRing) omit it, meaning "the normal".
   */
  readonly wx?: number
  readonly wz?: number
}

/**
 * Curve parameters (0..1, closed: first = 0, last = 1) at which a ring is sampled. Straight edges
 * need only their end points; corners are subdivided so they stay round at any offset.
 */
export function ringParameters(curve: PlanCurve, cornerSegments = 24): number[] {
  const us: number[] = []
  if (curve.nodeU) return [...curve.nodeU] // a mitered curve: keep every node (fillets, stretches)
  if (curve.landmarks.length === 0) {
    const n = Math.max(64, cornerSegments * 8)
    for (let i = 0; i <= n; i++) us.push(i / n)
    return us
  }
  for (const landmark of curve.landmarks) {
    const parts = landmark.kind === 'corner' ? cornerSegments : 1
    for (let i = 0; i < parts; i++) {
      us.push(landmark.u0 + ((landmark.u1 - landmark.u0) * i) / parts)
    }
  }
  us.push(1)
  return us
}

/** Position and outward normal on the reference curve at parameter u, displaced by `offset`. */
export function frameAtU(curve: PlanCurve, u: number, offset: number): RingFrame {
  const wrapped = ((u % 1) + 1) % 1
  const N = curve.samples
  const position = wrapped * N
  const i = Math.min(N - 1, Math.floor(position))
  const t = position - i
  const lerp = (a: Float64Array): number => a[i]! + t * (a[i + 1]! - a[i]!)
  let nx = lerp(curve.nx)
  let nz = lerp(curve.nz)
  const norm = Math.hypot(nx, nz) || 1
  nx /= norm
  nz /= norm
  if (curve.parallel) {
    return {
      x: lerp(curve.x) + offset * nx,
      z: lerp(curve.z) + offset * nz,
      nx,
      nz,
      wx: nx,
      wz: nz,
    }
  }
  const wx = lerp(curve.wx)
  const wz = lerp(curve.wz)
  return { x: lerp(curve.x) + offset * wx, z: lerp(curve.z) + offset * wz, nx, nz, wx, wz }
}

/** Samples of the ring at one offset, cached, for repeated sweeps at the same distance. */
export class RingSampler {
  private readonly cache = new Map<number, { x: Float64Array; z: Float64Array }>()

  readonly curve: PlanCurve
  readonly us: readonly number[]

  constructor(curve: PlanCurve, us: readonly number[]) {
    this.curve = curve
    this.us = us
  }

  points(offset: number): { readonly x: Float64Array; readonly z: Float64Array } {
    let ring = this.cache.get(offset)
    if (!ring) {
      const x = new Float64Array(this.us.length)
      const z = new Float64Array(this.us.length)
      this.us.forEach((u, i) => {
        const f = frameAtU(this.curve, u, offset)
        x[i] = f.x
        z[i] = f.z
      })
      ring = { x, z }
      this.cache.set(offset, ring)
    }
    return ring
  }
}

/**
 * Sweeps a profile once around the whole ring: each consecutive profile pair becomes a continuous
 * band of quads. Pass a two-point profile for a flat strip or a wall.
 */
export function sweepRing(
  builder: MeshBuilder,
  ring: RingSampler,
  profile: readonly ProfilePoint[],
): void {
  for (let j = 0; j + 1 < profile.length; j++) {
    const [oa, ya] = profile[j]!
    const [ob, yb] = profile[j + 1]!
    const a = ring.points(oa)
    const b = ring.points(ob)
    for (let i = 0; i + 1 < ring.us.length; i++) {
      builder.quad(
        [a.x[i]!, ya, a.z[i]!],
        [b.x[i]!, yb, b.z[i]!],
        [b.x[i + 1]!, yb, b.z[i + 1]!],
        [a.x[i + 1]!, ya, a.z[i + 1]!],
      )
    }
  }
}

/** Closed rectangular tube section swept around the ring (rails, ring beams). */
export function sweepRect(
  builder: MeshBuilder,
  ring: RingSampler,
  offset: number,
  y: number,
  halfWidth: number,
  halfHeight: number,
): void {
  const corners: ProfilePoint[] = [
    [offset - halfWidth, y - halfHeight],
    [offset + halfWidth, y - halfHeight],
    [offset + halfWidth, y + halfHeight],
    [offset - halfWidth, y + halfHeight],
    [offset - halfWidth, y - halfHeight],
  ]
  sweepRing(builder, ring, corners)
}

/**
 * Sweeps a profile along a sub-span [u0, u1] of the ring (u1 may be less than u0 for a span that
 * wraps past 1). Uses `steps` straight chords, enough for rounded corners.
 */
export function sweepSpan(
  builder: MeshBuilder,
  curve: PlanCurve,
  u0: number,
  u1: number,
  steps: number,
  profile: readonly ProfilePoint[],
): void {
  const end = u1 > u0 ? u1 : u1 + 1
  for (let j = 0; j + 1 < profile.length; j++) {
    const [oa, ya] = profile[j]!
    const [ob, yb] = profile[j + 1]!
    for (let k = 0; k < steps; k++) {
      const ua = u0 + ((end - u0) * k) / steps
      const ub = u0 + ((end - u0) * (k + 1)) / steps
      const a0 = frameAtU(curve, ua, oa)
      const a1 = frameAtU(curve, ub, oa)
      const b0 = frameAtU(curve, ua, ob)
      const b1 = frameAtU(curve, ub, ob)
      builder.quad([a0.x, ya, a0.z], [b0.x, yb, b0.z], [b1.x, yb, b1.z], [a1.x, ya, a1.z])
    }
  }
}

/**
 * A flat ribbon of constant width between two profile points at one position on the ring:
 * stair strips, fins, beams and doorways. `halfWidth` is measured along the ring tangent.
 */
export function ribbon(
  builder: MeshBuilder,
  frame: RingFrame,
  from: ProfilePoint,
  to: ProfilePoint,
  halfWidth: number,
): void {
  const tx = -frame.nz
  const tz = frame.nx
  const wx = frame.wx ?? frame.nx
  const wz = frame.wz ?? frame.nz
  const at = (offset: number, y: number, side: number): Vec3 => [
    frame.x + offset * wx + side * halfWidth * tx,
    y,
    frame.z + offset * wz + side * halfWidth * tz,
  ]
  // `frame` is on the reference curve; offsets are relative to it.
  builder.quad(
    at(from[0], from[1], -1),
    at(to[0], to[1], -1),
    at(to[0], to[1], 1),
    at(from[0], from[1], 1),
  )
}

/** Evenly spaced points (by arc length) around the ring at an offset, for posts, fins and lights. */
export function pointsAlongRing(
  curve: PlanCurve,
  offset: number,
  spacingM: number,
  phase = 0,
): RingFrame[] {
  const oc = offsetCurve(curve, offset)
  const count = Math.max(1, Math.round(oc.length / spacingM))
  const frames: RingFrame[] = []
  for (let i = 0; i < count; i++) {
    const p = pointAtArc(oc, ((i + phase) / count) * oc.length)
    frames.push({ x: p.x, z: p.z, nx: p.nx, nz: p.nz })
  }
  return frames
}

/** Yaw (about +Y) that points a box's local +Z along the outward normal. */
export function yawOfNormal(frame: Pick<RingFrame, 'nx' | 'nz'>): number {
  return Math.atan2(frame.nx, frame.nz)
}
