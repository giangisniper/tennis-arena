import type { SeatZone, Stand } from '../../domain/seats/enums.ts'
import {
  buildCurve,
  divideRingByArc,
  roundedRectLandmarks,
  type CurveLandmark,
} from '../../domain/venue/curve.ts'
import {
  defineVenue,
  type VenueDefinition,
  type VenueSectionInput,
} from '../../domain/venue/definition.ts'
import {
  parseLayoutSpec,
  type LayoutSpec,
  type LayoutSpecInput,
} from '../../domain/venue/layout-spec.ts'
import { STANDARD_COURT } from '../../domain/venue/court.ts'
import { STANDS_DESIGNS, STANDS_RAMP_START_ABS_X_M, type StandsVariant } from './stands.ts'
import { UNOFFICIAL_DISCLAIMER } from '../../domain/venue/commercial-use.ts'

/**
 * "Arthur Ashe-inspired" digital arena: an ORIGINAL, stylised design, not a survey of any real
 * stadium. All numbers here are virtual-design parameters. Section codes, row counts and seat
 * counts are our own and are NOT the official seating inventory of any real venue.
 *
 * This file is the only place that knows about this venue. The generic engine in
 * src/domain/venue never refers to it (docs/arthur-ashe-layout.md documents the design).
 */
export const ARTHUR_ASHE_VENUE_ID = 'fe941a3f-e1ea-4f5e-b38f-d16ecebd63e8'
export const ARTHUR_ASHE_LAYOUT_VERSION = 1

/** Plan shape of the bowl. "rounded_rect" is the approved v1 layout; "octagon" is the candidate. */
export type AsheShape = 'rounded_rect' | 'octagon'

/**
 * Candidate rounded-octagon bowl (layout version 2). The reference curve keeps the same half extents
 * (21 x 12 m) and the same flat-side lengths (35 m and 17 m between tangent points) as the round
 * design, so every section starts from the same length; only the corners change, from quarter
 * circles to 45 degree chamfers with mitered rows.
 */
export const OCTAGON = {
  /** Fillet radius at the court-side reference curve. */
  cornerRadiusM: 2,
  /** Fillet radius gained per metre of offset (softer corners on the outer tiers). */
  cornerGrowth: 0.25,
  arcSegments: 16,
} as const

export interface AsheOptions {
  /** Multiplies the number of rows in each bowl (1 = the ~11,500-seat design). Used for tests. */
  readonly scale?: number
  readonly layoutVersion?: number
  /** Bowl plan shape (default: the approved rounded rectangle). */
  readonly shape?: AsheShape
  /** Raised end-stand design (candidate); layout version 3+ (see stands.ts). */
  readonly stands?: StandsVariant
  readonly curveSamples?: number
  /** Build only these zones (default: all). Lets tests generate small variants of the same venue. */
  readonly includeZones?: readonly SeatZone[]
}

export interface AsheVenue {
  readonly venue: VenueDefinition
  readonly spec: LayoutSpec
}

/** Design constants (metres). */
const D = {
  curve: { halfLengthM: 21, halfWidthM: 12, cornerRadiusM: 3.5 },
  courtside: { first: 0.8, depth: 1.2, elevation: 0.35, pitch: 0.62 },
  lower: { rows: 12, depth: 0.85, gapBefore: 1.8, elevation: 0.9, riser: 0.42, pitch: 0.5 },
  suite: {
    rows: 2,
    depth: 1.15,
    gapBefore: 2.6,
    elevationAbove: 2.0,
    riser: 0.35,
    seatsPerRow: 4,
    baseBoxes: 70,
  },
  middle: { rows: 6, depth: 0.85, gapBefore: 2.6, elevationAbove: 2.2, riser: 0.5, pitch: 0.52 },
  upper: { rows: 7, depth: 0.85, gapBefore: 3.0, elevationAbove: 3.0, riser: 0.62, pitch: 0.5 },
} as const

