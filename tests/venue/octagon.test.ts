import { beforeAll, describe, expect, it } from 'vitest'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { SEAT_INVENTORIES, SEAT_TIERS } from '../../src/domain/seats/enums.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import { seatCodeAt, type SeatLayout } from '../../src/domain/seats/layout.ts'
import { buildCurve, offsetCurve, arcAtU } from '../../src/domain/venue/curve.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { parseLayoutSpec } from '../../src/domain/venue/layout-spec.ts'
import { createArthurAsheVenue } from '../../src/venues/arthur-ashe/index.ts'
import approvedLock from '../../src/venues/arthur-ashe/layout.lock.json'
import candidateLock from '../../src/venues/arthur-ashe/layout.candidate.lock.json'

let approved: SeatLayout
let candidate: SeatLayout
let candidateSpec: ReturnType<typeof createArthurAsheVenue>['spec']
let candidateVenue: ReturnType<typeof createArthurAsheVenue>['venue']

beforeAll(() => {
  const a = createArthurAsheVenue()
  approved = generateSeatLayout({ venue: a.venue, spec: a.spec })
  const c = createArthurAsheVenue({ shape: 'octagon' })
  candidateSpec = c.spec
  candidateVenue = c.venue
  candidate = generateSeatLayout({ venue: c.venue, spec: c.spec, identityFrom: approved })
})

const chamfered = (over: Record<string, unknown> = {}) =>
  buildCurve(
    parseLayoutSpec({
      schemaVersion: 1,
      layoutVersion: 1,
      curve: {
        kind: 'chamfered_rect',
        halfLengthM: 21,
        halfWidthM: 12,
        chamferM: 3.5 - 2 * Math.tan(Math.PI / 8),
        cornerRadiusM: 2,
        cornerGrowth: 0.25,
        ...over,
      },
      bands: [
        {
          id: 'b',
          zone: 'lower',
          firstRowOffsetM: 2,
          rows: 1,
          rowDepthM: 1,
          baseElevationM: 0.5,
          riserM: 0.4,
          seatPitchM: 0.5,
        },
      ],
      rules: [{ when: {}, tier: 'standard', inventory: 'community' }],
    }).curve,
  )

describe('chamfered_rect curve (rounded octagon with mitered rows)', () => {
  it('is a closed curve with unit outward normals and eight contiguous stands', () => {
    const c = chamfered()
    expect(c.x[0]).toBeCloseTo(c.x[c.samples]!, 9)
    expect(c.z[0]).toBeCloseTo(c.z[c.samples]!, 9)
    for (let i = 0; i <= c.samples; i++) {
      expect(Math.hypot(c.nx[i]!, c.nz[i]!)).toBeCloseTo(1, 9)
    }
    expect(c.landmarks.map((l) => l.stand)).toEqual(['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'])
    expect(c.landmarks[0]!.u0).toBe(0)
    expect(c.landmarks[7]!.u1).toBe(1)
    c.landmarks.forEach((l, i) => {
      if (i > 0) expect(l.u0).toBeCloseTo(c.landmarks[i - 1]!.u1, 12)
    })
    expect(c.parallel).toBe(false)
  })

  it('keeps the flat sides at a constant length at every row, so sections there never change size', () => {
    const c = chamfered()
    const length = (stand: string, d: number): number => {
      const l = c.landmarks.find((m) => m.stand === stand)!
      const ring = offsetCurve(c, d)
      return arcAtU(ring, l.u1) - arcAtU(ring, l.u0)
    }
    for (const d of [0, 3, 10, 20, 35]) {
      expect(length('N', d)).toBeCloseTo(35, 6)
      expect(length('S', d)).toBeCloseTo(35, 6)
      expect(length('E', d)).toBeCloseTo(17, 6)
      expect(length('W', d)).toBeCloseTo(17, 6)
    }
  })

  it('gives the chamfers the growth: about 1.66 m per metre of offset, like the old quarter circles', () => {
    const c = chamfered()
    const corner = c.landmarks.find((m) => m.stand === 'NE')!
    const len = (d: number) => {
      const ring = offsetCurve(c, d)
      return arcAtU(ring, corner.u1) - arcAtU(ring, corner.u0)
    }
    const slope = (len(30) - len(10)) / 20
    expect(slope).toBeGreaterThan(1.55)
    expect(slope).toBeLessThan(1.7) // the round design's corners grow by pi/2 = 1.571 per metre
  })

  it('offsets rows as true parallel lines on the flat sides', () => {
    const c = chamfered()
    const n = c.landmarks.find((m) => m.stand === 'N')!
    for (const d of [4, 12, 30]) {
      const ring = offsetCurve(c, d)
      const i0 = Math.round(n.u0 * c.samples)
      const i1 = Math.round(n.u1 * c.samples)
      for (let i = i0; i <= i1; i++) expect(ring.z[i]!).toBeCloseTo(-(12 + d), 9)
    }
  })

  it('rejects fillets that would overlap on the chamfer', () => {
    expect(() => chamfered({ cornerRadiusM: 9 })).toThrow(RangeError)
  })

  it('leaves the approved curve kinds exactly as they were (displacement is the normal)', () => {
    const c = buildCurve(createArthurAsheVenue().spec.curve)
    expect(c.parallel).toBe(true)
    expect(c.wx).toBe(c.nx)
    expect(c.wz).toBe(c.nz)
  })
})

