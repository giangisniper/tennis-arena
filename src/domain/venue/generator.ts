import { endLiftAt } from './lift.ts'
import { inventoryCode, isTierInventoryCompatible, tierCode } from '../seats/enums.ts'
import type { VenueId } from '../seats/ids.ts'
import {
  LAYOUT_FORMAT_VERSION,
  computeIdentityHash,
  deriveSectionIndex,
  type LayoutSection,
  type SeatLayout,
  type SeatLayoutBody,
} from '../seats/layout.ts'
import { encodeSeatLayout } from '../seats/layout-binary.ts'
import { metresToMm, radiansToAngleUnits, radiansToSignedAngleUnits } from '../seats/transform.ts'
import {
  arcAtU,
  buildCurve,
  offsetCurve,
  pointAtArc,
  pointAtU,
  type OffsetCurve,
  type PlanCurve,
} from './curve.ts'
import type { VenueDefinition, VenueSection } from './definition.ts'
import { VenueConfigError } from './errors.ts'
import type { BandSpec, LayoutSpec } from './layout-spec.ts'
import { classifyRow } from './rules.ts'
import { assertValidVenueGeometry } from './validate.ts'

/**
 * Deterministic seat layout generator.
 *
 * Same venue + same spec  =>  byte-identical layout (and therefore the same hash). All output is
 * quantized to millimetres and 1/65536 turn; no randomness; no clock; no iteration over unordered
 * collections. Seats are produced section by section in the order of `venue.sections`, row 0
 * (nearest the court) first, numbered clockwise as seen from above.
 *
 * IDENTITY: seat codes depend only on (section code, row index, seat number). Rows' seat counts are
 * normally derived from geometry. To change geometry WITHOUT changing identity, pass the previously
 * published layout as `identityFrom`: its seat counts and classification are then frozen per
 * (section, row) and only positions are recomputed ("re-anchoring by code").
 */
export interface GenerateInput {
  readonly venue: VenueDefinition
  readonly spec: LayoutSpec
  /** A published layout whose seat identities must survive this regeneration. */
  readonly identityFrom?: SeatLayoutBody
  /** Allow sections or rows present in `identityFrom` to disappear. Off by default. */
  readonly allowRetirement?: boolean
}

interface FrozenRows {
  readonly counts: readonly number[]
  readonly tier: readonly number[]
  readonly inventory: readonly number[]
}

interface Accumulator {
  readonly positions: number[]
  readonly yaw: number[]
  readonly pitch: number[]
  readonly rowIndex: number[]
  readonly seatNumber: number[]
  readonly tier: number[]
  readonly inventory: number[]
  readonly rowCounts: number[]
}

function frozenRowsByCode(layout: SeatLayoutBody): Map<string, FrozenRows> {
  const out = new Map<string, FrozenRows>()
  for (const section of layout.sections) {
    const tier: number[] = []
    const inventory: number[] = []
    let cursor = section.startIndex
    for (const count of section.rowSeatCounts) {
      tier.push(count > 0 ? layout.tier[cursor]! : 0)
      inventory.push(count > 0 ? layout.inventory[cursor]! : 0)
      cursor += count
    }
    out.set(section.code, { counts: section.rowSeatCounts, tier, inventory })
  }
  return out
}

function sectionSpanLength(span: VenueSection['span']): number {
  return span.u1 > span.u0 ? span.u1 - span.u0 : span.u1 + 1 - span.u0
}

