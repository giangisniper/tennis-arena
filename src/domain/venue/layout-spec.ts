import { z } from 'zod'
import { SEAT_INVENTORIES, SEAT_TIERS, SEAT_ZONES, STANDS } from '../seats/enums.ts'
import { MAX_ROWS } from '../seats/ids.ts'
import { VenueConfigError } from './errors.ts'

/**
 * LayoutSpec: HOW a venue is drawn (geometry), as opposed to the VenueDefinition, which says WHAT
 * exists (sections, tiers, legal posture). Everything here is generic: nothing refers to a
 * particular stadium. A venue package supplies its own spec.
 *
 * Geometry model: one closed convex "reference curve" in plan (the edge of the playing area).
 * Every seating band is a stack of rows, each an offset of that curve by a distance `d` outward,
 * raised by a rake. Sections are angular spans of the reference curve, so sections line up
 * radially across tiers (like real stadiums).
 */
const positive = z.number().positive()

const RoundedRectCurve = z
  .object({
    kind: z.literal('rounded_rect'),
    /** Half extent along X (the court's long axis), metres. */
    halfLengthM: positive.max(500),
    /** Half extent along Z, metres. */
    halfWidthM: positive.max(500),
    cornerRadiusM: z.number().min(0.5).max(500),
    /** Dense sample count used to evaluate the curve. */
    samples: z.number().int().min(512).max(65536).default(8192),
  })
  .strict()
  .refine((c) => c.cornerRadiusM < Math.min(c.halfLengthM, c.halfWidthM), {
    message: 'cornerRadiusM must be smaller than both half extents',
    path: ['cornerRadiusM'],
  })

const SuperellipseCurve = z
  .object({
    kind: z.literal('superellipse'),
    halfLengthM: positive.max(500),
    halfWidthM: positive.max(500),
    /** 2 is an ellipse; larger values approach a rectangle. */
    exponent: z.number().min(2).max(8),
    samples: z.number().int().min(512).max(65536).default(8192),
  })
  .strict()

/**
 * Rounded octagon: a rectangle whose four corners are cut by 45 degree chamfers, every vertex
 * softened by a fillet. Rows are MITERED offsets (straight sides stay straight and the chamfers
 * lengthen with distance from the court) instead of parallel offsets, which would turn every corner
 * into a big arc and make the outer tiers oval. See docs/stadium-3d.md.
 */
const ChamferedRectCurve = z
  .object({
    kind: z.literal('chamfered_rect'),
    /** Half extent along X at the reference curve (the sharp polygon's flat ends), metres. */
    halfLengthM: positive.max(500),
    /** Half extent along Z at the reference curve, metres. */
    halfWidthM: positive.max(500),
    /** Leg of each chamfer along both axes, measured at the sharp polygon vertex. */
    chamferM: z.number().min(0.5).max(200),
    /** Fillet radius at every vertex of the reference curve (offset 0). */
    cornerRadiusM: z.number().min(0.2).max(100),
    /** Fillet radius gained per metre of offset: a row at offset d has radius cornerRadiusM + growth * d. */
    cornerGrowth: z.number().min(0).max(1).default(0),
    /** Segments per 45 degree fillet arc. */
    arcSegments: z.number().int().min(4).max(256).default(16),
  })
  .strict()
  .refine((c) => c.chamferM < Math.min(c.halfLengthM, c.halfWidthM), {
    message: 'chamferM must be smaller than both half extents',
    path: ['chamferM'],
  })

export const CurveSpecSchema = z.discriminatedUnion('kind', [
  RoundedRectCurve,
  SuperellipseCurve,
  ChamferedRectCurve,
])

const bandId = z.string().regex(/^[a-z][a-z0-9_]{0,23}$/)

