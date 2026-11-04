import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import {
  createSeatLayoutIndex,
  seatCodeAt,
  seatTransformAt,
  type SeatLayout,
} from '../../src/domain/seats/layout.ts'
import { decodeSeatLayout, serializeSeatLayout } from '../../src/domain/seats/layout-binary.ts'
import { seatForward } from '../../src/domain/seats/transform.ts'
import {
  defineVenue,
  type VenueSection,
  type VenueSectionInput,
} from '../../src/domain/venue/definition.ts'
import { VenueConfigError } from '../../src/domain/venue/errors.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { parseLayoutSpec } from '../../src/domain/venue/layout-spec.ts'
import {
  createOvalVenue,
  createRectVenue,
  rectSpecInput,
  venueBase,
} from '../helpers/test-venues.ts'
import { repoRoot } from '../helpers/tmp.ts'

/** Signed distance outside a rounded rectangle (positive outside). */
function distanceOutsideRoundedRect(x: number, z: number, X: number, Z: number, R: number): number {
  const qx = Math.abs(x) - (X - R)
  const qz = Math.abs(z) - (Z - R)
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R
}

/** A section as authored input (the derived id is not part of the input schema). */
function input(section: VenueSection): VenueSectionInput {
  const { id: _id, ...rest } = section
  void _id
  return { ...rest, tags: [...rest.tags] }
}

const codes = (layout: SeatLayout) =>
  Array.from({ length: layout.seatCount }, (_, i) => seatCodeAt(layout, i))

describe('generator: rounded-rectangle venue', () => {
  const { venue, spec } = createRectVenue()
  const layout = generateSeatLayout({ venue, spec })

  it('produces a valid, fully consistent layout', () => {
    const report = analyzeLayout(layout, { court: venue.court, verifyIds: true })
    expect(
      report.ok,
      JSON.stringify(report.overlaps) + JSON.stringify(report.invalidTransforms),
    ).toBe(true)
    expect(layout.seatCount).toBe(layout.sections.reduce((n, s) => n + s.seatCount, 0))
    expect(layout.sections.map((s) => s.code)).toEqual(venue.sections.map((s) => s.code))
  })

  it('stores each section as one contiguous range in section order', () => {
    let expected = 0
    for (const [ordinal, section] of layout.sections.entries()) {
      expect(section.startIndex).toBe(expected)
      for (let i = section.startIndex; i < section.startIndex + section.seatCount; i++) {
        expect(layout.sectionIndex[i]).toBe(ordinal)
      }
      expected += section.seatCount
    }
  })

  it('numbers rows from the court outward and seats clockwise seen from above', () => {
    const index = createSeatLayoutIndex(layout)
    const at = (code: string) =>
      seatTransformAt(
        layout,
        index.layout.sections.findIndex((s) => s.code === code) >= 0
          ? layout.sections[index.sectionOrdinalByCode.get(code)!]!.startIndex
          : -1,
      )
    expect(at('R01').x).toBeGreaterThan(0) // R01 = east stand
    // North straight (R07): numbers increase towards +X; south (R03): towards -X; east (R01): towards +Z; west (R05): towards -Z.
    const rowSeats = (code: string) => {
      const s = layout.sections[index.sectionOrdinalByCode.get(code)!]!
      return Array.from({ length: s.rowSeatCounts[0]! }, (_, k) =>
        seatTransformAt(layout, s.startIndex + k),
      )
    }
    const north = rowSeats('R07')
    const south = rowSeats('R03')
    const east = rowSeats('R01')
    const west = rowSeats('R05')
    expect(north[north.length - 1]!.x).toBeGreaterThan(north[0]!.x)
    expect(south[south.length - 1]!.x).toBeLessThan(south[0]!.x)
    expect(east[east.length - 1]!.z).toBeGreaterThan(east[0]!.z)
    expect(west[west.length - 1]!.z).toBeLessThan(west[0]!.z)
  })

  it('places every seat on its row offset curve with the specified elevation and rake', () => {
    const band = spec.bands[0]!
    const curve = spec.curve as Extract<typeof spec.curve, { kind: 'rounded_rect' }>
    for (let i = 0; i < layout.seatCount; i += 7) {
      const row = layout.rowIndex[i]!
      const t = seatTransformAt(layout, i)
      const d = distanceOutsideRoundedRect(
        t.x,
        t.z,
        curve.halfLengthM,
        curve.halfWidthM,
        curve.cornerRadiusM,
      )
      expect(d).toBeCloseTo(band.firstRowOffsetM + row * band.rowDepthM, 2)
      expect(t.y).toBeCloseTo(band.baseElevationM + row * band.riserM, 3)
      expect(t.pitch).toBeCloseTo(Math.atan2(band.riserM, band.rowDepthM), 3)
    }
  })

  it('makes every seat face the court along the inward normal', () => {
    for (let i = 0; i < layout.seatCount; i += 5) {
      const t = seatTransformAt(layout, i)
      const f = seatForward(t.yaw)
      // facing the centre within 80 degrees and unit length
      const toCentre = (f.x * -t.x + f.z * -t.z) / Math.hypot(t.x, t.z)
      expect(toCentre).toBeGreaterThan(Math.cos((80 * Math.PI) / 180))
    }
    const north = seatTransformAt(
      layout,
      layout.sections.find((s) => s.stand === 'N')!.startIndex + 3,
    )
    expect(seatForward(north.yaw).z).toBeGreaterThan(0.99) // north stand faces south (+Z)
    const east = seatTransformAt(
      layout,
      layout.sections.find((s) => s.stand === 'E')!.startIndex + 3,
    )
    expect(seatForward(east.yaw).x).toBeLessThan(-0.99) // east stand faces west (-X)
  })

  it('is deterministic: identical input gives byte-identical output and the same hash', () => {
    const again = generateSeatLayout({ venue, spec })
    expect(again.hash).toBe(layout.hash)
    expect(Buffer.from(serializeSeatLayout(again))).toEqual(
      Buffer.from(serializeSeatLayout(layout)),
    )
  })

  it('decodes back to the same layout', () => {
    const decoded = decodeSeatLayout(serializeSeatLayout(layout))
    expect(codes(decoded)).toEqual(codes(layout))
    expect(decoded.hash).toBe(layout.hash)
  })

  it('a different layout version changes the hash but not any identity', () => {
    const v2 = generateSeatLayout({
      venue,
      spec: parseLayoutSpec(rectSpecInput({ layoutVersion: 2 })),
    })
    expect(v2.hash).not.toBe(layout.hash)
    expect(v2.identityHash).toBe(layout.identityHash)
    expect(codes(v2)).toEqual(codes(layout))
  })
})