export function generateSeatLayout(input: GenerateInput): SeatLayout {
  const { venue, spec } = input
  assertValidVenueGeometry(venue, spec)

  const frozen = input.identityFrom ? frozenRowsByCode(input.identityFrom) : null
  if (input.identityFrom && input.identityFrom.venueId !== venue.id) {
    throw new VenueConfigError([
      `identityFrom belongs to venue ${input.identityFrom.venueId}, not ${venue.id}`,
    ])
  }

  const curve = buildCurve(spec.curve)
  const bands = new Map(spec.bands.map((band) => [band.id, band]))
  const sectionsByBand = new Map<string, number[]>()
  venue.sections.forEach((section, ordinal) => {
    const list = sectionsByBand.get(section.bandId) ?? []
    list.push(ordinal)
    sectionsByBand.set(section.bandId, list)
  })

  const accumulators: Accumulator[] = venue.sections.map(() => ({
    positions: [],
    yaw: [],
    pitch: [],
    rowIndex: [],
    seatNumber: [],
    tier: [],
    inventory: [],
    rowCounts: [],
  }))

  const problems: string[] = []
  for (const band of spec.bands) {
    const ordinals = sectionsByBand.get(band.id) ?? []
    if (ordinals.length === 0) continue
    const pitchAngle = Math.atan2(band.riserM, band.rowDepthM)
    const pitchUnits = radiansToSignedAngleUnits(pitchAngle)

    for (let row = 0; row < band.rows; row++) {
      const ring = offsetCurve(curve, band.firstRowOffsetM + row * band.rowDepthM)
      const elevationMm = metresToMm(band.baseElevationM + row * band.riserM)
      for (const ordinal of ordinals) {
        placeRow({
          section: venue.sections[ordinal]!,
          acc: accumulators[ordinal]!,
          band,
          spec,
          ring,
          row,
          elevationMm,
          liftAt:
            band.endLiftM > 0 || band.baseLiftM > 0
              ? (x: number) =>
                  endLiftAt(
                    band,
                    spec.endLiftStartAbsXM ?? spec.curve.halfLengthM - 3.5,
                    spec.endLiftEndAbsXM ?? spec.curve.halfLengthM + 0.8,
                    x,
                  )
              : undefined,
          pitchUnits,
          frozenRows: frozen?.get(venue.sections[ordinal]!.code),
          problems,
        })
      }
    }
  }
  if (problems.length > 0) throw new VenueConfigError(problems)

  // Identity may never silently disappear.
  if (frozen && !input.allowRetirement) {
    const lost: string[] = []
    const byCode = new Map(venue.sections.map((s) => [s.code, s]))
    for (const [code, rows] of frozen) {
      const section = byCode.get(code)
      const band = section ? bands.get(section.bandId) : undefined
      if (!section || !band)
        lost.push(`section ${code} would be removed (${sum(rows.counts)} seats)`)
      else if (rows.counts.length > band.rows)
        lost.push(`section ${code} would lose rows beyond ${band.rows}`)
    }
    if (lost.length > 0)
      throw new VenueConfigError(
        lost.map((m) => `${m}; pass allowRetirement to retire seats deliberately`),
      )
  }

  const sections: LayoutSection[] = []
  let cursor = 0
  venue.sections.forEach((section, ordinal) => {
    const acc = accumulators[ordinal]!
    const seatCount = acc.rowIndex.length
    if (seatCount === 0) {
      problems.push(`section ${section.code} received no seats; its band is too small for its span`)
      return
    }
    const band = bands.get(section.bandId)!
    sections.push({
      code: section.code,
      name: section.name,
      zone: section.zone,
      stand: section.stand,
      kind: section.kind,
      startIndex: cursor,
      seatCount,
      rowSeatCounts: acc.rowCounts,
      boundsMm: boundsOf(acc.positions),
      outlineMm: outlineOf(curve, section, band),
    })
    cursor += seatCount
  })
  if (problems.length > 0) throw new VenueConfigError(problems)

  const seatCount = cursor
  const positionsMm = new Int32Array(seatCount * 3)
  const yaw = new Uint16Array(seatCount)
  const pitch = new Int16Array(seatCount)
  const rowIndex = new Uint16Array(seatCount)
  const seatNumber = new Uint16Array(seatCount)
  const tier = new Uint8Array(seatCount)
  const inventory = new Uint8Array(seatCount)
  let at = 0
  for (const acc of accumulators) {
    positionsMm.set(acc.positions, at * 3)
    yaw.set(acc.yaw, at)
    pitch.set(acc.pitch, at)
    rowIndex.set(acc.rowIndex, at)
    seatNumber.set(acc.seatNumber, at)
    tier.set(acc.tier, at)
    inventory.set(acc.inventory, at)
    at += acc.rowIndex.length
  }

  const body: SeatLayoutBody = {
    formatVersion: LAYOUT_FORMAT_VERSION,
    layoutVersion: spec.layoutVersion,
    venueId: venue.id as VenueId,
    venueCode: venue.code,
    venueSlug: venue.slug,
    identityHash: computeIdentityHash(venue.id, sections),
    seatCount,
    sections,
    positionsMm,
    yaw,
    pitch,
    rowIndex,
    seatNumber,
    tier,
    inventory,
    sectionIndex: deriveSectionIndex(sections, seatCount),
  }
  const { hash } = encodeSeatLayout(body)
  return { ...body, hash }
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0)

