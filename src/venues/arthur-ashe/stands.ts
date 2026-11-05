/**
 * Raised end-stand designs (CANDIDATES) for the seating behind both baselines.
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
export type StandsVariant = 'A' | 'B' | 'C'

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

const BASE_LIFTS: TierLifts = { courtside: 0.5, lower: 0.15, suite: 0, middle: 0, upper: 0 }

export const STANDS_DESIGNS: Readonly<Record<StandsVariant, StandsDesign>> = {
  A: {
    variant: 'A',
    label: 'Moderate raised end stands',
    summary: 'The lowest end rows are lifted about 2.2 m; the 3.55 m backdrop is kept.',
    lifts: { courtside: 2.7, lower: 2.2, suite: 1.4, middle: 0.7, upper: 0 },
    wallEndHeightM: 3.55,
    baseLifts: BASE_LIFTS,
    railHeightM: 0.85,
    steppedBackdrop: false,
  },
  B: {
    variant: 'B',
    label: 'Fully integrated elevated lower bowl',
    summary:
      'Courtside and lower bowl behind both baselines are raised to clear the full backdrop.',
    lifts: { courtside: 3.1, lower: 3.55, suite: 2.55, middle: 1.6, upper: 0 },
    wallEndHeightM: 3.55,
    baseLifts: BASE_LIFTS,
    railHeightM: 0.85,
    steppedBackdrop: false,
  },
  C: {
    variant: 'C',
    label: 'Stepped hybrid',
    summary: 'A slightly lower backdrop with a stepped plinth and progressively raised seating.',
    lifts: { courtside: 2.6, lower: 3.0, suite: 2.0, middle: 1.1, upper: 0 },
    wallEndHeightM: 3.1,
    baseLifts: BASE_LIFTS,
    railHeightM: 0.85,
    steppedBackdrop: true,
  },
}
