import { buildCurve, type PlanCurve } from '@/domain/venue/curve'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import { frameAtU, type RingFrame } from './ring'

/**
 * The building ENVELOPE: exterior shell, rear walls and roof rings.
 *
 * The seat rows are offsets of the venue's reference curve, and every outward offset grows the
 * corner radius (3.5 m at the court, about 38 m at the upper rim). That is correct for the seats
 * (their positions are M1 data and are not touched) but makes a silhouette built on the same offset
 * read oval. The envelope therefore follows its OWN rounded rectangle: the same overall footprint
 * (straight long sides at the same distance behind the last row) with a much tighter corner radius.
 * The corner wedge this leaves between the round upper rim and the envelope is filled by a
 * concourse deck lofted from one curve to the other.
 */
export const SHELL_CORNER_RADIUS_M = 20
/** Wall height (above the court) along the long sides and behind the end stands. */
export const SHELL_SIDE_HEIGHT_M = 27.5
export const SHELL_END_HEIGHT_M = 36

export interface ShellShape {
  readonly curve: PlanCurve
  readonly halfX: number
  readonly halfZ: number
  readonly radius: number
  /** Wall height at plan position x: end height behind the end stands, easing down round the corners. */
  heightAt(x: number): number
}

const smoothstep = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/**
 * The envelope curve. Its inner face sits `inner` metres behind the reference curve on the straight
 * sides, exactly where the previous offset-based shell stood, so the footprint is unchanged.
 */
export function createShellShape(spec: LayoutSpec, inner: number): ShellShape {
  const halfX = spec.curve.halfLengthM + inner
  const halfZ = spec.curve.halfWidthM + inner
  const radius = Math.min(SHELL_CORNER_RADIUS_M, halfX * 0.5, halfZ * 0.5)
  const curve = buildCurve({
    kind: 'rounded_rect',
    halfLengthM: halfX,
    halfWidthM: halfZ,
    cornerRadiusM: radius,
    samples: 1024,
  })
  const cornerStart = halfX - radius
  return {
    curve,
    halfX,
    halfZ,
    radius,
    heightAt(x: number): number {
      const e = smoothstep((Math.abs(x) - cornerStart) / radius)
      return SHELL_SIDE_HEIGHT_M + (SHELL_END_HEIGHT_M - SHELL_SIDE_HEIGHT_M) * e
    },
  }
}

/** A position on a rounded rectangle named by stand segment (0..7) and fraction t along it. */
export interface SegParam {
  readonly seg: number
  readonly t: number
}

/**
 * Sample positions shared by two rounded rectangles with the same segment structure (E, SE, S, SW,
 * W, NW, N, NE), so point i on one curve corresponds to point i on the other: this is what lets a
 * surface be lofted between two curves of different size and corner radius. Corners are subdivided
 * `cornerSegments` times; straights every `straightStepM` metres of the given curve (or whole).
 * The last entry repeats the first, closing the ring.
 */
export function loftParams(
  curve: PlanCurve,
  cornerSegments: number,
  straightStepM = Infinity,
): SegParam[] {
  const params: SegParam[] = []
  curve.landmarks.forEach((landmark, seg) => {
    const length = (landmark.u1 - landmark.u0) * curve.length
    const parts =
      landmark.kind === 'corner'
        ? cornerSegments
        : Math.max(1, Math.ceil(length / Math.max(0.5, straightStepM)))
    for (let k = 0; k < parts; k++) params.push({ seg, t: k / parts })
  })
  params.push({ seg: 0, t: 0 })
  return params
}

/** A curve plus shared sample positions; `frame(i, offset)` is the i-th point displaced outward. */
export class ParamRing {
  readonly curve: PlanCurve
  readonly params: readonly SegParam[]

  constructor(curve: PlanCurve, params: readonly SegParam[]) {
    this.curve = curve
    this.params = params
  }

  get count(): number {
    return this.params.length
  }

  frame(i: number, offset = 0): RingFrame {
    const p = this.params[i]!
    const l = this.curve.landmarks[p.seg]!
    const u = i === this.params.length - 1 ? 1 : l.u0 + (l.u1 - l.u0) * p.t
    return frameAtU(this.curve, u, offset)
  }
}