const STAND_NAMES: Record<Stand, string> = {
  N: 'North',
  NE: 'North-East',
  E: 'East',
  SE: 'South-East',
  S: 'South',
  SW: 'South-West',
  W: 'West',
  NW: 'North-West',
}

const BOWL_SECTIONS_PER_STAND: Record<Stand, number> = {
  E: 2,
  SE: 2,
  S: 6,
  SW: 2,
  W: 2,
  NW: 2,
  N: 6,
  NE: 2,
}
const COURTSIDE_SECTIONS_PER_STAND: Record<Stand, number> = {
  E: 1,
  SE: 1,
  S: 2,
  SW: 1,
  W: 1,
  NW: 1,
  N: 2,
  NE: 1,
}

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6
const pad2 = (n: number): string => String(n).padStart(2, '0')

interface Stacked {
  readonly courtside: { first: number; rows: number }
  readonly lower: { first: number; rows: number; baseElevation: number }
  readonly suite: { first: number; baseElevation: number }
  readonly middle: { first: number; rows: number; baseElevation: number }
  readonly upper: { first: number; rows: number; baseElevation: number }
}

/** Stacks the bands outward from the playing area; returns offsets and elevations. */
function stack(scale: number): Stacked {
  const lowerRows = Math.max(1, Math.round(D.lower.rows * scale))
  const middleRows = Math.max(1, Math.round(D.middle.rows * scale))
  const upperRows = Math.max(1, Math.round(D.upper.rows * scale))

  const courtsideEnd = D.courtside.first + D.courtside.depth / 2
  const lowerFirst = courtsideEnd + D.lower.gapBefore + D.lower.depth / 2
  const lowerEnd = lowerFirst + (lowerRows - 1) * D.lower.depth + D.lower.depth / 2
  const lowerTop = D.lower.elevation + (lowerRows - 1) * D.lower.riser

  const suiteFirst = lowerEnd + D.suite.gapBefore + D.suite.depth / 2
  const suiteEnd = suiteFirst + (D.suite.rows - 1) * D.suite.depth + D.suite.depth / 2
  const suiteBase = lowerTop + D.suite.elevationAbove
  const suiteTop = suiteBase + (D.suite.rows - 1) * D.suite.riser

  const middleFirst = suiteEnd + D.middle.gapBefore + D.middle.depth / 2
  const middleEnd = middleFirst + (middleRows - 1) * D.middle.depth + D.middle.depth / 2
  const middleBase = suiteTop + D.middle.elevationAbove
  const middleTop = middleBase + (middleRows - 1) * D.middle.riser

  const upperFirst = middleEnd + D.upper.gapBefore + D.upper.depth / 2
  const upperBase = middleTop + D.upper.elevationAbove

  return {
    courtside: { first: D.courtside.first, rows: 1 },
    lower: { first: lowerFirst, rows: lowerRows, baseElevation: D.lower.elevation },
    suite: { first: suiteFirst, baseElevation: suiteBase },
    middle: { first: middleFirst, rows: middleRows, baseElevation: middleBase },
    upper: { first: upperFirst, rows: upperRows, baseElevation: upperBase },
  }
}

interface RingPlan {
  readonly prefix: string
  readonly zone: SeatZone
  readonly bandId: string
  readonly label: string
  readonly perStand: Record<Stand, number>
  readonly extraTags: (sequence: number) => readonly string[]
}

