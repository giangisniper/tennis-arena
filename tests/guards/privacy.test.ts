import { afterEach, describe, expect, it } from 'vitest'
import { auditPublicData, findPrivacyViolations } from '../../scripts/guards/privacy.ts'
import { makeTempProject, repoRoot, type TempProject } from '../helpers/tmp.ts'

let project: TempProject | undefined
afterEach(() => project?.cleanup())

const goodFan = {
  nickname: 'AceFan',
  avatarKey: 'a1',
  seatCode: 'AAS-114-C-07',
  optedIn: true,
  achievements: [],
}

describe('guard: public snapshot privacy (stub)', () => {
  it('accepts anonymous aggregates and opted-in public fan fields', () => {
    const snapshot = { totals: { claimed: 12, available: 11488 }, fans: [goodFan] }
    expect(findPrivacyViolations(snapshot, 's.json')).toEqual([])
  })

  it.each([
    'email',
    'username',
    'instagramHandle',
    'igsid',
    'open_id',
    'comment_text',
    'evidenceRef',
    'iban',
    'purchaseId',
    'supporterSince',
    'ipAddress',
  ])('rejects a %s key anywhere', (key) => {
    expect(findPrivacyViolations({ nested: [{ [key]: 'x' }] }, 's.json').length).toBeGreaterThan(0)
  })

  it('rejects fan records that are not opted in', () => {
    expect(
      findPrivacyViolations({ fans: [{ ...goodFan, optedIn: false }] }, 's.json').length,
    ).toBeGreaterThan(0)
    const { optedIn: _omitted, ...missing } = goodFan
    void _omitted
    expect(findPrivacyViolations({ fans: [missing] }, 's.json').length).toBeGreaterThan(0)
  })

  it('rejects fan records with non-public fields', () => {
    expect(
      findPrivacyViolations({ holders: [{ ...goodFan, country: 'IT' }] }, 's.json').length,
    ).toBeGreaterThan(0)
  })

  it('scans public/data files, rejecting unexpected file types and bad JSON', async () => {
    project = makeTempProject({
      'public/data/ok.json': JSON.stringify({ totals: { claimed: 1 } }),
      'public/data/bad.json': JSON.stringify({ email: 'a@b.c' }),
      'public/data/broken.json': '{ not json',
      'public/data/photo.png': 'x',
      'public/data/occupancy.bin': 'x',
    })
    const violations = await auditPublicData(project.dir)
    expect(violations).toHaveLength(3)
  })

  it('passes when there is no public/data directory yet, and on the real repository', async () => {
    project = makeTempProject({ 'README.md': 'x' })
    expect(await auditPublicData(project.dir)).toEqual([])
    expect(await auditPublicData(repoRoot)).toEqual([])
  })
})
