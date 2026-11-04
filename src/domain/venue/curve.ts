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
  /**
   * Displacement per metre of offset at each sample: a row at offset d passes through
   * (x + d wx, z + d wz). For a parallel-offset curve this is exactly the unit normal (the very same
   * arrays), so every existing curve behaves bit-for-bit as before; a mitered curve differs.
   */
  readonly wx: Float64Array
  readonly wz: Float64Array
  /** True when rows are parallel offsets along the normal (rounded rectangle, superellipse). */
  readonly parallel: boolean
  /** Sample positions (fractions) that a renderer should keep when sweeping profiles around the ring. */
  readonly nodeU?: readonly number[]
  /** Named stand spans (rounded rectangle and rounded octagon; empty otherwise). */
  readonly landmarks: readonly CurveLandmark[]
}

type RoundedRect = Extract<CurveSpec, { kind: 'rounded_rect' }>
type ChamferedRect = Extract<CurveSpec, { kind: 'chamfered_rect' }>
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
  if (spec.kind === 'chamfered_rect') return buildChamferedRect(spec)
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
  return { spec, samples: N, length, x, z, nx, nz, wx: nx, wz: nz, parallel: true, landmarks }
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
    x[i] = curve.x[i]! + offset * curve.wx[i]!
    z[i] = curve.z[i]! + offset * curve.wz[i]!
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
  if (!curve.parallel) {
    // Mitered family: displacement is linear between samples, exactly like offsetCurve.
    const wx = curve.wx[i]! + t * (curve.wx[i + 1]! - curve.wx[i]!)
    const wz = curve.wz[i]! + t * (curve.wz[i + 1]! - curve.wz[i]!)
    return { x: x + offset * wx, z: z + offset * wz }
  }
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

/**
 * Rounded octagon with mitered rows (see ChamferedRectCurve).
 *
 * Reference curve: the chamfered rectangle's polygon with a fillet of radius r0 at each of the eight
 * vertices. A row at offset d is the polygon offset by d (sides stay parallel and straight, the
 * chamfers lengthen) with fillets of radius r0 + growth * d. Each point's position is LINEAR in d,
 * which is what `wx`/`wz` encode: straight-side nodes keep the side normal (so a section boundary
 * placed there is a line perpendicular to the side), the "stretch" between a side's end node and the
 * fillet's first node is zero length on the reference curve and grows with d, and fillet nodes move
 * with the translating fillet centre while their radius grows.
 *
 * Stands are the four flat sides (E, S, W, N, from tangent point to tangent point) and the four
 * chamfers (SE, SW, NW, NE, from the end of one side through both fillets to the start of the next),
 * so the sides keep a constant length at every row and the chamfers take all of the growth.
 */