function ringSections(landmarks: readonly CurveLandmark[], plan: RingPlan): VenueSectionInput[] {
  const sections: VenueSectionInput[] = []
  let sequence = 0
  for (const landmark of landmarks) {
    const count = plan.perStand[landmark.stand]
    for (let i = 0; i < count; i++) {
      sequence++
      const u0 = round6(landmark.u0 + ((landmark.u1 - landmark.u0) * i) / count)
      const u1 = round6(landmark.u0 + ((landmark.u1 - landmark.u0) * (i + 1)) / count)
      const tags: string[] = [landmark.kind]
      if (landmark.kind === 'straight') {
        if (landmark.stand === 'N' || landmark.stand === 'S') {
          if (count === 6) tags.push(i === 0 || i === count - 1 ? 'wing' : 'centre')
          else tags.push('centre')
        } else {
          tags.push('end')
        }
      }
      tags.push(...plan.extraTags(sequence))
      sections.push({
        code: `${plan.prefix}${pad2(sequence)}`,
        name: `${plan.label} ${STAND_NAMES[landmark.stand]} ${i + 1}`,
        zone: plan.zone,
        stand: landmark.stand,
        kind: 'seating',
        bandId: plan.bandId,
        span: { u0, u1 },
        tags,
      })
    }
  }
  return sections
}

type BoxKind = 'V' | 'S' | 'P'

/** 40 VIP, 26 sponsor-reserved and 4 sponsor-prize-pool boxes per 70, interleaved around the ring. */
function boxKinds(count: number): BoxKind[] {
  const kinds: BoxKind[] = []
  let sponsorOrdinal = 0
  for (let i = 0; i < count; i++) {
    if ([0, 2, 4, 6].includes(i % 7)) kinds.push('V')
    else {
      kinds.push(sponsorOrdinal % 7 === 3 ? 'P' : 'S')
      sponsorOrdinal++
    }
  }
  return kinds
}

function standAt(landmarks: readonly CurveLandmark[], u: number): Stand {
  return (landmarks.find((l) => u >= l.u0 && u <= l.u1) ?? landmarks[0]!).stand
}

