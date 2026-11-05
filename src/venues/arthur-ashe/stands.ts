/**
 * Raised end-stand design (CANDIDATE, founder-selected starting point A, refined) for the seating behind both baselines.
 *
 * A tall court backdrop is only credible if the spectators behind it sit high enough to see over
 * it. Each design raises the stands behind the baselines by a per-tier lift (metres, vertical only:
 * plan positions, codes, ids, sections, tiers and inventory never change) that eases to zero through
 * the chamfers into the long sides. The lift steps down tier by tier so the tiers never collide and
 * the UPPER bowl, the rear walls, the shell and the roof are not touched:
 *
 *   gap below the suite level  2.0 + suite - lower  >= 1.0 m
 *   gap below the middle level 2.2 + middle - suite >= 1.1 m
 *   gap below the upper level  3.0 - middle         >= 1.3 m   (upper lift is 0)
 */
export type StandsVariant = 'A'

export interface TierLifts {
  readonly courtside: number
  readonly lower: number
  readonly suite: number
  readonly middle: number
  readonly upper: number
}

export interface StandsDesign {
  readonly variant: StandsVariant
  readonly label: string
  readonly summary: string
  /** TOTAL height gained at the flat ends behind the baselines, per tier. */
  readonly lifts: TierLifts
  /** Uniform part of the lift, applied all round including the long sides (low platforms so the sideline boards never clip a seated eye). */
  readonly baseLifts: TierLifts
  /** Handrail height above the tread: below the seated eye line (1.1 m), so rails never block a view. */
  readonly railHeightM: number
  /** Backdrop wall height behind the baselines, metres above the deck. */
  readonly wallEndHeightM: number
  /** Stepped plinth at the foot of the backdrop (variant C). */
  readonly steppedBackdrop: boolean
}

/** |x| at which the end-stand lift starts (it is complete at the flat ends, |x| = 21.8). A long ramp keeps rows' lateral slope gentle round the corners. */
export const STANDS_RAMP_START_ABS_X_M = 10

const BASE_LIFTS: TierLifts = { courtside: 1.0, lower: 0.9, suite: 0.9, middle: 0.9, upper: 0 }

export const STANDS_DESIGNS: Readonly<Record<StandsVariant, StandsDesign>> = {
  A: {
    variant: 'A',
    label: 'Refined raised end stands',
    summary:
      'A 2.35 m backdrop (one row of sponsor panels over the LED band) with the lowest end rows lifted about 1.9 m.',
    lifts: { courtside: 2.1, lower: 1.9, suite: 1.0, middle: 0.9, upper: 0 },
    wallEndHeightM: 2.35,
    baseLifts: BASE_LIFTS,
    railHeightM: 0.85,
    steppedBackdrop: false,
  },
}
