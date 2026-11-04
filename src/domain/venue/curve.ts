import type { Stand } from '../seats/enums.ts'
import type { CurveSpec } from './layout-spec.ts'

/**
 * Closed convex plan curves, sampled densely and parameterised by arc length.
 *
 * Orientation: the curve starts at the north end of the east straight edge (rounded rectangle) or
 * on the +X axis (superellipse) and runs E -> S -> W -> N, i.e. clockwise seen from above (+Y).
 * The normal at every sample is the unit OUTWARD normal. A seating row is the curve offset by a
 * distance d along those normals, so rows are exact parallel curves (constant row depth) and all
 * tiers share the same radial fan, which lets sections line up across tiers.
 */
export interface CurveLandmark {
  readonly stand: Stand
  readonly kind: 'straight' | 'corner'
  /** Fractions of the curve length, 0 <= u0 < u1 <= 1. */
  readonly u0: number
  readonly u1: number
}

export interface PlanCurve {
  readonly spec: CurveSpec
  readonly samples: number
  /** Length of the reference curve in metres. */
  readonly length: number
  /** samples + 1 points; the last equals the first. */
  readonly x: Float64Array
  readonly z: Float64Array
  readonly nx: Float64Array
  readonly nz: Float64Array
  /** Named stand spans (rounded rectangle only; empty otherwise). */
  readonly landmarks: readonly CurveLandmark[]
}

type RoundedRect = Extract<CurveSpec, { kind: 'rounded_rect' }>
type Superellipse = Extract<CurveSpec, { kind: 'superellipse' }>

interface RectSegment {
  readonly stand: Stand
  readonly kind: 'straight' | 'corner'
  readonly length: number
}

function roundedRectSegments(spec: RoundedRect): readonly RectSegment[] {
  const edgeEW = 2 * (spec.halfWidthM - spec.cornerRadiusM)
  const edgeNS = 2 * (spec.halfLengthM - spec.cornerRadiusM)
  const arc = (Math.PI * spec.cornerRadiusM) / 2
  return [
    { stand: 'E', kind: 'straight', length: edgeEW },
    { stand: 'SE', kind: 'corner', length: arc },
    { stand: 'S', kind: 'straight', length: edgeNS },
    { stand: 'SW', kind: 'corner', length: arc },
    { stand: 'W', kind: 'straight', length: edgeEW },
    { stand: 'NW', kind: 'corner', length: arc },
    { stand: 'N', kind: 'straight', length: edgeNS },
    { stand: 'NE', kind: 'corner', length: arc },
  ]
}

/** Exact, analytic stand spans of a rounded rectangle (no sampling involved). */
export function roundedRectLandmarks(spec: RoundedRect): CurveLandmark[] {
  const segments = roundedRectSegments(spec)
  const total = segments.reduce((sum, s) => sum + s.length, 0)
  let acc = 0
  return segments.map((segment) => {
    const u0 = acc / total
    acc += segment.length
    return { stand: segment.stand, kind: segment.kind, u0, u1: acc / total }
  })
}

function roundedRectPoint(
  spec: RoundedRect,
  segments: readonly RectSegment[],
  s: number,
): readonly [number, number, number, number] {
  const X = spec.halfLengthM
  const Z = spec.halfWidthM
  const R = spec.cornerRadiusM
  let rest = s
  let index = 0
  while (index < segments.length - 1 && rest > segments[index]!.length) {
    rest -= segments[index]!.length
    index++
  }
  const t = Math.min(Math.max(rest, 0), segments[index]!.length)
  const HALF_PI = Math.PI / 2
  switch (index) {
    case 0:
      return [X, -(Z - R) + t, 1, 0]
    case 1: {
      const a = t / R
      return [X - R + R * Math.cos(a), Z - R + R * Math.sin(a), Math.cos(a), Math.sin(a)]
    }
    case 2:
      return [X - R - t, Z, 0, 1]
    case 3: {
      const a = HALF_PI + t / R
      return [-(X - R) + R * Math.cos(a), Z - R + R * Math.sin(a), Math.cos(a), Math.sin(a)]
    }
    case 4:
      return [-X, Z - R - t, -1, 0]
    case 5: {
      const a = Math.PI + t / R
      return [-(X - R) + R * Math.cos(a), -(Z - R) + R * Math.sin(a), Math.cos(a), Math.sin(a)]
    }
    case 6:
      return [-(X - R) + t, -Z, 0, -1]
    default: {
      const a = 3 * HALF_PI + t / R
      return [X - R + R * Math.cos(a), -(Z - R) + R * Math.sin(a), Math.cos(a), Math.sin(a)]
    }
  }
}