function buildChamferedRect(spec: ChamferedRect): PlanCurve {
  const a = spec.halfLengthM
  const b = spec.halfWidthM
  const c = spec.chamferM
  const r0 = spec.cornerRadiusM
  const k = spec.cornerGrowth
  const m = spec.arcSegments
  // Sharp polygon, clockwise seen from above (x east, z south): edge e runs P[e] -> P[e+1].
  const P: ReadonlyArray<readonly [number, number]> = [
    [a, -(b - c)],
    [a, b - c],
    [a - c, b],
    [-(a - c), b],
    [-a, b - c],
    [-a, -(b - c)],
    [-(a - c), -b],
    [a - c, -b],
  ]
  const tan = (e: number): [number, number] => {
    const p = P[e]!
    const q = P[(e + 1) % 8]!
    const len = Math.hypot(q[0] - p[0], q[1] - p[1])
    return [(q[0] - p[0]) / len, (q[1] - p[1]) / len]
  }
  const normalOf = (e: number): [number, number] => {
    const [tx, tz] = tan(e)
    return [tz, -tx]
  }
  const turn = Math.PI / 4 // every vertex turns by 45 degrees
  const cosHalf = Math.cos(turn / 2)
  const tangentLength = r0 * Math.tan(turn / 2)
  if (2 * tangentLength >= c * Math.SQRT2) {
    throw new RangeError('cornerRadiusM is too large for the chamfer: the fillets would overlap')
  }

  const xs: number[] = []
  const zs: number[] = []
  const nxs: number[] = []
  const nzs: number[] = []
  const wxs: number[] = []
  const wzs: number[] = []
  const push = (x: number, z: number, nx: number, nz: number, wx: number, wz: number): void => {
    xs.push(x)
    zs.push(z)
    nxs.push(nx)
    nzs.push(nz)
    wxs.push(wx)
    wzs.push(wz)
  }

  // Node indices where each stand ends (for the landmark spans), in stand order E, SE, S, ...
  const standEnd: number[] = []
  const emitEdge = (e: number): void => {
    const p = P[e]!
    const [tx, tz] = tan(e)
    const [nx, nz] = normalOf(e)
    push(p[0] + tx * tangentLength, p[1] + tz * tangentLength, nx, nz, nx, nz)
    const q = P[(e + 1) % 8]!
    push(q[0] - tx * tangentLength, q[1] - tz * tangentLength, nx, nz, nx, nz)
  }
  const emitVertex = (j: number): void => {
    // Fillet at vertex j, between edge j-1 and edge j.
    const [n0x, n0z] = normalOf((j + 7) % 8)
    const [n1x, n1z] = normalOf(j)
    const bl = Math.hypot(n0x + n1x, n0z + n1z)
    const bx = (n0x + n1x) / bl
    const bz = (n0z + n1z) / bl
    const p = P[j]!
    const cx = p[0] - (r0 / cosHalf) * bx
    const cz = p[1] - (r0 / cosHalf) * bz
    const a0 = Math.atan2(n0z, n0x)
    let a1 = Math.atan2(n1z, n1x)
    while (a1 < a0) a1 += Math.PI * 2
    for (let i = 0; i <= m; i++) {
      const ang = a0 + ((a1 - a0) * i) / m
      const nx = Math.cos(ang)
      const nz = Math.sin(ang)
      push(
        cx + r0 * nx,
        cz + r0 * nz,
        nx,
        nz,
        ((1 - k) * bx) / cosHalf + k * nx,
        ((1 - k) * bz) / cosHalf + k * nz,
      )
    }
  }

  // Order: E side, SE chamfer (vertex 1, edge 1, vertex 2), S side, ... N side, NE chamfer (vertex 7,
  // edge 7, vertex 0). u = 0 is the start of the E side.
  const edgeOfStand = [0, 1, 2, 3, 4, 5, 6, 7]
  for (let stand = 0; stand < 8; stand++) {
    const e = edgeOfStand[stand]!
    if (e % 2 === 0) {
      emitEdge(e)
      standEnd.push(xs.length - 1)
    } else {
      emitVertex(e)
      emitEdge(e)
      emitVertex((e + 1) % 8)
      // The chamfer ends where the next flat side STARTS (its first node keeps the side normal), so
      // the zero-length stretch belongs to the chamfer and the flat sides keep a constant length.
      standEnd.push(xs.length)
    }
  }
  // The NE chamfer's last fillet runs into the E side's first node; close the ring on it.
  push(xs[0]!, zs[0]!, nxs[0]!, nzs[0]!, wxs[0]!, wzs[0]!)
  standEnd[7] = xs.length - 1

  const nodes = xs.length
  const N = nodes - 1
  const x = Float64Array.from(xs)
  const z = Float64Array.from(zs)
  let length = 0
  for (let i = 1; i < nodes; i++) length += Math.hypot(x[i]! - x[i - 1]!, z[i]! - z[i - 1]!)

  const kinds = [
    'straight',
    'corner',
    'straight',
    'corner',
    'straight',
    'corner',
    'straight',
    'corner',
  ] as const
  const stands = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'] as const
  const landmarks: CurveLandmark[] = stands.map((stand, i) => ({
    stand,
    kind: kinds[i]!,
    u0: i === 0 ? 0 : standEnd[i - 1]! / N,
    u1: standEnd[i]! / N,
  }))
  const nodeU = Array.from({ length: nodes }, (_, i) => i / N)
  return {
    spec,
    samples: N,
    length,
    x,
    z,
    nx: Float64Array.from(nxs),
    nz: Float64Array.from(nzs),
    wx: Float64Array.from(wxs),
    wz: Float64Array.from(wzs),
    parallel: false,
    nodeU,
    landmarks,
  }
}
