import { describe, expect, it } from 'vitest'
import { ELIGIBILITY_RULE_KINDS } from '../../src/domain/community/eligibility.ts'
import { deriveSectionId } from '../../src/domain/seats/ids.ts'
import {
  EligibilityRuleSchema,
  defineVenue,
  type VenueSectionInput,
} from '../../src/domain/venue/definition.ts'
import { VenueConfigError } from '../../src/domain/venue/errors.ts'
import { parseLayoutSpec, type LayoutSpecInput } from '../../src/domain/venue/layout-spec.ts'
import { classifyRow, ruleMatches } from '../../src/domain/venue/rules.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { validateVenueGeometry } from '../../src/domain/venue/validate.ts'
import { rectSpecInput, TEST_VENUE_ID, venueBase } from '../helpers/test-venues.ts'

const section = (over: Partial<VenueSectionInput> = {}): VenueSectionInput => ({
  code: 'A01',
  name: 'Section A01',
  zone: 'lower',
  stand: 'N',
  kind: 'seating',
  bandId: 'ring',
  span: { u0: 0, u1: 0.5 },
  tags: [],
  ...over,
})

function issuesOf(fn: () => unknown): string[] {
  try {
    fn()
    return []
  } catch (error) {
    if (error instanceof VenueConfigError) return [...error.issues]
    throw error
  }
}

describe('VenueDefinition schema', () => {
  it('accepts a valid venue and derives stable section ids', () => {
    const venue = defineVenue(
      venueBase([section(), section({ code: 'A02', span: { u0: 0.5, u1: 1 } })]),
    )
    expect(venue.sections.map((s) => s.id)).toEqual([
      deriveSectionId(TEST_VENUE_ID, 'A01'),
      deriveSectionId(TEST_VENUE_ID, 'A02'),
    ])
    expect(venue.sections[0]!.tags).toEqual([])
  })

  it.each([
    ['non-standard court length', { court: { lengthM: 24, widthM: 10.97 } }, 'court.lengthM'],
    ['non-standard court width', { court: { lengthM: 23.77, widthM: 11 } }, 'court.widthM'],
    ['lowercase venue code', { code: 'tst' }, 'code'],
    ['venue code too long', { code: 'ABCDEFG' }, 'code'],
    ['venue id that is not a UUID', { id: 'arthur-ashe' }, 'id'],
    ['bad slug', { slug: 'Bad Slug' }, 'slug'],
    [
      'capacity note that does not say virtual',
      { virtualCapacityNote: 'Official capacity.' },
      'virtualCapacityNote',
    ],
    [
      'unofficial venue with commercial use allowed',
      { legal: { brandMode: 'unofficial', commercialUse: 'allowed', disclaimer: 'x' } },
      'commercialUse',
    ],
    ['unknown extra field', { surprise: true }, 'surprise'],
    ['no sections', { sections: [] }, 'sections'],
  ])('rejects %s', (_name, override, path) => {
    const issues = issuesOf(() => defineVenue({ ...venueBase([section()]), ...override }))
    expect(issues.length, _name).toBeGreaterThan(0)
    expect(issues.join('\n')).toContain(path)
  })

  it('rejects bad section data and reports every problem at once', () => {
    const issues = issuesOf(() =>
      defineVenue(
        venueBase([
          section({ code: 'A01' }),
          section({ code: 'A01' }), // duplicate
          section({ code: 'bad-code' }),
          section({ code: 'A03', span: { u0: 0.3, u1: 0.3 } }),
          section({ code: 'A04', span: { u0: -0.1, u1: 1.2 } }),
          section({ code: 'A05', tags: ['Bad Tag'] }),
        ]),
      ),
    )
    const text = issues.join('\n')
    expect(text).toMatch(/duplicate section code A01/)
    expect(text).toMatch(/sections\.2\.code/)
    expect(text).toMatch(/span must not be empty/)
    expect(text).toMatch(/sections\.4\.span/)
    expect(text).toMatch(/sections\.5\.tags/)
    expect(issues.length).toBeGreaterThanOrEqual(5)
  })

  it('rejects duplicate tier policies and unknown eligibility rules', () => {
    const dup = issuesOf(() =>
      defineVenue(
        venueBase([section()], {
          tierPolicies: [
            { tier: 'vip_box', eligibility: [] },
            { tier: 'vip_box', eligibility: [] },
          ],
        }),
      ),
    )
    expect(dup.join()).toMatch(/duplicate tier policy/)
    const unknown = issuesOf(() =>
      defineVenue(
        venueBase([section()], {
          tierPolicies: [{ tier: 'vip_box', eligibility: [{ kind: 'paid_membership' }] }],
        }),
      ),
    )
    expect(unknown.length).toBeGreaterThan(0)
  })

  it('keeps the runtime eligibility schema in lockstep with the community rule vocabulary', () => {
    const samples: Record<(typeof ELIGIBILITY_RULE_KINDS)[number], unknown> = {
      rank_top_n: { kind: 'rank_top_n', challengeId: 'c1', n: 10 },
      min_verified_participations: { kind: 'min_verified_participations', count: 3 },
      account_age_days: { kind: 'account_age_days', days: 30 },
      no_open_violations: { kind: 'no_open_violations' },
      challenge_win: { kind: 'challenge_win', challengeId: 'c2' },
      min_crowd_level: { kind: 'min_crowd_level', level: 2 },
    }
    expect(Object.keys(samples).sort()).toEqual([...ELIGIBILITY_RULE_KINDS].sort())
    for (const kind of ELIGIBILITY_RULE_KINDS) {
      expect(EligibilityRuleSchema.safeParse(samples[kind]).success, kind).toBe(true)
    }
    expect(EligibilityRuleSchema.safeParse({ kind: 'purchase_premium' }).success).toBe(false)
  })
})

