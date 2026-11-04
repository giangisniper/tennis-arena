import { z } from 'zod'
import type { EligibilityRule } from '../community/eligibility.ts'
import { SEAT_TIERS, SEAT_ZONES, SECTION_KINDS, STANDS } from '../seats/enums.ts'
import {
  SECTION_CODE_PATTERN,
  VENUE_CODE_PATTERN,
  deriveSectionId,
  type SectionId,
  type VenueId,
} from '../seats/ids.ts'
import { STANDARD_COURT } from './court.ts'
import { VenueConfigError } from './errors.ts'
import { zodIssues } from './layout-spec.ts'

/**
 * VenueDefinition: WHAT exists in a venue (identity, legal posture, tier policies, sections).
 * Pure data. It contains no seats and no geometry beyond each section's angular span: seats come
 * from the generator, and their coordinates live in the SeatLayout (docs/venue-data-model.md).
 */
const positiveInt = z.number().int().positive()

/** Runtime mirror of the community EligibilityRule union (kept in lockstep by a test). */
export const EligibilityRuleSchema = z.discriminatedUnion('kind', [
  z
    .object({ kind: z.literal('rank_top_n'), challengeId: z.string().min(1), n: positiveInt })
    .strict(),
  z.object({ kind: z.literal('min_verified_participations'), count: positiveInt }).strict(),
  z.object({ kind: z.literal('account_age_days'), days: z.number().int().min(0) }).strict(),
  z.object({ kind: z.literal('no_open_violations') }).strict(),
  z.object({ kind: z.literal('challenge_win'), challengeId: z.string().min(1) }).strict(),
  z.object({ kind: z.literal('min_crowd_level'), level: positiveInt }).strict(),
])

export const TierPolicySchema = z
  .object({
    tier: z.enum(SEAT_TIERS),
    /** Explicit eligibility rules for claiming seats of this tier. Required for vip_box. */
    eligibility: z.array(EligibilityRuleSchema),
  })
  .strict()

const sectionTag = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/)

export const VenueSectionInputSchema = z
  .object({
    code: z.string().regex(SECTION_CODE_PATTERN),
    name: z.string().min(1).max(60),
    zone: z.enum(SEAT_ZONES),
    stand: z.enum(STANDS),
    kind: z.enum(SECTION_KINDS),
    bandId: z.string().regex(/^[a-z][a-z0-9_]{0,23}$/),
    /**
     * Angular extent along the reference curve as fractions in [0, 1]. If u1 < u0 the span wraps
     * through the start of the curve. Adjacent sections share boundaries.
     */
    span: z
      .object({ u0: z.number().min(0).max(1), u1: z.number().min(0).max(1) })
      .strict()
      .refine((s) => s.u0 !== s.u1, { message: 'span must not be empty' }),
    tags: z.array(sectionTag).default([]),
  })
  .strict()

const LegalSchema = z
  .object({
    brandMode: z.enum(['unofficial', 'licensed', 'neutral']),
    commercialUse: z.enum(['blocked', 'allowed']),
    disclaimer: z.string().min(1),
  })
  .strict()
  .refine((l) => !(l.brandMode === 'unofficial' && l.commercialUse === 'allowed'), {
    message: 'an unofficial venue can never allow commercial use',
    path: ['commercialUse'],
  })

export const VenueDefinitionInputSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.uuid(),
    slug: z.string().regex(/^[a-z][a-z0-9-]{1,39}$/),
    /** Prefix of every seat code, e.g. AAS. Fixed forever once seats exist. */
    code: z.string().regex(VENUE_CODE_PATTERN),
    displayName: z.string().min(1).max(80),
    tournament: z
      .object({ name: z.string().min(1), city: z.string().min(1), country: z.string().min(1) })
      .strict(),
    legal: LegalSchema,
    court: z
      .object({
        lengthM: z.literal(STANDARD_COURT.lengthM),
        widthM: z.literal(STANDARD_COURT.widthM),
      })
      .strict(),
    /** Must say that seats are virtual and not the physical inventory of a real stadium. */
    virtualCapacityNote: z
      .string()
      .min(1)
      .refine((s) => /virtual/i.test(s), {
        message: 'virtualCapacityNote must state that seats are virtual',
      }),
    tierPolicies: z.array(TierPolicySchema),
    sections: z.array(VenueSectionInputSchema).min(1).max(65535),
  })
  .strict()
  .superRefine((venue, ctx) => {
    const codes = new Set<string>()
    for (const [i, section] of venue.sections.entries()) {
      if (codes.has(section.code)) {
        ctx.addIssue({
          code: 'custom',
          message: `duplicate section code ${section.code}`,
          path: ['sections', i, 'code'],
        })
      }
      codes.add(section.code)
    }
    const tiers = new Set<string>()
    for (const [i, policy] of venue.tierPolicies.entries()) {
      if (tiers.has(policy.tier)) {
        ctx.addIssue({
          code: 'custom',
          message: `duplicate tier policy ${policy.tier}`,
          path: ['tierPolicies', i, 'tier'],
        })
      }
      tiers.add(policy.tier)
    }
  })

export type VenueSectionInput = z.output<typeof VenueSectionInputSchema>
export type TierPolicy = z.output<typeof TierPolicySchema>

export interface VenueSection extends VenueSectionInput {
  /** Derived from (venue id, section code); stable forever. */
  readonly id: SectionId
}

export interface VenueDefinition {
  readonly schemaVersion: 1
  readonly id: VenueId
  readonly slug: string
  readonly code: string
  readonly displayName: string
  readonly tournament: { readonly name: string; readonly city: string; readonly country: string }
  readonly legal: {
    readonly brandMode: 'unofficial' | 'licensed' | 'neutral'
    readonly commercialUse: 'blocked' | 'allowed'
    readonly disclaimer: string
  }
  readonly court: { readonly lengthM: number; readonly widthM: number }
  readonly virtualCapacityNote: string
  readonly tierPolicies: readonly TierPolicy[]
  readonly sections: readonly VenueSection[]
}

export type VenueDefinitionInput = z.input<typeof VenueDefinitionInputSchema>

/** Validates raw venue data and returns the typed definition with derived section ids. */
export function defineVenue(raw: unknown): VenueDefinition {
  const result = VenueDefinitionInputSchema.safeParse(raw)
  if (!result.success) throw new VenueConfigError(zodIssues(result.error))
  const data = result.data
  const venueId = data.id as VenueId
  return {
    ...data,
    id: venueId,
    sections: data.sections.map((section) => ({
      ...section,
      id: deriveSectionId(venueId, section.code),
    })),
  }
}

/** Compile-time proof that the runtime schema and the community EligibilityRule type agree. */
export type EligibilityRuleFromSchema = z.output<typeof EligibilityRuleSchema>
export type AssertEligibilityInSync = EligibilityRuleFromSchema extends EligibilityRule
  ? true
  : never
