import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  SCORABLE_EVENT_FIELDS,
  SCORE_INPUT_FIELDS,
  type ScorableEvent,
  type ScoreFn,
  type ScoreInput,
} from '@/domain/community/scoring-contract'
import { collectImports } from '../helpers/imports.ts'
import { repoRoot } from '../helpers/tmp.ts'

/**
 * W3: the scoring function's input carries only verified comment events and a ruleset.
 * No profile attribute, plan, purchase, supporter or sponsor information can reach it.
 * (The engine itself arrives in a later milestone; this pins the contract it must satisfy.)
 */
describe('W3: scoring input contract', () => {
  it('pins the exact input fields', () => {
    expect([...SCORE_INPUT_FIELDS].sort()).toEqual(['events', 'ruleset'])
  })

  it('pins the exact event fields', () => {
    expect([...SCORABLE_EVENT_FIELDS].sort()).toEqual([
      'answersPrompt',
      'contentHash',
      'eventId',
      'kind',
      'localDay',
      'platform',
      'reviewStatus',
      'sourcePostId',
      'subjectKey',
    ])
  })

  it('has no field that could carry person, plan, payment or sponsor data', () => {
    const forbidden =
      /(profile|user|account|member|plan|subscri|purchase|paid|payment|supporter|badge|cosmetic|sponsor|tier|price|order|donat|email|name)/i
    for (const field of SCORABLE_EVENT_FIELDS) expect(field).not.toMatch(forbidden)
    for (const field of SCORE_INPUT_FIELDS) expect(field).not.toMatch(forbidden)
  })

  it('keeps the field lists exhaustive at the type level', () => {
    expectTypeOf<(typeof SCORABLE_EVENT_FIELDS)[number]>().toEqualTypeOf<keyof ScorableEvent>()
    expectTypeOf<(typeof SCORE_INPUT_FIELDS)[number]>().toEqualTypeOf<keyof ScoreInput>()
    expectTypeOf<Parameters<ScoreFn>>().toEqualTypeOf<[ScoreInput]>()
  })

  it('imports nothing, so no other module can leak into scoring', () => {
    const file = path.join(repoRoot, 'src/domain/community/scoring-contract.ts')
    const imports = collectImports(path.dirname(file)).filter((e) => e.file === file)
    expect(imports).toEqual([])
  })
})
