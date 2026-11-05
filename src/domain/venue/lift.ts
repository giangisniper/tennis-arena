/**
 * End-stand lift: raises the seating behind the baselines (vertical geometry only).
 *
 * A seat at plan position x is raised by
 *
 *     endLiftM * smoothstep((|x| - startAbsXM) / (endAbsXM - startAbsXM))
 *
 * i.e. zero (beyond the band's base lift) before the ramp starts at |x| = startAbsXM, the full lift
 * from |x| = endAbsXM, and a smooth ease between. One ramp is shared by every tier, so the
 * vertical gaps between tiers change monotonically from the unraised value to the raised value and
 * never dip; the ramp is long enough that rows climb gently round the corners (see docs). Only the height changes: the
 * plan position, seat code, id, section, tier and inventory are untouched. Pure and shared by the
 * generator (seat heights) and the renderer (terraces), so seats and the structure under them agree.
 */
export interface LiftBand {
  readonly endLiftM: number
  /** Uniform lift of the whole band (e.g. a courtside platform), added everywhere. */
  readonly baseLiftM?: number
}

export function endLiftAt(band: LiftBand, startAbsXM: number, endAbsXM: number, x: number): number {
  const base = band.baseLiftM ?? 0
  if (band.endLiftM === 0) return base
  const span = endAbsXM - startAbsXM
  const t = Math.min(1, Math.max(0, (Math.abs(x) - startAbsXM) / span))
  return base + band.endLiftM * t * t * (3 - 2 * t)
}