describe('LayoutSpec schema', () => {
  it('applies defaults', () => {
    const spec = parseLayoutSpec({
      ...rectSpecInput(),
      aisleM: undefined,
      minSeatSpacingM: undefined,
    })
    expect(spec.aisleM).toBe(0.8)
    expect(spec.minSeatSpacingM).toBe(0.42)
    expect('samples' in spec.curve && spec.curve.samples).toBe(2048)
  })

  const band = rectSpecInput().bands[0]!
  it.each([
    ['no bands', { bands: [] }],
    ['no rules', { rules: [] }],
    ['zero rows', { bands: [{ ...band, rows: 0 }] }],
    ['negative offset', { bands: [{ ...band, firstRowOffsetM: -1 }] }],
    ['pitch below 0.4 m', { bands: [{ ...band, seatPitchM: 0.3 }] }],
    ['row depth below 0.6 m', { bands: [{ ...band, rowDepthM: 0.4 }] }],
    ['terrace steeper than 45 degrees', { bands: [{ ...band, riserM: 0.95, rowDepthM: 0.9 }] }],
    ['bad band id', { bands: [{ ...band, id: 'Ring 1' }] }],
    [
      'corner radius not smaller than the half width',
      { curve: { kind: 'rounded_rect', halfLengthM: 20, halfWidthM: 12, cornerRadiusM: 12 } },
    ],
    [
      'too few curve samples',
      {
        curve: {
          kind: 'rounded_rect',
          halfLengthM: 20,
          halfWidthM: 12,
          cornerRadiusM: 4,
          samples: 10,
        },
      },
    ],
    ['unknown curve kind', { curve: { kind: 'blob' } }],
    [
      'superellipse exponent below 2',
      { curve: { kind: 'superellipse', halfLengthM: 20, halfWidthM: 12, exponent: 1.5 } },
    ],
    ['unknown tier in a rule', { rules: [{ when: {}, tier: 'gold', inventory: 'community' }] }],
    ['layout version 0', { layoutVersion: 0 }],
  ] as [string, Record<string, unknown>][])('rejects %s', (_name, override) => {
    expect(
      issuesOf(() => parseLayoutSpec({ ...rectSpecInput(), ...override })).length,
      _name,
    ).toBeGreaterThan(0)
  })
})

