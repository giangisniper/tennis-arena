import type { PlanCurve } from '@/domain/venue/curve'
import { frameAtU, type RingSampler } from '../ring'
import type { MeshBuilder } from '../mesh-builder'
import type { TierGeometry } from '../tiers'

/** Per-sample height of a profile point: a constant, or a function of the ring sample index. */
export type HeightFn = number | ((i: number) => number)
export type LiftedProfilePoint = readonly [offset: number, y: HeightFn]

const at = (h: HeightFn, i: number): number => (typeof h === 'number' ? h : h(i))

/**
 * Tread heights of every row, sampled round the ring. A row's height at sample i is the tier's
 * lifted floor at the plan x of that sample on the row's centre line, so terraces, risers, walls,
 * decks, aisles and rails all read the SAME array and stay watertight. Without a lift this is the
 * constant floor, and the geometry is identical to the unlifted architecture.
 */
export class HeightField {
  private readonly cache = new Map<string, Float64Array>()
  private readonly ring: RingSampler
  constructor(ring: RingSampler) {
    this.ring = ring
  }

  row(tier: TierGeometry, r: number): Float64Array {
    const key = `${tier.index}:${r}`
    let heights = this.cache.get(key)
    if (!heights) {
      const xs = this.ring.points((tier.rowFront(r) + tier.rowBack(r)) / 2).x
      heights = new Float64Array(xs.length)
      for (let i = 0; i < xs.length; i++) heights[i] = tier.floorAt(r, xs[i]!)
      this.cache.set(key, heights)
    }
    return heights
  }

  /** Height function of a row (optionally plus a constant). */
  fn(tier: TierGeometry, r: number, plus = 0): (i: number) => number {
    const heights = this.row(tier, r)
    return (i) => heights[i]! + plus
  }
}

/** Sweeps a profile with per-sample heights once round the ring. */
export function sweepRingY(
  builder: MeshBuilder,
  ring: RingSampler,
  profile: readonly LiftedProfilePoint[],
): void {
  for (let j = 0; j + 1 < profile.length; j++) {
    const [oa, ya] = profile[j]!
    const [ob, yb] = profile[j + 1]!
    const a = ring.points(oa)
    const b = ring.points(ob)
    for (let i = 0; i + 1 < ring.us.length; i++) {
      builder.quad(
        [a.x[i]!, at(ya, i), a.z[i]!],
        [b.x[i]!, at(yb, i), b.z[i]!],
        [b.x[i + 1]!, at(yb, i + 1), b.z[i + 1]!],
        [a.x[i + 1]!, at(ya, i + 1), a.z[i + 1]!],
      )
    }
  }
}

/** Closed rectangular tube with per-sample heights (rails). */
export function sweepRectY(
  builder: MeshBuilder,
  ring: RingSampler,
  offset: number,
  y: (i: number) => number,
  halfWidth: number,
  halfHeight: number,
): void {
  const lo = (i: number): number => y(i) - halfHeight
  const hi = (i: number): number => y(i) + halfHeight
  sweepRingY(builder, ring, [
    [offset - halfWidth, lo],
    [offset + halfWidth, lo],
    [offset + halfWidth, hi],
    [offset - halfWidth, hi],
    [offset - halfWidth, lo],
  ])
}

export type SpanProfilePoint = readonly [offset: number, y: (x: number) => number]

/** Like sweepSpan, but each profile height is a function of the plan x (for lifted box fronts). */
export function sweepSpanY(
  builder: MeshBuilder,
  curve: PlanCurve,
  u0: number,
  u1: number,
  steps: number,
  profile: readonly SpanProfilePoint[],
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
      builder.quad(
        [a0.x, ya(a0.x), a0.z],
        [b0.x, yb(b0.x), b0.z],
        [b1.x, yb(b1.x), b1.z],
        [a1.x, ya(a1.x), a1.z],
      )
    }
  }
}

/**
 * Adds sample parameters wherever the ring crosses the lift ramp so lifted surfaces follow the
 * smoothstep instead of a chord (only used when stands are raised; the approved ring is untouched).
 */
export function refineForLift(
  curve: PlanCurve,
  us: readonly number[],
  rampStartAbsX: number,
  maxOffset: number,
  stepM = 1.5,
): number[] {
  const out: number[] = []
  for (let k = 0; k + 1 < us.length; k++) {
    const u0 = us[k]!
    const u1 = us[k + 1]!
    out.push(u0)
    // Parallel offsets keep a corner's own subdivision; only the straight runs need extra samples.
    const offsets = [0] // the ramp is gentle, so chords at the reference curve are accurate at every offset
    const xs = offsets.flatMap((o) => [frameAtU(curve, u0, o).x, frameAtU(curve, u1, o).x])
    const reach = Math.max(...xs.map(Math.abs))
    if (reach <= rampStartAbsX) continue
    const dx = Math.max(...xs) - Math.min(...xs)
    const pieces = Math.min(24, Math.max(1, Math.ceil(dx / stepM)))
    for (let p = 1; p < pieces; p++) out.push(u0 + ((u1 - u0) * p) / pieces)
  }
  out.push(us[us.length - 1]!)
  return out
}