describe('generator is generic (no stadium is built in)', () => {
  it('generates a valid layout for a superellipse venue with a different code and sections', () => {
    const { venue, spec } = createOvalVenue()
    const layout = generateSeatLayout({ venue, spec })
    const report = analyzeLayout(layout, { court: venue.court, verifyIds: true })
    expect(report.ok).toBe(true)
    expect(layout.venueCode).toBe('TST')
    expect(seatCodeAt(layout, 0)).toMatch(/^TST-O1-A-01$/)
    expect(layout.seatCount).toBeGreaterThan(300)
    expect(generateSeatLayout({ venue, spec }).hash).toBe(layout.hash)
  })

  it('the generic engine mentions no particular stadium', () => {
    for (const dir of ['src/domain/venue', 'src/domain/seats', 'src/domain/shared']) {
      for (const file of readdirSync(path.join(repoRoot, dir))) {
        if (!file.endsWith('.ts')) continue
        const text = readFileSync(path.join(repoRoot, dir, file), 'utf8')
        expect(text, `${dir}/${file}`).not.toMatch(/ashe|arthur|us open|wimbledon|roland|laver/i)
      }
    }
  })
})

describe('identity survives geometry changes ("re-anchoring by code")', () => {
  const { venue, spec } = createRectVenue()
  const published = generateSeatLayout({ venue, spec })

  it('keeps every seat code and UUID when the geometry changes, and only the geometry changes', () => {
    const redrawn = parseLayoutSpec(
      rectSpecInput({
        layoutVersion: 2,
        curve: {
          kind: 'rounded_rect',
          halfLengthM: 20.5,
          halfWidthM: 12.4,
          cornerRadiusM: 4.5,
          samples: 2048,
        },
        bands: [
          { ...rectSpecInput().bands[0]!, rowDepthM: 0.95, riserM: 0.35, baseElevationM: 0.6 },
        ],
      }),
    )
    const next = generateSeatLayout({ venue, spec: redrawn, identityFrom: published })
    expect(next.identityHash).toBe(published.identityHash)
    expect(codes(next)).toEqual(codes(published))
    const ids = (l: SeatLayout) => codes(l).map((c) => deriveSeatId(l.venueId, c))
    expect(ids(next)).toEqual(ids(published))
    expect(next.hash).not.toBe(published.hash)
    expect(Array.from(next.positionsMm)).not.toEqual(Array.from(published.positionsMm))
    expect(analyzeLayout(next, { court: venue.court }).ok).toBe(true)
  })

  it('WITHOUT identityFrom, a geometry change would change seat counts and therefore identities', () => {
    const wider = parseLayoutSpec(
      rectSpecInput({
        curve: {
          kind: 'rounded_rect',
          halfLengthM: 24,
          halfWidthM: 12,
          cornerRadiusM: 4,
          samples: 2048,
        },
      }),
    )
    const naive = generateSeatLayout({ venue, spec: wider })
    expect(naive.identityHash).not.toBe(published.identityHash)
  })

  it('freezes seat classification per row; only new rows follow the new rules', () => {
    const rules = [{ when: {}, tier: 'premium' as const, inventory: 'community' as const }]
    const moreRows = parseLayoutSpec(
      rectSpecInput({ rules, bands: [{ ...rectSpecInput().bands[0]!, rows: 4 }] }),
    )
    const next = generateSeatLayout({ venue, spec: moreRows, identityFrom: published })
    const tiers = new Set<number>()
    const oldRows = new Set<number>()
    for (let i = 0; i < next.seatCount; i++) {
      if (next.rowIndex[i]! < 3) {
        oldRows.add(next.tier[i]!)
      } else tiers.add(next.tier[i]!)
    }
    expect([...oldRows]).toEqual([0]) // existing rows stay standard
    expect([...tiers]).toEqual([1]) // the new row is premium
    // Every previously published code still exists, in the same section/row/number.
    const after = new Set(codes(next))
    for (const code of codes(published)) expect(after.has(code)).toBe(true)
    expect(next.seatCount).toBeGreaterThan(published.seatCount)
  })

  it('refuses to retire existing sections or rows unless explicitly allowed', () => {
    const fewerSections = defineVenue(venueBase(venue.sections.slice(0, 4).map(input)))
    expect(() =>
      generateSeatLayout({ venue: fewerSections, spec, identityFrom: published }),
    ).toThrow(VenueConfigError)
    const lessSeats = generateSeatLayout({
      venue: fewerSections,
      spec,
      identityFrom: published,
      allowRetirement: true,
    })
    expect(lessSeats.sections.length).toBe(4)

    const fewerRows = parseLayoutSpec(
      rectSpecInput({ bands: [{ ...rectSpecInput().bands[0]!, rows: 2 }] }),
    )
    expect(() => generateSeatLayout({ venue, spec: fewerRows, identityFrom: published })).toThrow(
      /lose rows/,
    )
  })

  it('adds new sections without touching existing identities', () => {
    const base = createRectVenue()
    const half = defineVenue(venueBase(base.venue.sections.slice(0, 4).map(input)))
    const old = generateSeatLayout({ venue: half, spec: base.spec })
    const full = generateSeatLayout({ venue: base.venue, spec: base.spec, identityFrom: old })
    const fullCodes = new Set(codes(full))
    for (const code of codes(old)) expect(fullCodes.has(code)).toBe(true)
    expect(full.sections.length).toBe(8)
  })

  it('refuses a re-anchoring that would squeeze seats below the minimum spacing', () => {
    const tight = parseLayoutSpec(
      rectSpecInput({
        curve: {
          kind: 'rounded_rect',
          halfLengthM: 14,
          halfWidthM: 8,
          cornerRadiusM: 3,
          samples: 2048,
        },
      }),
    )
    expect(() => generateSeatLayout({ venue, spec: tight, identityFrom: published })).toThrow(
      /below the 0.42 m minimum/,
    )
  })

  it("refuses identity from another venue's layout", () => {
    const other = createOvalVenue()
    const otherLayout = generateSeatLayout({
      venue: { ...other.venue, id: 'fe941a3f-e1ea-4f5e-b38f-d16ecebd63e8' as never },
      spec: other.spec,
    })
    expect(() => generateSeatLayout({ venue, spec, identityFrom: otherLayout })).toThrow(
      /belongs to venue/,
    )
  })
})

describe('generator rejects configurations it cannot satisfy', () => {
  it('fails clearly when a section is too small to hold any seat', () => {
    const { venue, spec } = createRectVenue()
    const tiny = defineVenue(
      venueBase([
        { ...input(venue.sections[0]!), tags: [], span: { u0: 0, u1: 0.0005 } },
        input(venue.sections[1]!),
      ]),
    )
    expect(() => generateSeatLayout({ venue: tiny, spec })).toThrow(/received no seats/)
  })

  it('fails when fixed seats-per-row cannot fit the spacing', () => {
    const { venue } = createRectVenue()
    const boxSpec = parseLayoutSpec(
      rectSpecInput({ bands: [{ ...rectSpecInput().bands[0]!, seatsPerRow: 40 }] }),
    )
    const boxes = defineVenue(
      venueBase([
        { ...input(venue.sections[0]!), kind: 'box', tags: [], span: { u0: 0, u1: 0.05 } },
      ]),
    )
    expect(() => generateSeatLayout({ venue: boxes, spec: boxSpec })).toThrow(
      /below the 0.42 m minimum/,
    )
  })
})