export const BandSpecSchema = z
  .object({
    id: bandId,
    zone: z.enum(SEAT_ZONES),
    /** Offset (metres, outward from the reference curve) of row 0. */
    firstRowOffsetM: z.number().min(0).max(1000),
    rows: z.number().int().min(1).max(MAX_ROWS),
    /** Horizontal distance between consecutive rows. */
    rowDepthM: z.number().min(0.6).max(5),
    /** Seat height above the court surface at row 0. */
    baseElevationM: z.number().min(0).max(300),
    /** Height gained per row. The terrace rake is atan(riser / rowDepth). */
    riserM: z.number().min(0).max(1),
    /** Distance between seat centres along a row. */
    seatPitchM: z.number().min(0.4).max(1.5),
    /** Fixed seats per row (boxes). When absent the count follows from the row length and pitch. */
    seatsPerRow: z.number().int().min(1).max(64).optional(),
    /**
     * Extra height of this band behind the baselines (see lift.ts). 0 (default) leaves the band
     * exactly as before; the lift eases to zero through the chamfers toward the long sides.
     */
    endLiftM: z.number().min(0).max(12).default(0),
    /** Uniform lift of the whole band, e.g. a courtside platform. 0 (default) = none. */
    baseLiftM: z.number().min(0).max(5).default(0),
  })
  .strict()
  .refine((b) => b.riserM <= b.rowDepthM, {
    message: 'riserM must not exceed rowDepthM (terrace steeper than 45 degrees)',
    path: ['riserM'],
  })

const tag = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/)

export const TierRuleSchema = z
  .object({
    when: z
      .object({
        zones: z.array(z.enum(SEAT_ZONES)).min(1).optional(),
        stands: z.array(z.enum(STANDS)).min(1).optional(),
        /** A section must carry ALL listed tags. */
        tags: z.array(tag).min(1).optional(),
        rowFrom: z.number().int().min(0).optional(),
        rowTo: z.number().int().min(0).optional(),
      })
      .strict(),
    tier: z.enum(SEAT_TIERS),
    inventory: z.enum(SEAT_INVENTORIES),
  })
  .strict()

/** Optional expected distribution. Checked by analyzeLayout and the venue tests, never forced. */
export const DistributionTargetsSchema = z
  .object({
    totalSeats: z.number().int().positive(),
    totalTolerancePct: z.number().min(0).max(100),
    tiers: z.partialRecord(
      z.enum(SEAT_TIERS),
      z
        .object({ seats: z.number().int().min(0), tolerancePct: z.number().min(0).max(100) })
        .strict(),
    ),
  })
  .strict()

export const LayoutSpecSchema = z
  .object({
    schemaVersion: z.literal(1),
    /** The venue's layout revision. Bump whenever geometry or classification is republished. */
    layoutVersion: z.number().int().min(1),
    curve: CurveSpecSchema,
    /** Total gap left between neighbouring sections along a row. */
    aisleM: z.number().min(0.3).max(3).default(0.8),
    /** Minimum allowed distance between seat centres (also the overlap threshold). */
    minSeatSpacingM: z.number().min(0.3).max(1).default(0.42),
    bands: z.array(BandSpecSchema).min(1).max(16),
    /** First matching rule wins. */
    rules: z.array(TierRuleSchema).min(1),
    targets: DistributionTargetsSchema.optional(),
    /** Where the end-stand lift starts easing in: |x| at which the flat long sides end (metres). */
    endLiftStartAbsXM: z.number().min(0).max(500).optional(),
    /** |x| at which the end-stand lift is complete (default: the end of the long sides' ramp + 4.3 m). */
    endLiftEndAbsXM: z.number().min(0).max(500).optional(),
  })
  .strict()

export type CurveSpec = z.output<typeof CurveSpecSchema>
export type BandSpec = z.output<typeof BandSpecSchema>
export type TierRule = z.output<typeof TierRuleSchema>
export type DistributionTargets = z.output<typeof DistributionTargetsSchema>
export type LayoutSpec = z.output<typeof LayoutSpecSchema>
export type LayoutSpecInput = z.input<typeof LayoutSpecSchema>

function zodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
}

export function parseLayoutSpec(raw: unknown): LayoutSpec {
  const result = LayoutSpecSchema.safeParse(raw)
  if (!result.success) throw new VenueConfigError(zodIssues(result.error))
  return result.data
}

export { zodIssues }
