import { isTierInventoryCompatible } from '../seats/enums.ts'
import type { VenueDefinition, VenueSection } from './definition.ts'
import { VenueConfigError } from './errors.ts'
import type { BandSpec, LayoutSpec } from './layout-spec.ts'
import { classifyRow } from './rules.ts'

const EPS = 1e-9

function spanIntervals(span: { readonly u0: number; readonly u1: number }): [number, number][] {
  return span.u1 > span.u0
    ? [[span.u0, span.u1]]
    : [
        [span.u0, 1],
        [0, span.u1],
      ]
}

function overlaps(a: VenueSection, b: VenueSection): boolean {
  for (const [a0, a1] of spanIntervals(a.span)) {
    for (const [b0, b1] of spanIntervals(b.span)) {
      if (a0 < b1 - EPS && b0 < a1 - EPS) return true
    }
  }
  return false
}

/**
 * Cross-validates a venue definition against its layout spec and returns every problem found.
 * (Each schema already validates its own shape; this checks that the two fit together.)
 */
export function validateVenueGeometry(venue: VenueDefinition, spec: LayoutSpec): string[] {
  const issues: string[] = []
  const bands = new Map<string, BandSpec>()
  for (const band of spec.bands) {
    if (bands.has(band.id)) issues.push(`duplicate band id ${band.id}`)
    bands.set(band.id, band)
    if (band.seatPitchM < spec.minSeatSpacingM - EPS) {
      issues.push(
        `band ${band.id}: seatPitchM ${band.seatPitchM} is below minSeatSpacingM ${spec.minSeatSpacingM}`,
      )
    }
  }

  const extents = spec.bands
    .map((band) => ({
      id: band.id,
      start: band.firstRowOffsetM - band.rowDepthM / 2,
      end: band.firstRowOffsetM + (band.rows - 1) * band.rowDepthM + band.rowDepthM / 2,
    }))
    .sort((a, b) => a.start - b.start)
  for (let i = 1; i < extents.length; i++) {
    const previous = extents[i - 1]!
    const current = extents[i]!
    if (current.start < previous.end - EPS) {
      issues.push(`bands ${previous.id} and ${current.id} overlap radially`)
    }
  }

  const sectionsByBand = new Map<string, VenueSection[]>()
  for (const section of venue.sections) {
    const band = bands.get(section.bandId)
    if (!band) {
      issues.push(`section ${section.code}: unknown band ${section.bandId}`)
      continue
    }
    if (band.zone !== section.zone) {
      issues.push(
        `section ${section.code}: zone ${section.zone} differs from band ${band.id} zone ${band.zone}`,
      )
    }
    if (section.kind === 'box' && band.seatsPerRow === undefined) {
      issues.push(
        `section ${section.code}: box sections need a band with seatsPerRow (band ${band.id})`,
      )
    }
    if (section.kind === 'seating' && band.seatsPerRow !== undefined) {
      issues.push(
        `section ${section.code}: band ${band.id} has fixed seatsPerRow and only holds box sections`,
      )
    }
    const list = sectionsByBand.get(band.id) ?? []
    list.push(section)
    sectionsByBand.set(band.id, list)
  }

  for (const [bandId, list] of sectionsByBand) {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (overlaps(list[i]!, list[j]!)) {
          issues.push(
            `sections ${list[i]!.code} and ${list[j]!.code} overlap within band ${bandId}`,
          )
        }
      }
    }
  }

  const vipPolicy = venue.tierPolicies.find((policy) => policy.tier === 'vip_box')
  const seen = new Set<string>()
  const once = (message: string) => {
    if (!seen.has(message)) {
      seen.add(message)
      issues.push(message)
    }
  }
  for (const section of venue.sections) {
    const band = bands.get(section.bandId)
    if (!band) continue
    for (let row = 0; row < band.rows; row++) {
      const result = classifyRow(spec.rules, section, row)
      if (!result) {
        once(`no tier rule matches section ${section.code} row ${row}`)
        break
      }
      if (!isTierInventoryCompatible(result.tier, result.inventory)) {
        once(
          `rule gives section ${section.code} the invalid combination ${result.tier}/${result.inventory}`,
        )
      }
      if (result.tier === 'vip_box' && result.inventory === 'community') {
        if (!vipPolicy || vipPolicy.eligibility.length === 0) {
          once(
            'vip_box seats require a tierPolicy for vip_box with at least one explicit eligibility rule',
          )
        }
      }
    }
  }
  return issues
}

export function assertValidVenueGeometry(venue: VenueDefinition, spec: LayoutSpec): void {
  const issues = validateVenueGeometry(venue, spec)
  if (issues.length > 0) throw new VenueConfigError(issues)
}
