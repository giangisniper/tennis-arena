import { describe, expect, it } from 'vitest'
import {
  arcAtU,
  buildCurve,
  divideRingByArc,
  offsetCurve,
  pointAtArc,
  pointAtU,
  roundedRectLandmarks,
  uAtArc,
} from '../../src/domain/venue/curve.ts'
import { parseLayoutSpec } from '../../src/domain/venue/layout-spec.ts'
import { rectSpecInput } from '../helpers/test-venues.ts'

const rr = (over: Record<string, unknown> = {}) =>
  parseLayoutSpec(
    rectSpecInput({
      curve: {
        kind: 'rounded_rect',
        halfLengthM: 21,
        halfWidthM: 12,
        cornerRadiusM: 3.5,
        samples: 8192,
        ...over,
      } as never,
    }),
  ).curve
const se = (over: Record<string, unknown> = {}) =>
  parseLayoutSpec(
    rectSpecInput({
      curve: {
        kind: 'superellipse',
        halfLengthM: 26,
        halfWidthM: 17,
        exponent: 2.6,
        samples: 4096,
        ...over,
      } as never,
    }),
  ).curve

describe('rounded rectangle plan curve', () => {
  const spec = rr()
  const curve = buildCurve(spec)

  it('has the analytic length', () => {
    const X = 21,
      Z = 12,
      R = 3.5
    expect(curve.length).toBeCloseTo(4 * (X - R) + 4 * (Z - R) + 2 * Math.PI * R, 9)
  })

  it('has eight contiguous stand landmarks covering [0, 1], straights and corners alternating', () => {
    const marks = roundedRectLandmarks(spec as never)
    expect(marks.map((m) => m.stand)).toEqual(['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'])
    expect(marks.map((m) => m.kind)).toEqual([
      'straight',
      'corner',
      'straight',
      'corner',
      'straight',
      'corner',
      'straight',
      'corner',
    ])
    expect(marks[0]!.u0).toBe(0)
    expect(marks[7]!.u1).toBeCloseTo(1, 12)
    for (let i = 1; i < marks.length; i++) expect(marks[i]!.u0).toBeCloseTo(marks[i - 1]!.u1, 12)
  })

  it('is closed, parameterised by arc length, with unit outward normals', () => {
    const N = curve.samples
    expect(Math.hypot(curve.x[N]! - curve.x[0]!, curve.z[N]! - curve.z[0]!)).toBeLessThan(1e-6)
    const step = curve.length / N
    for (let i = 0; i < N; i += 97) {
      const d = Math.hypot(curve.x[i + 1]! - curve.x[i]!, curve.z[i + 1]! - curve.z[i]!)
      expect(d / step).toBeGreaterThan(0.9999)
      expect(d / step).toBeLessThan(1.0001)
    }
    for (let i = 0; i <= N; i += 53) {
      expect(Math.hypot(curve.nx[i]!, curve.nz[i]!)).toBeCloseTo(1, 9)
      // convex and containing the origin: the outward normal points away from the centre
      expect(curve.nx[i]! * curve.x[i]! + curve.nz[i]! * curve.z[i]!).toBeGreaterThan(0)
    }
  })

  it('starts at the north end of the east edge and heads south (clockwise seen from above)', () => {
    expect(curve.x[0]).toBeCloseTo(21)
    expect(curve.z[0]).toBeCloseTo(-(12 - 3.5))
    expect([curve.nx[0], curve.nz[0]]).toEqual([1, 0])
    expect(curve.z[10]!).toBeGreaterThan(curve.z[0]!)
  })

  it('offsets grow the ring by exactly 2*pi*d (parallel curves)', () => {
    for (const d of [0.5, 3, 12.75, 40]) {
      const ring = offsetCurve(curve, d)
      expect(ring.length / (curve.length + 2 * Math.PI * d)).toBeGreaterThan(0.99995)
      expect(ring.length / (curve.length + 2 * Math.PI * d)).toBeLessThan(1.00005)
    }
  })

  it('maps parameter to arc length monotonically and inversely, including past the wrap point', () => {
    const ring = offsetCurve(curve, 5)
    expect(arcAtU(ring, 0)).toBe(0)
    expect(arcAtU(ring, 1)).toBeCloseTo(ring.length, 6)
    expect(arcAtU(ring, 1.25)).toBeCloseTo(ring.length + arcAtU(ring, 0.25), 6)
    let last = -1
    for (let u = 0; u <= 1; u += 0.013) {
      const s = arcAtU(ring, u)
      expect(s).toBeGreaterThan(last)
      last = s
    }
    for (const u of [0.01, 0.2, 0.37, 0.5, 0.74, 0.99])
      expect(uAtArc(ring, arcAtU(ring, u))).toBeCloseTo(u, 6)
  })

  it('evaluates points periodically and consistently with the offset arrays', () => {
    const ring = offsetCurve(curve, 5)
    const a = pointAtArc(ring, 12.34)
    const b = pointAtArc(ring, 12.34 + ring.length)
    const c = pointAtArc(ring, 12.34 - ring.length)
    expect(b.x).toBeCloseTo(a.x, 6)
    expect(c.z).toBeCloseTo(a.z, 6)
    const u = 0.371
    const viaU = pointAtU(curve, u, 5)
    const viaArc = pointAtArc(ring, arcAtU(ring, u))
    expect(viaU.x).toBeCloseTo(viaArc.x, 2)
    expect(viaU.z).toBeCloseTo(viaArc.z, 2)
    expect(Math.hypot(a.nx, a.nz)).toBeCloseTo(1, 9)
  })

  it('divides a ring into equal-arc pieces ending exactly at 1', () => {
    const boundaries = divideRingByArc(curve, 9, 24)
    expect(boundaries.length).toBe(25)
    expect(boundaries[0]).toBe(0)
    expect(boundaries[24]).toBe(1)
    const ring = offsetCurve(curve, 9)
    const arcs = boundaries.slice(1).map((u, i) => arcAtU(ring, u) - arcAtU(ring, boundaries[i]!))
    for (const arc of arcs) expect(arc / (ring.length / 24)).toBeGreaterThan(0.9999)
    expect(() => divideRingByArc(curve, 9, 0)).toThrow(RangeError)
  })
})