function sgnPow(value: number, power: number): number {
  return Math.sign(value) * Math.pow(Math.abs(value), power)
}

function superellipsePoint(
  spec: Superellipse,
  t: number,
): readonly [number, number, number, number] {
  const n = spec.exponent
  const c = Math.cos(t)
  const s = Math.sin(t)
  const x = spec.halfLengthM * sgnPow(c, 2 / n)
  const z = spec.halfWidthM * sgnPow(s, 2 / n)
  const gx = sgnPow(c, (2 * (n - 1)) / n) / spec.halfLengthM
  const gz = sgnPow(s, (2 * (n - 1)) / n) / spec.halfWidthM
  const norm = Math.hypot(gx, gz)
  return [x, z, gx / norm, gz / norm]
}

export function buildCurve(spec: CurveSpec): PlanCurve {
  const N = spec.samples
  const x = new Float64Array(N + 1)
  const z = new Float64Array(N + 1)
  const nx = new Float64Array(N + 1)
  const nz = new Float64Array(N + 1)
  let length: number
  let landmarks: CurveLandmark[] = []

  if (spec.kind === 'rounded_rect') {
    const segments = roundedRectSegments(spec)
    length = segments.reduce((sum, seg) => sum + seg.length, 0)
    landmarks = roundedRectLandmarks(spec)
    for (let i = 0; i <= N; i++) {
      const p = roundedRectPoint(spec, segments, (i * length) / N)
      x[i] = p[0]
      z[i] = p[1]
      nx[i] = p[2]
      nz[i] = p[3]
    }
  } else {
    // Dense parametric grid, then resample at uniform arc length.
    const M = N * 8
    const cum = new Float64Array(M + 1)
    let px = superellipsePoint(spec, 0)
    for (let j = 1; j <= M; j++) {
      const p = superellipsePoint(spec, (j * 2 * Math.PI) / M)
      cum[j] = cum[j - 1]! + Math.hypot(p[0] - px[0], p[1] - px[1])
      px = p
    }
    length = cum[M]!
    let j = 0
    for (let i = 0; i <= N; i++) {
      const target = (i * length) / N
      while (j < M - 1 && cum[j + 1]! < target) j++
      const span = cum[j + 1]! - cum[j]!
      const frac = span > 0 ? (target - cum[j]!) / span : 0
      const t = ((j + frac) * 2 * Math.PI) / M
      const p = superellipsePoint(spec, t)
      x[i] = p[0]
      z[i] = p[1]
      nx[i] = p[2]
      nz[i] = p[3]
    }
  }
  return { spec, samples: N, length, x, z, nx, nz, landmarks }
}

/** A row curve: the reference curve displaced outward by `offset` metres. */
export interface OffsetCurve {
  readonly curve: PlanCurve
  readonly offset: number
  readonly x: Float64Array
  readonly z: Float64Array
  /** Cumulative arc length along the offset curve, samples + 1 entries. */
  readonly s: Float64Array
  readonly length: number
}

export function offsetCurve(curve: PlanCurve, offset: number): OffsetCurve {
  const N = curve.samples
  const x = new Float64Array(N + 1)
  const z = new Float64Array(N + 1)
  const s = new Float64Array(N + 1)
  for (let i = 0; i <= N; i++) {
    x[i] = curve.x[i]! + offset * curve.nx[i]!
    z[i] = curve.z[i]! + offset * curve.nz[i]!
    if (i > 0) s[i] = s[i - 1]! + Math.hypot(x[i]! - x[i - 1]!, z[i]! - z[i - 1]!)
  }
  return { curve, offset, x, z, s, length: s[N]! }
}