interface PlaceRowArgs {
  readonly section: VenueSection
  readonly acc: Accumulator
  readonly band: BandSpec
  readonly spec: LayoutSpec
  readonly ring: OffsetCurve
  readonly row: number
  readonly elevationMm: number
  /** End-stand lift in metres at plan position x (absent: no lift). */
  readonly liftAt: ((x: number) => number) | undefined
  readonly pitchUnits: number
  readonly frozenRows: FrozenRows | undefined
  readonly problems: string[]
}

function placeRow(args: PlaceRowArgs): void {
  const {
    section,
    acc,
    band,
    spec,
    ring,
    row,
    elevationMm,
    liftAt,
    pitchUnits,
    frozenRows,
    problems,
  } = args

  const s0 = arcAtU(ring, section.span.u0)
  const s1 = arcAtU(ring, section.span.u1 > section.span.u0 ? section.span.u1 : section.span.u1 + 1)
  const margin = spec.aisleM / 2
  const usable = s1 - s0 - 2 * margin

  const isFrozen = frozenRows !== undefined && row < frozenRows.counts.length
  const count = isFrozen
    ? frozenRows.counts[row]!
    : (band.seatsPerRow ?? Math.max(0, Math.floor(usable / band.seatPitchM + 1e-9)))

  let classification: { tier: number; inventory: number } | null = null
  if (isFrozen) {
    classification = { tier: frozenRows.tier[row]!, inventory: frozenRows.inventory[row]! }
  } else {
    const result = classifyRow(spec.rules, section, row)
    if (!result) {
      problems.push(`no tier rule matches section ${section.code} row ${row}`)
      return
    }
    if (!isTierInventoryCompatible(result.tier, result.inventory)) {
      problems.push(`invalid tier/inventory for section ${section.code} row ${row}`)
      return
    }
    classification = { tier: tierCode(result.tier), inventory: inventoryCode(result.inventory) }
  }

  acc.rowCounts.push(count)
  if (count === 0) return

  const spacing = usable / count
  if (spacing < spec.minSeatSpacingM - 1e-9) {
    problems.push(
      `section ${section.code} row ${row}: ${count} seats leave ${spacing.toFixed(3)} m spacing, below the ${spec.minSeatSpacingM} m minimum`,
    )
    return
  }

  for (let k = 0; k < count; k++) {
    const p = pointAtArc(ring, s0 + margin + (k + 0.5) * spacing)
    const y = liftAt
      ? metresToMm(band.baseElevationM + row * band.riserM + liftAt(p.x))
      : elevationMm
    acc.positions.push(metresToMm(p.x), y, metresToMm(p.z))
    // The seat faces the inward normal: forward = (sin yaw, cos yaw) = (-nx, -nz).
    acc.yaw.push(radiansToAngleUnits(Math.atan2(-p.nx, -p.nz)))
    acc.pitch.push(pitchUnits)
    acc.rowIndex.push(row)
    acc.seatNumber.push(k + 1)
    acc.tier.push(classification.tier)
    acc.inventory.push(classification.inventory)
  }
}

function boundsOf(positions: readonly number[]): [number, number, number, number, number, number] {
  let minX = Infinity
  let minY = Infinity
  let minZ = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let maxZ = -Infinity
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!
    const y = positions[i + 1]!
    const z = positions[i + 2]!
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
    if (z < minZ) minZ = z
    if (z > maxZ) maxZ = z
  }
  return [minX, minY, minZ, maxX, maxY, maxZ]
}

/** Closed plan polygon of the section: inner edge forward, outer edge back. Millimetres. */
function outlineOf(curve: PlanCurve, section: VenueSection, band: BandSpec): number[] {
  const inner = band.firstRowOffsetM - band.rowDepthM / 2
  const outer = band.firstRowOffsetM + (band.rows - 1) * band.rowDepthM + band.rowDepthM / 2
  const spanU = sectionSpanLength(section.span)
  const approxLength = spanU * (curve.length + 2 * Math.PI * ((inner + outer) / 2))
  const steps = Math.min(48, Math.max(2, Math.ceil(approxLength / 2)))
  const points: number[] = []
  for (let j = 0; j <= steps; j++) {
    const p = pointAtU(curve, section.span.u0 + (j * spanU) / steps, inner)
    points.push(metresToMm(p.x), metresToMm(p.z))
  }
  for (let j = steps; j >= 0; j--) {
    const p = pointAtU(curve, section.span.u0 + (j * spanU) / steps, outer)
    points.push(metresToMm(p.x), metresToMm(p.z))
  }
  return points
}