describe('tier rules', () => {
  const rules = parseLayoutSpec(
    rectSpecInput({
      rules: [
        {
          when: { zones: ['upper'], tags: ['camera'], rowTo: 1 },
          tier: 'standard',
          inventory: 'withheld',
        },
        {
          when: { stands: ['N', 'S'], rowFrom: 2, rowTo: 4 },
          tier: 'premium',
          inventory: 'community',
        },
        { when: {}, tier: 'standard', inventory: 'community' },
      ],
    }),
  ).rules
  const subject = { zone: 'upper', stand: 'N', tags: ['camera', 'corner'] } as const

  it('matches on zone, stand, all listed tags and a row range', () => {
    expect(ruleMatches(rules[0]!, subject, 1)).toBe(true)
    expect(ruleMatches(rules[0]!, subject, 2)).toBe(false)
    expect(ruleMatches(rules[0]!, { ...subject, tags: ['corner'] }, 0)).toBe(false)
    expect(ruleMatches(rules[1]!, { ...subject, zone: 'lower' }, 3)).toBe(true)
    expect(ruleMatches(rules[1]!, { ...subject, stand: 'E' }, 3)).toBe(false)
    expect(ruleMatches(rules[1]!, subject, 1)).toBe(false)
  })

  it('applies the first matching rule', () => {
    expect(classifyRow(rules, subject, 0)).toEqual({ tier: 'standard', inventory: 'withheld' })
    expect(classifyRow(rules, { ...subject, tags: [] }, 3)).toEqual({
      tier: 'premium',
      inventory: 'community',
    })
    expect(classifyRow(rules, { ...subject, tags: [], stand: 'W' }, 3)).toEqual({
      tier: 'standard',
      inventory: 'community',
    })
    expect(classifyRow(rules.slice(0, 1), { ...subject, tags: [] }, 0)).toBeNull()
  })
})