/** Largest i in [0, N-1] with s[i] <= target. */
function segmentOf(s: Float64Array, target: number): number {
  let lo = 0
  let hi = s.length - 2
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (s[mid]! <= target) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Arc length at base parameter u in [0, 2) (values >= 1 continue around the closed curve). */
export function arcAtU(oc: OffsetCurve, u: number): number {
  let wrapped = u
  let base = 0
  if (wrapped >= 1) {
    wrapped -= 1
    base = oc.length
  }
  const N = oc.curve.samples
  const position = wrapped * N
  const i = Math.min(N - 1, Math.floor(position))
  const frac = position - i
  return base + oc.s[i]! + frac * (oc.s[i + 1]! - oc.s[i]!)
}

export interface CurvePoint {
  readonly x: number
  readonly z: number
  /** Unit outward normal. */
  readonly nx: number
  readonly nz: number
}

/** Point at arc length `s` along the offset curve (periodic). */
export function pointAtArc(oc: OffsetCurve, s: number): CurvePoint {
  const wrapped = ((s % oc.length) + oc.length) % oc.length
  const i = segmentOf(oc.s, wrapped)
  const span = oc.s[i + 1]! - oc.s[i]!
  const t = span > 0 ? (wrapped - oc.s[i]!) / span : 0
  const x = oc.x[i]! + t * (oc.x[i + 1]! - oc.x[i]!)
  const z = oc.z[i]! + t * (oc.z[i + 1]! - oc.z[i]!)
  let nx = oc.curve.nx[i]! + t * (oc.curve.nx[i + 1]! - oc.curve.nx[i]!)
  let nz = oc.curve.nz[i]! + t * (oc.curve.nz[i + 1]! - oc.curve.nz[i]!)
  const norm = Math.hypot(nx, nz) || 1
  nx /= norm
  nz /= norm
  return { x, z, nx, nz }
}

/** Inverse of arcAtU for arc lengths within one lap: the base parameter u in [0, 1). */
export function uAtArc(oc: OffsetCurve, s: number): number {
  const wrapped = ((s % oc.length) + oc.length) % oc.length
  const i = segmentOf(oc.s, wrapped)
  const span = oc.s[i + 1]! - oc.s[i]!
  const t = span > 0 ? (wrapped - oc.s[i]!) / span : 0
  return (i + t) / oc.curve.samples
}

/** Point on the curve at base parameter u displaced by `offset` metres (no offset arrays needed). */
export function pointAtU(curve: PlanCurve, u: number, offset: number): { x: number; z: number } {
  const wrapped = ((u % 1) + 1) % 1
  const N = curve.samples
  const position = wrapped * N
  const i = Math.min(N - 1, Math.floor(position))
  const t = position - i
  const x = curve.x[i]! + t * (curve.x[i + 1]! - curve.x[i]!)
  const z = curve.z[i]! + t * (curve.z[i + 1]! - curve.z[i]!)
  let nx = curve.nx[i]! + t * (curve.nx[i + 1]! - curve.nx[i]!)
  let nz = curve.nz[i]! + t * (curve.nz[i + 1]! - curve.nz[i]!)
  const norm = Math.hypot(nx, nz) || 1
  nx /= norm
  nz /= norm
  return { x: x + offset * nx, z: z + offset * nz }
}

/**
 * Splits the ring at `offset` into `count` pieces of EQUAL arc length starting at u = 0 and returns
 * the count + 1 boundary parameters (the last is exactly 1). Used to lay out boxes of equal width.
 */
export function divideRingByArc(curve: PlanCurve, offset: number, count: number): number[] {
  if (!Number.isInteger(count) || count < 1)
    throw new RangeError('count must be a positive integer')
  const oc = offsetCurve(curve, offset)
  const boundaries: number[] = [0]
  for (let k = 1; k < count; k++) boundaries.push(uAtArc(oc, (k * oc.length) / count))
  boundaries.push(1)
  return boundaries
}