export function createArthurAsheVenue(options: AsheOptions = {}): AsheVenue {
  const scale = options.scale ?? 1
  const zones = new Set<SeatZone>(
    options.includeZones ?? ['courtside', 'lower', 'suite', 'middle', 'upper'],
  )
  const isStandardDesign = scale === 1 && zones.size === 5
  const stacked = stack(scale)
  const shape = options.shape ?? 'rounded_rect'
  const curveSpec =
    shape === 'octagon'
      ? {
          kind: 'chamfered_rect' as const,
          halfLengthM: D.curve.halfLengthM,
          halfWidthM: D.curve.halfWidthM,
          // Tangent points stay where the round design's flat sides ended (3.5 m from the corner).
          chamferM: D.curve.cornerRadiusM - OCTAGON.cornerRadiusM * Math.tan(Math.PI / 8),
          cornerRadiusM: OCTAGON.cornerRadiusM,
          cornerGrowth: OCTAGON.cornerGrowth,
          arcSegments: OCTAGON.arcSegments,
        }
      : {
          kind: 'rounded_rect' as const,
          halfLengthM: D.curve.halfLengthM,
          halfWidthM: D.curve.halfWidthM,
          cornerRadiusM: D.curve.cornerRadiusM,
          samples: options.curveSamples ?? 8192,
        }
  const curve = buildCurve(curveSpec)
  const landmarks =
    curveSpec.kind === 'rounded_rect' ? roundedRectLandmarks(curveSpec) : curve.landmarks

  // Boxes: equal arc-length slots around the suite ring.
  const baseSuiteFirst = stack(1).suite.first
  const ringLength = (offset: number) =>
    curve.length + (shape === 'octagon' ? 6.63 : 2 * Math.PI) * offset
  const boxCount =
    scale === 1
      ? D.suite.baseBoxes
      : Math.max(
          8,
          Math.round(
            (D.suite.baseBoxes * ringLength(stacked.suite.first)) / ringLength(baseSuiteFirst),
          ),
        )
  const boundaries = divideRingByArc(curve, stacked.suite.first, boxCount).map(round6)
  const kinds = boxKinds(boxCount)
  const counters: Record<BoxKind, number> = { V: 0, S: 0, P: 0 }
  const boxes: VenueSectionInput[] = kinds.map((kind, i) => {
    counters[kind]++
    const ordinal = pad2(counters[kind])
    const u0 = boundaries[i]!
    const u1 = boundaries[i + 1]!
    const spec = {
      V: { prefix: 'VB', name: 'VIP Box', tag: 'vip' },
      S: { prefix: 'SB', name: 'Sponsor Box', tag: 'sponsor' },
      P: { prefix: 'PB', name: 'Sponsor Prize Box', tag: 'prize' },
    }[kind]
    return {
      code: `${spec.prefix}${ordinal}`,
      name: `${spec.name} ${ordinal}`,
      zone: 'suite' as const,
      stand: standAt(landmarks, (u0 + u1) / 2),
      kind: 'box' as const,
      bandId: 'suite',
      span: { u0, u1 },
      tags: ['box', spec.tag],
    }
  })

  const courtsideSections = ringSections(landmarks, {
    prefix: 'C',
    zone: 'courtside',
    bandId: 'courtside',
    label: 'Courtside',
    perStand: COURTSIDE_SECTIONS_PER_STAND,
    extraTags: () => [],
  })
  const lowerSections = ringSections(landmarks, {
    prefix: 'L',
    zone: 'lower',
    bandId: 'lower',
    label: 'Lower Bowl',
    perStand: BOWL_SECTIONS_PER_STAND,
    extraTags: (seq) => (seq === 14 ? ['house'] : []),
  })
  const middleSections = ringSections(landmarks, {
    prefix: 'M',
    zone: 'middle',
    bandId: 'middle',
    label: 'Middle Bowl',
    perStand: BOWL_SECTIONS_PER_STAND,
    extraTags: () => [],
  })
  const upperSections = ringSections(landmarks, {
    prefix: 'U',
    zone: 'upper',
    bandId: 'upper',
    label: 'Upper Bowl',
    perStand: BOWL_SECTIONS_PER_STAND,
    extraTags: (seq) => (seq === 1 || seq === 2 || seq === 13 || seq === 14 ? ['camera'] : []),
  })

  const venue = defineVenue({
    schemaVersion: 1,
    id: ARTHUR_ASHE_VENUE_ID,
    slug: 'arthur-ashe',
    code: 'AAS',
    displayName: 'Arthur Ashe–inspired Digital Arena',
    tournament: {
      name: 'US Open (reference only, unofficial)',
      city: 'New York',
      country: 'United States',
    },
    legal: { brandMode: 'unofficial', commercialUse: 'blocked', disclaimer: UNOFFICIAL_DISCLAIMER },
    court: { lengthM: STANDARD_COURT.lengthM, widthM: STANDARD_COURT.widthM },
    virtualCapacityNote:
      'Virtual community seats of a stylised, original design. This is not the physical seating inventory or capacity of any real stadium.',
    tierPolicies: [
      {
        tier: 'vip_box',
        eligibility: [
          { kind: 'min_crowd_level', level: 3 },
          { kind: 'min_verified_participations', count: 5 },
          { kind: 'no_open_violations' },
        ],
      },
    ],
    sections: [
      ...(zones.has('courtside') ? courtsideSections : []),
      ...(zones.has('lower') ? lowerSections : []),
      ...(zones.has('suite') ? boxes : []),
      ...(zones.has('middle') ? middleSections : []),
      ...(zones.has('upper') ? upperSections : []),
    ],
  })

  const specInput: LayoutSpecInput = {
    schemaVersion: 1,
    layoutVersion:
      options.layoutVersion ??
      (shape === 'octagon' ? 2 : ARTHUR_ASHE_LAYOUT_VERSION) +
        (options.stands ? 2 * ('ABC'.indexOf(options.stands) + 1) : 0),
    endLiftStartAbsXM: options.stands ? STANDS_RAMP_START_ABS_X_M : undefined,
    endLiftEndAbsXM: options.stands ? D.curve.halfLengthM + 0.8 : undefined,
    curve: curveSpec,
    aisleM: 0.8,
    minSeatSpacingM: 0.42,
    bands: (
      [
        {
          id: 'courtside',
          zone: 'courtside',
          firstRowOffsetM: stacked.courtside.first,
          rows: 1,
          rowDepthM: D.courtside.depth,
          baseElevationM: D.courtside.elevation,
          riserM: 0,
          seatPitchM: D.courtside.pitch,
        },
        {
          id: 'lower',
          zone: 'lower',
          firstRowOffsetM: stacked.lower.first,
          rows: stacked.lower.rows,
          rowDepthM: D.lower.depth,
          baseElevationM: stacked.lower.baseElevation,
          riserM: D.lower.riser,
          seatPitchM: D.lower.pitch,
        },
        {
          id: 'suite',
          zone: 'suite',
          firstRowOffsetM: stacked.suite.first,
          rows: D.suite.rows,
          rowDepthM: D.suite.depth,
          baseElevationM: stacked.suite.baseElevation,
          riserM: D.suite.riser,
          seatPitchM: 0.6,
          seatsPerRow: D.suite.seatsPerRow,
        },
        {
          id: 'middle',
          zone: 'middle',
          firstRowOffsetM: stacked.middle.first,
          rows: stacked.middle.rows,
          rowDepthM: D.middle.depth,
          baseElevationM: stacked.middle.baseElevation,
          riserM: D.middle.riser,
          seatPitchM: D.middle.pitch,
        },
        {
          id: 'upper',
          zone: 'upper',
          firstRowOffsetM: stacked.upper.first,
          rows: stacked.upper.rows,
          rowDepthM: D.upper.depth,
          baseElevationM: stacked.upper.baseElevation,
          riserM: D.upper.riser,
          seatPitchM: D.upper.pitch,
        },
      ] as const
    )
      .filter((band) => zones.has(band.zone))
      .map((band) =>
        options.stands
          ? {
              ...band,
              endLiftM:
                STANDS_DESIGNS[options.stands].lifts[band.zone] -
                STANDS_DESIGNS[options.stands].baseLifts[band.zone],
              baseLiftM: STANDS_DESIGNS[options.stands].baseLifts[band.zone],
            }
          : band,
      ),
    targets: isStandardDesign
      ? {
          totalSeats: 11500,
          totalTolerancePct: 1.5,
          tiers: {
            courtside: { seats: 200, tolerancePct: 5 },
            front_row: { seats: 800, tolerancePct: 3 },
            premium: { seats: 2500, tolerancePct: 5 },
            standard: { seats: 7500, tolerancePct: 2 },
            vip_box: { seats: 320, tolerancePct: 0 },
            sponsor_box: { seats: 240, tolerancePct: 0 },
          },
        }
      : undefined,
    rules: [
      {
        when: { zones: ['lower'], tags: ['house'], rowTo: 2 },
        tier: 'front_row',
        inventory: 'house',
      },
      {
        when: { zones: ['upper'], tags: ['camera'], rowTo: 1 },
        tier: 'standard',
        inventory: 'withheld',
      },
      { when: { zones: ['courtside'] }, tier: 'courtside', inventory: 'community' },
      { when: { zones: ['suite'], tags: ['vip'] }, tier: 'vip_box', inventory: 'community' },
      {
        when: { zones: ['suite'], tags: ['sponsor'] },
        tier: 'sponsor_box',
        inventory: 'sponsor_reserved',
      },
      {
        when: { zones: ['suite'], tags: ['prize'] },
        tier: 'sponsor_box',
        inventory: 'sponsor_prize_pool',
      },
      { when: { zones: ['lower'], rowTo: 2 }, tier: 'front_row', inventory: 'community' },
      // Rows D-K of the lower bowl are premium; the rear row sits under the suite overhang.
      {
        when: { zones: ['lower'], rowFrom: 3, rowTo: 10 },
        tier: 'premium',
        inventory: 'community',
      },
      { when: {}, tier: 'standard', inventory: 'community' },
    ],
  }
  return { venue, spec: parseLayoutSpec(specInput) }
}
