import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  COSMETIC_CAPABILITIES,
  DIGITAL_ENTITLEMENT_FIELDS,
  type DigitalEntitlement,
} from '@/domain/commerce/entitlements'
import { stripComments } from '../../scripts/guards/flags.ts'
import { listSourceFiles } from '../helpers/imports.ts'
import { repoRoot } from '../helpers/tmp.ts'

/**
 * W8 (contract level in M0): a paid item can only ever be cosmetic, and nothing about it can
 * reach points, seats, tenure or rank. Behavioural tests (revoking an entitlement leaves a seeded
 * community state untouched) are added when those entities exist in a later milestone.
 */
describe('W8: entitlements are cosmetic only and isolated from the community', () => {
  it('pins the capability allow-list', () => {
    expect([...COSMETIC_CAPABILITIES].sort()).toEqual([
      'avatar_accessory',
      'avatar_skin',
      'profile_theme',
      'seat_skin',
      'seat_visual_effect',
      'self_stats_view',
      'supporter_badge',
    ])
  })

  it('has no capability that touches competition, ranking, eligibility or discoverability', () => {
    const forbidden =
      /(point|rank|eligib|priorit|chance|entry|score|search|discover|tier|boost|vote|predict|early|queue)/i
    for (const capability of COSMETIC_CAPABILITIES) expect(capability).not.toMatch(forbidden)
  })

  it('has no voluntary-support capability (support grants nothing)', () => {
    for (const capability of COSMETIC_CAPABILITIES)
      expect(capability).not.toMatch(/(support(?!er_badge)|donat|contribut)/i)
  })

  it('pins the entitlement fields, none of which links to a community entity', () => {
    expect([...DIGITAL_ENTITLEMENT_FIELDS].sort()).toEqual([
      'capability',
      'id',
      'productId',
      'profileId',
      'revokeReason',
      'revokedAt',
      'source',
      'validFrom',
      'validTo',
    ])
    const community = /(seat|point|rank|score|tenure|assignment|challenge|campaign|ledger)/i
    for (const field of DIGITAL_ENTITLEMENT_FIELDS) expect(field).not.toMatch(community)
    expectTypeOf<(typeof DIGITAL_ENTITLEMENT_FIELDS)[number]>().toEqualTypeOf<
      keyof DigitalEntitlement
    >()
  })

  it('keeps community, social, identity and seat code free of commerce vocabulary', () => {
    const vocabulary = new RegExp(
      `(${[...COSMETIC_CAPABILITIES].join('|')}|DigitalEntitlement|PaymentProvider|ProductCatalog|payment|purchase|subscription|checkout)`,
      'i',
    )
    for (const dir of ['community', 'social', 'identity', 'seats']) {
      for (const file of listSourceFiles(path.join(repoRoot, 'src/domain', dir))) {
        const code = stripComments(readFileSync(file, 'utf8'))
        expect(code, path.relative(repoRoot, file)).not.toMatch(vocabulary)
      }
    }
  })
})