describe('candidate layout v2 (rounded octagon) versus the approved layout v1', () => {
  it('leaves the approved golden lock untouched', () => {
    expect(approved.hash).toBe(approvedLock.hash)
    expect(approved.identityHash).toBe(approvedLock.identityHash)
    expect(approvedLock.layoutVersion).toBe(1)
  })

  it('has the same identity hash, the same count and a new version and geometry hash', () => {
    expect(candidate.seatCount).toBe(11_588)
    expect(candidate.sections).toHaveLength(152)
    expect(candidate.identityHash).toBe(approved.identityHash)
    expect(candidate.layoutVersion).toBe(2)
    expect(candidate.hash).not.toBe(approved.hash)
    expect(candidate.hash).toBe(candidateLock.hash)
    expect(candidateLock.identityHash).toBe(approvedLock.identityHash)
    expect(candidateLock.layoutVersion).toBe(2)
  })

  it('keeps every seat code, UUID, section, row, number, tier and inventory, in the same order', () => {
    for (let i = 0; i < approved.seatCount; i++) {
      const a = seatCodeAt(approved, i)
      expect(seatCodeAt(candidate, i)).toBe(a)
      expect(deriveSeatId(candidate.venueId, a)).toBe(deriveSeatId(approved.venueId, a))
      expect(candidate.rowIndex[i]).toBe(approved.rowIndex[i])
      expect(candidate.seatNumber[i]).toBe(approved.seatNumber[i])
      expect(candidate.tier[i]).toBe(approved.tier[i])
      expect(candidate.inventory[i]).toBe(approved.inventory[i])
      expect(candidate.sectionIndex[i]).toBe(approved.sectionIndex[i])
    }
  })

  it('keeps the section table (codes, kinds, zones, row counts) and the inventory distributions', () => {
    approved.sections.forEach((s, i) => {
      const c = candidate.sections[i]!
      expect([c.code, c.zone, c.kind, c.seatCount, c.startIndex]).toEqual([
        s.code,
        s.zone,
        s.kind,
        s.seatCount,
        s.startIndex,
      ])
      expect(c.rowSeatCounts).toEqual(s.rowSeatCounts)
    })
    const count = (l: SeatLayout, key: 'tier' | 'inventory', n: number) => {
      const out = new Array<number>(n).fill(0)
      for (let i = 0; i < l.seatCount; i++) out[l[key][i]!]!++
      return out
    }
    expect(count(candidate, 'tier', SEAT_TIERS.length)).toEqual(
      count(approved, 'tier', SEAT_TIERS.length),
    )
    expect(count(candidate, 'inventory', SEAT_INVENTORIES.length)).toEqual(
      count(approved, 'inventory', SEAT_INVENTORIES.length),
    )
  })

  it('passes the full M1 analysis: no duplicates, no overlaps, sections valid, distribution met', () => {
    const report = analyzeLayout(candidate, {
      court: candidateVenue.court,
      verifyIds: true,
      targets: candidateSpec.targets,
    })
    expect(report.duplicates).toEqual({ codes: 0, ids: 0 })
    expect(report.overlaps.pairs).toBe(0)
    expect(report.membership.outsideSection).toBe(0)
    expect(report.invalidTransforms.count).toBe(0)
    expect(report.distribution.ok).toBe(true)
    expect(report.ok).toBe(true)
  })

  it('meets the minimum seat spacing in every row, with no forced geometry', () => {
    let min = Infinity
    let max = 0
    for (const s of candidate.sections) {
      let at = s.startIndex
      for (const count of s.rowSeatCounts) {
        for (let k = 0; k + 1 < count; k++) {
          const i = at + k
          const d =
            Math.hypot(
              candidate.positionsMm[i * 3]! - candidate.positionsMm[(i + 1) * 3]!,
              candidate.positionsMm[i * 3 + 2]! - candidate.positionsMm[(i + 1) * 3 + 2]!,
            ) / 1000
          min = Math.min(min, d)
          max = Math.max(max, d)
        }
        at += count
      }
    }
    expect(min).toBeGreaterThanOrEqual(candidateSpec.minSeatSpacingM)
    expect(max).toBeLessThan(0.75) // no gaps: spacing stays close to the design pitch
  })

  it('moves seats only slightly: the octagon circumscribes the round bowl it replaces', () => {
    let worst = 0
    for (let i = 0; i < approved.seatCount; i++) {
      worst = Math.max(
        worst,
        Math.hypot(
          approved.positionsMm[i * 3]! - candidate.positionsMm[i * 3]!,
          approved.positionsMm[i * 3 + 2]! - candidate.positionsMm[i * 3 + 2]!,
        ) / 1000,
      )
    }
    expect(worst).toBeLessThan(4)
    // Heights are untouched: only plan positions change.
    for (let i = 0; i < approved.seatCount; i++) {
      expect(candidate.positionsMm[i * 3 + 1]).toBe(approved.positionsMm[i * 3 + 1])
    }
  })

  it('refuses unsafe geometry instead of forcing it (a much smaller bowl cannot hold the seats)', () => {
    const small = createArthurAsheVenue({ shape: 'octagon' })
    const squeezed = parseLayoutSpec({
      ...small.spec,
      curve: { ...small.spec.curve, halfLengthM: 12, halfWidthM: 7, chamferM: 1.4 },
    })
    expect(() =>
      generateSeatLayout({ venue: small.venue, spec: squeezed, identityFrom: approved }),
    ).toThrow(/spacing|minimum/i)
  })
})
