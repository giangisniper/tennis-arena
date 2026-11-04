import { roundedRectLandmarks } from '../../src/domain/venue/curve.ts'
import {
  defineVenue,
  type VenueDefinition,
  type VenueSectionInput,
} from '../../src/domain/venue/definition.ts'
import {
  parseLayoutSpec,
  type LayoutSpec,
  type LayoutSpecInput,
} from '../../src/domain/venue/layout-spec.ts'
import { UNOFFICIAL_DISCLAIMER } from '../../src/domain/venue/commercial-use.ts'

/**
 * Small generic venues for engine tests. Nothing here is Arthur Ashe: they prove that the generator
 * works for any plan shape (rounded rectangle, superellipse), venue code and section naming.
 */
export const TEST_VENUE_ID = '0b2c6f0e-6b4a-4d6f-9a53-3f1d0c7c9a11'

export interface TestVenue {
  readonly venue: VenueDefinition
  readonly spec: LayoutSpec
}

export function venueBase(sections: VenueSectionInput[], overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    id: TEST_VENUE_ID,
    slug: 'test-arena',
    code: 'TST',
    displayName: 'Test Arena',
    tournament: { name: 'Test Open', city: 'Testville', country: 'Testland' },
    legal: { brandMode: 'neutral', commercialUse: 'blocked', disclaimer: UNOFFICIAL_DISCLAIMER },
    court: { lengthM: 23.77, widthM: 10.97 },
    virtualCapacityNote: 'Virtual seats of a test design.',
    tierPolicies: [],
    sections,
    ...overrides,
  }
}

export function rectSpecInput(overrides: Partial<LayoutSpecInput> = {}): LayoutSpecInput {
  return {
    schemaVersion: 1,
    layoutVersion: 1,
    curve: {
      kind: 'rounded_rect',
      halfLengthM: 20,
      halfWidthM: 12,
      cornerRadiusM: 4,
      samples: 2048,
    },
    aisleM: 0.8,
    minSeatSpacingM: 0.42,
    bands: [
      {
        id: 'ring',
        zone: 'lower',
        firstRowOffsetM: 2,
        rows: 3,
        rowDepthM: 0.9,
        baseElevationM: 0.5,
        riserM: 0.3,
        seatPitchM: 0.5,
      },
    ],
    rules: [{ when: {}, tier: 'standard', inventory: 'community' }],
    ...overrides,
  }
}

/** Eight sections, one per landmark of the rounded rectangle. */
export function createRectVenue(specOverrides: Partial<LayoutSpecInput> = {}): TestVenue {
  const spec = rectSpecInput(specOverrides)
  const curve = spec.curve
  if (curve.kind !== 'rounded_rect') throw new Error('rect venue needs a rounded_rect curve')
  const sections: VenueSectionInput[] = roundedRectLandmarks(
    parseLayoutSpec(spec).curve as Extract<LayoutSpec['curve'], { kind: 'rounded_rect' }>,
  ).map((landmark, i) => ({
    code: `R${String(i + 1).padStart(2, '0')}`,
    name: `Ring ${i + 1}`,
    zone: 'lower' as const,
    stand: landmark.stand,
    kind: 'seating' as const,
    bandId: 'ring',
    span: { u0: Math.round(landmark.u0 * 1e6) / 1e6, u1: Math.round(landmark.u1 * 1e6) / 1e6 },
    tags: [landmark.kind],
  }))
  return { venue: defineVenue(venueBase(sections)), spec: parseLayoutSpec(spec) }
}

/** A superellipse (oval-ish) venue with six equal sections. */
export function createOvalVenue(): TestVenue {
  const spec = rectSpecInput({
    curve: { kind: 'superellipse', halfLengthM: 26, halfWidthM: 17, exponent: 2.6, samples: 4096 },
    bands: [
      {
        id: 'ring',
        zone: 'lower',
        firstRowOffsetM: 3,
        rows: 4,
        rowDepthM: 0.85,
        baseElevationM: 0.9,
        riserM: 0.4,
        seatPitchM: 0.5,
      },
    ],
  })
  const stands = ['E', 'SE', 'S', 'W', 'NW', 'N'] as const
  const sections: VenueSectionInput[] = stands.map((stand, i) => ({
    code: `O${i + 1}`,
    name: `Oval ${i + 1}`,
    zone: 'lower' as const,
    stand,
    kind: 'seating' as const,
    bandId: 'ring',
    span: { u0: i / 6, u1: (i + 1) / 6 },
    tags: [],
  }))
  return { venue: defineVenue(venueBase(sections)), spec: parseLayoutSpec(spec) }
}