describe('superellipse plan curve', () => {
  it('with exponent 2 is an ellipse of the right size', () => {
    const spec = se({ exponent: 2 })
    const curve = buildCurve(spec)
    const a = 26,
      b = 17
    for (let i = 0; i <= curve.samples; i += 41) {
      const v = (curve.x[i]! / a) ** 2 + (curve.z[i]! / b) ** 2
      expect(v).toBeCloseTo(1, 6)
    }
    const h = ((a - b) / (a + b)) ** 2
    const ramanujan = Math.PI * (a + b) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)))
    expect(curve.length / ramanujan).toBeGreaterThan(0.9995)
    expect(curve.length / ramanujan).toBeLessThan(1.0005)
  })

  it('is closed, uniformly sampled, convex, with unit outward normals', () => {
    const curve = buildCurve(se())
    const N = curve.samples
    expect(Math.hypot(curve.x[N]! - curve.x[0]!, curve.z[N]! - curve.z[0]!)).toBeLessThan(1e-3)
    const step = curve.length / N
    for (let i = 0; i < N; i += 61) {
      const d = Math.hypot(curve.x[i + 1]! - curve.x[i]!, curve.z[i + 1]! - curve.z[i]!)
      expect(d / step).toBeGreaterThan(0.99)
      expect(d / step).toBeLessThan(1.01)
    }
    for (let i = 0; i <= N; i += 37) {
      expect(Math.hypot(curve.nx[i]!, curve.nz[i]!)).toBeCloseTo(1, 9)
      expect(curve.nx[i]! * curve.x[i]! + curve.nz[i]! * curve.z[i]!).toBeGreaterThan(0)
    }
    expect(curve.landmarks).toEqual([])
  })

  it('a larger exponent is squarer: it reaches further into the corner', () => {
    const round = buildCurve(se({ exponent: 2 }))
    const square = buildCurve(se({ exponent: 5 }))
    const corner = (c: typeof round) => {
      let best = 0
      for (let i = 0; i <= c.samples; i++) best = Math.max(best, Math.hypot(c.x[i]!, c.z[i]!))
      return best
    }
    expect(corner(square)).toBeGreaterThan(corner(round))
  })
})
