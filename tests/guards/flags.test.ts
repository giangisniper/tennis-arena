import { afterEach, describe, expect, it } from 'vitest'
import {
  analyzeFlagsSource,
  APPROVAL_FILE,
  auditFlags,
  stripComments,
} from '../../scripts/guards/flags.ts'
import { makeTempProject, repoRoot, type TempProject } from '../helpers/tmp.ts'

let project: TempProject | undefined
afterEach(() => project?.cleanup())

const GOOD_FLAGS = `
export const COMMERCE_MODE = 'off' as const
export const COMMERCE_FLAGS = {
  paymentsEnabled: false,
  storeEnabled: false,
} as const
`
const GOOD_MODE = `export type CommerceMode = 'off'\n`
const VALID_APPROVAL =
  'Authorized by: Founder\nDate: 2030-01-01\nScope: voluntary support link only\n'

function files(extra: Record<string, string> = {}): Record<string, string> {
  return { 'src/config/flags.ts': GOOD_FLAGS, 'src/domain/commerce/mode.ts': GOOD_MODE, ...extra }
}

describe('guard: commerce flag audit', () => {
  it('passes for flags that are all literal false and mode off', async () => {
    project = makeTempProject(files())
    expect(await auditFlags(project.dir)).toEqual([])
  })

  it('fails when a flag is true and no approval exists', async () => {
    project = makeTempProject(
      files({
        'src/config/flags.ts': GOOD_FLAGS.replace('storeEnabled: false', 'storeEnabled: true'),
      }),
    )
    const violations = await auditFlags(project.dir)
    expect(violations.length).toBeGreaterThan(0)
    expect(violations[0]?.message).toContain('storeEnabled')
    expect(violations[0]?.message).toContain(APPROVAL_FILE)
  })

  it('fails when a flag is a non-literal expression', async () => {
    project = makeTempProject(
      files({
        'src/config/flags.ts': GOOD_FLAGS.replace(
          'paymentsEnabled: false',
          'paymentsEnabled: someValue',
        ),
      }),
    )
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it("fails when COMMERCE_MODE is anything but 'off'", async () => {
    project = makeTempProject(
      files({ 'src/config/flags.ts': GOOD_FLAGS.replace("'off'", "'sandbox'") }),
    )
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it('fails when the CommerceMode type is widened', async () => {
    project = makeTempProject(
      files({ 'src/domain/commerce/mode.ts': "export type CommerceMode = 'off' | 'live'\n" }),
    )
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it('accepts an enabling change only with a complete written authorization', async () => {
    const enabled = GOOD_FLAGS.replace('storeEnabled: false', 'storeEnabled: true')
    project = makeTempProject(
      files({ 'src/config/flags.ts': enabled, [APPROVAL_FILE]: VALID_APPROVAL }),
    )
    expect(await auditFlags(project.dir)).toEqual([])
    project.cleanup()

    project = makeTempProject(
      files({ 'src/config/flags.ts': enabled, [APPROVAL_FILE]: 'Authorized by: Founder\n' }),
    )
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it('never relaxes purity, even with an approval: no environment reads', async () => {
    project = makeTempProject(
      files({
        'src/config/flags.ts': GOOD_FLAGS + '\nexport const leaked = process.env.ANYTHING\n',
        [APPROVAL_FILE]: VALID_APPROVAL,
      }),
    )
    const violations = await auditFlags(project.dir)
    expect(violations.some((v) => v.message.includes('environment'))).toBe(true)
  })

  it('never relaxes purity, even with an approval: no imports', async () => {
    project = makeTempProject(
      files({
        'src/config/flags.ts': "import x from './x'\n" + GOOD_FLAGS,
        [APPROVAL_FILE]: VALID_APPROVAL,
      }),
    )
    expect((await auditFlags(project.dir)).some((v) => v.message.includes('import'))).toBe(true)
  })

  it('fails when shipped code reads commerce-related environment variables', async () => {
    project = makeTempProject(
      files({ 'src/app/pay.ts': 'export const k = process.env.STRIPE_SECRET_KEY' }),
    )
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it('fails when flags.ts is missing', async () => {
    project = makeTempProject({ 'src/domain/commerce/mode.ts': GOOD_MODE })
    expect((await auditFlags(project.dir)).length).toBeGreaterThan(0)
  })

  it('ignores the words in comments (the real flags.ts documents process.env in a comment)', () => {
    const source =
      '/* never use process.env or import anything */\n// process.env too\n' + GOOD_FLAGS
    expect(analyzeFlagsSource(source)).toEqual({ purity: [], enabling: [] })
    expect(stripComments('a // c\nb')).toBe('a \nb')
  })

  it('passes on the real repository', async () => {
    expect(await auditFlags(repoRoot)).toEqual([])
  })
})
