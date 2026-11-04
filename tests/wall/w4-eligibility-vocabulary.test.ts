import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  ELIGIBILITY_RULE_KINDS,
  type EligibilityRule,
  type EligibilityRuleKind,
} from '@/domain/community/eligibility'
import { stripComments } from '../../scripts/guards/flags.ts'
import { repoRoot } from '../helpers/tmp.ts'

/** W4: the eligibility-rule vocabulary is closed and contains no commerce-related predicate. */
describe('W4: eligibility rule vocabulary', () => {
  const COMMERCE_VOCABULARY =
    /(pay|purchas|subscri|member|premium|supporter|donat|sponsor|price|order|cosmetic|commerce|badge|buy|spend)/i

  it('pins the exact set of rule kinds', () => {
    expect([...ELIGIBILITY_RULE_KINDS].sort()).toEqual([
      'account_age_days',
      'challenge_win',
      'min_crowd_level',
      'min_verified_participations',
      'no_open_violations',
      'rank_top_n',
    ])
  })

  it('contains no commerce-related rule kind', () => {
    for (const kind of ELIGIBILITY_RULE_KINDS) expect(kind).not.toMatch(COMMERCE_VOCABULARY)
  })

  it('has no commerce vocabulary anywhere in the rule definitions', () => {
    const source = readFileSync(path.join(repoRoot, 'src/domain/community/eligibility.ts'), 'utf8')
    expect(stripComments(source)).not.toMatch(COMMERCE_VOCABULARY)
  })

  it('keeps the union and the kind list in lockstep at the type level', () => {
    expectTypeOf<EligibilityRule['kind']>().toEqualTypeOf<EligibilityRuleKind>()
  })
})
