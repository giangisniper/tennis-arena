import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { COMMERCE_FLAGS, COMMERCE_MODE } from '@/config/flags'
import type { CommerceMode } from '@/domain/commerce'
import { analyzeFlagsSource, modeTypeIsOff } from '../../scripts/guards/flags.ts'
import { repoRoot } from '../helpers/tmp.ts'

describe('commerce is disabled in the real configuration', () => {
  it("COMMERCE_MODE is the literal 'off' and the CommerceMode type cannot be anything else", () => {
    expect(COMMERCE_MODE).toBe('off')
    expectTypeOf(COMMERCE_MODE).toEqualTypeOf<'off'>()
    expectTypeOf<CommerceMode>().toEqualTypeOf<'off'>()
  })

  it('every commerce flag is the literal false, at runtime and in the type', () => {
    const values = Object.values(COMMERCE_FLAGS)
    expect(values.length).toBeGreaterThan(0)
    for (const value of values) expect(value).toBe(false)
    expectTypeOf<(typeof COMMERCE_FLAGS)[keyof typeof COMMERCE_FLAGS]>().toEqualTypeOf<false>()
  })

  it('the flags file is pure and its source passes the audit', () => {
    const source = readFileSync(path.join(repoRoot, 'src/config/flags.ts'), 'utf8')
    expect(analyzeFlagsSource(source)).toEqual({ purity: [], enabling: [] })
    expect(
      modeTypeIsOff(readFileSync(path.join(repoRoot, 'src/domain/commerce/mode.ts'), 'utf8')),
    ).toBe(true)
  })

  it('no commerce approval file exists, so nothing has been authorized', () => {
    expect(() =>
      readFileSync(path.join(repoRoot, 'docs/approvals/commerce-authorization.md'), 'utf8'),
    ).toThrow()
  })
})