describe('cross-validation of venue and layout spec (invalid configurations)', () => {
  const okSections = [
    section({ code: 'A01', span: { u0: 0, u1: 0.5 } }),
    section({ code: 'A02', span: { u0: 0.5, u1: 1 } }),
  ]
  const venue = (sections = okSections, extra: Record<string, unknown> = {}) =>
    defineVenue(venueBase(sections, extra))
  const spec = (input: Partial<LayoutSpecInput> = {}) => parseLayoutSpec(rectSpecInput(input))

  it('accepts a consistent pair', () => {
    expect(validateVenueGeometry(venue(), spec())).toEqual([])
  })

  it('flags unknown bands and zone mismatches', () => {
    const issues = validateVenueGeometry(
      venue([
        section({ bandId: 'nope' }),
        section({ code: 'A02', zone: 'upper', span: { u0: 0.5, u1: 1 } }),
      ]),
      spec(),
    )
    expect(issues.join('\n')).toMatch(/unknown band nope/)
    expect(issues.join('\n')).toMatch(/zone upper differs from band ring zone lower/)
  })

  it('flags overlapping sections in one band, including across the wrap point', () => {
    const overlap = validateVenueGeometry(
      venue([
        section({ code: 'A01', span: { u0: 0, u1: 0.6 } }),
        section({ code: 'A02', span: { u0: 0.5, u1: 1 } }),
      ]),
      spec(),
    )
    expect(overlap.join()).toMatch(/A01 and A02 overlap/)
    const wrapOverlap = validateVenueGeometry(
      venue([
        section({ code: 'A01', span: { u0: 0.9, u1: 0.1 } }),
        section({ code: 'A02', span: { u0: 0.05, u1: 0.3 } }),
      ]),
      spec(),
    )
    expect(wrapOverlap.join()).toMatch(/overlap/)
    const wrapOk = validateVenueGeometry(
      venue([
        section({ code: 'A01', span: { u0: 0.9, u1: 0.1 } }),
        section({ code: 'A02', span: { u0: 0.1, u1: 0.9 } }),
      ]),
      spec(),
    )
    expect(wrapOk).toEqual([])
  })

  it('flags bands that overlap radially', () => {
    const second = { ...rectSpecInput().bands[0]!, id: 'inner', firstRowOffsetM: 2.5 }
    const issues = validateVenueGeometry(
      venue([...okSections, section({ code: 'B01', bandId: 'inner', span: { u0: 0, u1: 0.5 } })]),
      spec({ bands: [rectSpecInput().bands[0]!, second] }),
    )
    expect(issues.join()).toMatch(/overlap radially/)
  })

  it('flags a seat pitch below the minimum spacing', () => {
    const band = { ...rectSpecInput().bands[0]!, seatPitchM: 0.45 }
    expect(
      validateVenueGeometry(venue(), spec({ bands: [band], minSeatSpacingM: 0.5 })).join(),
    ).toMatch(/below minSeatSpacingM/)
  })

  it('keeps boxes and ordinary sections in separate kinds of band', () => {
    const boxBand = { ...rectSpecInput().bands[0]!, seatsPerRow: 4 }
    expect(validateVenueGeometry(venue(), spec({ bands: [boxBand] })).join()).toMatch(
      /only holds box sections/,
    )
    expect(validateVenueGeometry(venue([section({ kind: 'box' })]), spec()).join()).toMatch(
      /box sections need a band with seatsPerRow/,
    )
  })

  it('flags rows that no tier rule covers', () => {
    const issues = validateVenueGeometry(
      venue(),
      spec({ rules: [{ when: { zones: ['upper'] }, tier: 'standard', inventory: 'community' }] }),
    )
    expect(issues.join()).toMatch(/no tier rule matches section A01 row 0/)
  })

  it('refuses tier/inventory combinations that would mix sponsor and community seats', () => {
    const community = validateVenueGeometry(
      venue(),
      spec({ rules: [{ when: {}, tier: 'sponsor_box', inventory: 'community' }] }),
    )
    expect(community.join()).toMatch(/invalid combination sponsor_box\/community/)
    const sponsorInOrdinaryTier = validateVenueGeometry(
      venue(),
      spec({ rules: [{ when: {}, tier: 'premium', inventory: 'sponsor_reserved' }] }),
    )
    expect(sponsorInOrdinaryTier.join()).toMatch(/invalid combination premium\/sponsor_reserved/)
  })

  it('requires an explicit eligibility rule set for claimable VIP seats', () => {
    const vipRules: Partial<LayoutSpecInput> = {
      rules: [{ when: {}, tier: 'vip_box', inventory: 'community' }],
    }
    expect(validateVenueGeometry(venue(), spec(vipRules)).join()).toMatch(
      /vip_box seats require a tierPolicy/,
    )
    const emptyPolicy = venue(okSections, { tierPolicies: [{ tier: 'vip_box', eligibility: [] }] })
    expect(validateVenueGeometry(emptyPolicy, spec(vipRules)).join()).toMatch(
      /vip_box seats require a tierPolicy/,
    )
    const withPolicy = venue(okSections, {
      tierPolicies: [{ tier: 'vip_box', eligibility: [{ kind: 'min_crowd_level', level: 3 }] }],
    })
    expect(validateVenueGeometry(withPolicy, spec(vipRules))).toEqual([])
  })

  it('the generator refuses invalid input and lists every problem together', () => {
    const bad = venue([
      section({ bandId: 'nope' }),
      section({ code: 'A02', span: { u0: 0.5, u1: 1 }, zone: 'upper' }),
    ])
    const issues = issuesOf(() => generateSeatLayout({ venue: bad, spec: spec() }))
    expect(issues.length).toBeGreaterThanOrEqual(2)
  })
})
