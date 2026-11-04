import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { evaluateClaim } from '../../src/domain/seats/claimability.ts'
import { inventoryFromCode, statusFromCode, tierFromCode } from '../../src/domain/seats/enums.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import {
  createSeatLayoutIndex,
  indexOfSeatCode,
  seatAt,
  seatCodeAt,
  seatTransformAt,
} from '../../src/domain/seats/layout.ts'
import { seatForward } from '../../src/domain/seats/transform.ts'
import { STANDARD_COURT } from '../../src/domain/venue/court.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { isCommercialUseAllowed } from '../../src/domain/venue/commercial-use.ts'
import { createArthurAsheVenue } from '../../src/venues/arthur-ashe/definition.ts'
import { repoRoot } from '../helpers/tmp.ts'

const ashe = createArthurAsheVenue()
const { venue, spec } = ashe
const layout = generateSeatLayout(ashe)
const report = analyzeLayout(layout, { court: venue.court, verifyIds: true, targets: spec.targets })
const index = createSeatLayoutIndex(layout)

describe('Arthur Ashe-inspired venue: the ~11,500-seat design', () => {
  it('generates about 11,500 valid virtual seats', () => {
    expect(layout.seatCount).toBeGreaterThanOrEqual(11_500 * 0.985)
    expect(layout.seatCount).toBeLessThanOrEqual(11_500 * 1.015)
    expect(report.ok, JSON.stringify(report.distribution) + JSON.stringify(report.overlaps)).toBe(
      true,
    )
    expect(report.duplicates).toEqual({ codes: 0, ids: 0 })
    expect(report.invalidTransforms.count).toBe(0)
    expect(report.overlaps.pairs).toBe(0)
    expect(report.membership.outsideSection).toBe(0)
    expect(report.overlaps.minNeighbourM).toBeGreaterThanOrEqual(0.42)
  })

  it('meets the documented tier distribution', () => {
    expect(report.distribution.checked).toBe(true)
    expect(report.distribution.ok).toBe(true)
    for (const row of report.distribution.tiers)
      expect(row.withinTolerance, `${row.tier} ${row.actual} vs ${row.target}`).toBe(true)
    expect(report.countsByTier.vip_box).toBe(320)
    expect(report.countsByTier.sponsor_box).toBe(240)
    expect(report.countsByTier.courtside).toBeGreaterThan(150)
    expect(Object.values(report.countsByTier).reduce((a, b) => a + b, 0)).toBe(layout.seatCount)
  })

  it('has four major stands plus corners, stacked bowls and a suite level', () => {
    const stands = new Set(layout.sections.map((s) => s.stand))
    expect([...stands].sort()).toEqual(['E', 'N', 'NE', 'NW', 'S', 'SE', 'SW', 'W'])
    expect(report.countsByZone.courtside).toBeGreaterThan(0)
    for (const zone of ['lower', 'suite', 'middle', 'upper'] as const)
      expect(report.countsByZone[zone]).toBeGreaterThan(1000 * (zone === 'suite' ? 0.5 : 1))
    const sectionCounts = new Map<string, number>()
    for (const s of layout.sections) sectionCounts.set(s.zone, (sectionCounts.get(s.zone) ?? 0) + 1)
    expect(sectionCounts.get('lower')).toBe(24)
    expect(sectionCounts.get('middle')).toBe(24)
    expect(sectionCounts.get('upper')).toBe(24)
    expect(sectionCounts.get('courtside')).toBe(10)
    expect(sectionCounts.get('suite')).toBe(70)
  })

  it('stacks the bowls vertically: courtside < lower < suite < middle < upper', () => {
    const range = new Map<string, [number, number]>()
    for (let i = 0; i < layout.seatCount; i++) {
      const zone = layout.sections[layout.sectionIndex[i]!]!.zone
      const y = layout.positionsMm[i * 3 + 1]!
      const r = range.get(zone) ?? [Infinity, -Infinity]
      range.set(zone, [Math.min(r[0], y), Math.max(r[1], y)])
    }
    const order = ['courtside', 'lower', 'suite', 'middle', 'upper']
    for (let i = 1; i < order.length; i++) {
      expect(range.get(order[i]!)![0], order[i]).toBeGreaterThan(range.get(order[i - 1]!)![1])
    }
    expect(range.get('courtside')![0]).toBeLessThan(1000) // courtside is at court level
  })

  it('raises seats row by row within every section', () => {
    for (const section of layout.sections) {
      let previousY = -Infinity
      let previousRow = -1
      for (let i = section.startIndex; i < section.startIndex + section.seatCount; i++) {
        const row = layout.rowIndex[i]!
        const y = layout.positionsMm[i * 3 + 1]!
        if (row !== previousRow) {
          expect(y).toBeGreaterThanOrEqual(previousY)
          previousRow = row
          previousY = y
        } else {
          expect(y).toBe(previousY)
        }
      }
    }
  })

  it('uses the standard 23.77 m x 10.97 m court and keeps all seats clear of it', () => {
    expect(venue.court).toEqual(STANDARD_COURT)
    for (let i = 0; i < layout.seatCount; i++) {
      const t = seatTransformAt(layout, i)
      expect(
        Math.abs(t.x) > STANDARD_COURT.lengthM / 2 + 1 ||
          Math.abs(t.z) > STANDARD_COURT.widthM / 2 + 1,
      ).toBe(true)
    }
  })

  it('follows the documented coordinate and facing conventions', () => {
    const first = (code: string) => {
      const s = layout.sections[index.sectionOrdinalByCode.get(code)!]!
      return seatTransformAt(layout, s.startIndex + Math.floor(s.rowSeatCounts[0]! / 2))
    }
    expect(seatForward(first('L19').yaw).z).toBeGreaterThan(0.99) // north stand faces south
    expect(seatForward(first('L07').yaw).z).toBeLessThan(-0.99) // south stand faces north
    expect(seatForward(first('L01').yaw).x).toBeLessThan(-0.99) // east stand faces west
    expect(seatForward(first('L13').yaw).x).toBeGreaterThan(0.99) // west stand faces east
    expect(first('L19').z).toBeLessThan(0) // north is -Z
    expect(first('L01').x).toBeGreaterThan(0) // east is +X
  })
})

describe('Arthur Ashe-inspired venue: sponsor, VIP and inventory separation', () => {
  it('has 70 boxes of 8 seats: 40 VIP, 26 sponsor-reserved, 4 sponsor prize-pool', () => {
    const boxes = layout.sections.filter((s) => s.kind === 'box')
    expect(boxes.length).toBe(70)
    for (const box of boxes) {
      expect(box.seatCount).toBe(8)
      expect(box.rowSeatCounts).toEqual([4, 4])
    }
    expect(boxes.filter((b) => b.code.startsWith('VB')).length).toBe(40)
    expect(boxes.filter((b) => b.code.startsWith('SB')).length).toBe(26)
    expect(boxes.filter((b) => b.code.startsWith('PB')).length).toBe(4)
  })

  it('keeps sponsor inventory entirely inside the sponsor_box tier and community seats out of it', () => {
    let sponsorSeats = 0
    for (let i = 0; i < layout.seatCount; i++) {
      const tier = tierFromCode(layout.tier[i]!)!
      const inventory = inventoryFromCode(layout.inventory[i]!)!
      const sponsorInventory =
        inventory === 'sponsor_reserved' || inventory === 'sponsor_prize_pool'
      expect(sponsorInventory, seatCodeAt(layout, i)).toBe(tier === 'sponsor_box')
      if (sponsorInventory) sponsorSeats++
      if (tier === 'sponsor_box') expect(inventory).not.toBe('community')
    }
    expect(sponsorSeats).toBe(240)
    expect(report.countsByInventory.sponsor_reserved).toBe(208)
    expect(report.countsByInventory.sponsor_prize_pool).toBe(32)
  })

  it('no sponsor, house or withheld seat can be claimed by an ordinary fan in any status', () => {
    let checked = 0
    for (let i = 0; i < layout.seatCount; i++) {
      const inventory = inventoryFromCode(layout.inventory[i]!)!
      if (inventory === 'community') continue
      for (const status of ['available', 'locked', 'held', 'claimed'] as const) {
        const decision = evaluateClaim({ tier: tierFromCode(layout.tier[i]!)!, inventory, status })
        expect(decision.ok).toBe(false)
      }
      checked++
    }
    expect(checked).toBe(240 + report.countsByInventory.house + report.countsByInventory.withheld)
    expect(report.countsByInventory.house).toBeGreaterThan(0)
    expect(report.countsByInventory.withheld).toBeGreaterThan(0)
  })

  it('VIP seats are claimable only through explicit eligibility rules', () => {
    const policy = venue.tierPolicies.find((p) => p.tier === 'vip_box')!
    expect(policy.eligibility.length).toBeGreaterThanOrEqual(1)
    let vip = 0
    for (let i = 0; i < layout.seatCount; i++) {
      if (tierFromCode(layout.tier[i]!) !== 'vip_box') continue
      vip++
      expect(inventoryFromCode(layout.inventory[i]!)).toBe('community')
      expect(
        evaluateClaim({ tier: 'vip_box', inventory: 'community', status: 'available' }),
      ).toEqual({ ok: true, requiresEligibility: true })
    }
    expect(vip).toBe(320)
  })

  it('classifies rows as documented (front rows A-C, premium D-K, rear row standard)', () => {
    for (let i = 0; i < layout.seatCount; i++) {
      const section = layout.sections[layout.sectionIndex[i]!]!
      if (section.zone !== 'lower' || inventoryFromCode(layout.inventory[i]!) !== 'community')
        continue
      const row = layout.rowIndex[i]!
      const tier = tierFromCode(layout.tier[i]!)
      expect(tier).toBe(row <= 2 ? 'front_row' : row <= 10 ? 'premium' : 'standard')
    }
  })

  it('is an unofficial venue with commercial use blocked', () => {
    expect(venue.legal.brandMode).toBe('unofficial')
    expect(venue.legal.commercialUse).toBe('blocked')
    expect(isCommercialUseAllowed(venue.legal)).toBe(false)
    expect(venue.virtualCapacityNote).toMatch(/virtual/i)
    expect(venue.virtualCapacityNote).toMatch(/not the physical/i)
  })
})

describe('Arthur Ashe-inspired venue: layout lock (stable identity and geometry)', () => {
  const lock = JSON.parse(
    readFileSync(path.join(repoRoot, 'src/venues/arthur-ashe/layout.lock.json'), 'utf8'),
  )

  it('matches the committed lock: hash, identity hash, counts and version', () => {
    expect(lock.venue).toBe('arthur-ashe')
    expect(lock.layoutVersion).toBe(layout.layoutVersion)
    expect(lock.seatCount).toBe(layout.seatCount)
    expect(lock.sectionCount).toBe(layout.sections.length)
    expect(lock.identityHash).toBe(layout.identityHash)
    expect(lock.hash).toBe(layout.hash)
  })

  it('regenerates identically (deterministic) and survives sampling-resolution changes in identity', () => {
    expect(generateSeatLayout(createArthurAsheVenue()).hash).toBe(layout.hash)
    const finer = generateSeatLayout({
      ...createArthurAsheVenue({ curveSamples: 16384 }),
      identityFrom: layout,
    })
    expect(finer.identityHash).toBe(layout.identityHash)
  })

  it('re-anchors the whole venue to different geometry without changing any seat id', () => {
    // A real redesign of the terraces: deeper lower rows, a different rake and elevation.
    const bands = spec.bands.map((band) =>
      band.id === 'lower'
        ? { ...band, rowDepthM: 0.9, riserM: 0.4, baseElevationM: 1.0 }
        : band.id === 'middle'
          ? { ...band, riserM: 0.52 }
          : band,
    )
    const redrawn = { venue, spec: { ...spec, layoutVersion: 2, bands } }
    const next = generateSeatLayout({ ...redrawn, identityFrom: layout })
    expect(next.hash).not.toBe(layout.hash)
    expect(next.identityHash).toBe(layout.identityHash)
    expect(next.seatCount).toBe(layout.seatCount)
    expect(Array.from(next.positionsMm)).not.toEqual(Array.from(layout.positionsMm))
    for (let i = 0; i < layout.seatCount; i += 11) {
      expect(seatCodeAt(next, i)).toBe(seatCodeAt(layout, i))
      expect(deriveSeatId(next.venueId, seatCodeAt(next, i))).toBe(
        deriveSeatId(layout.venueId, seatCodeAt(layout, i)),
      )
    }
    expect(analyzeLayout(next, { court: venue.court }).ok).toBe(true)
  })

  it('refuses an unsafe re-anchoring that would squeeze seats together', () => {
    // Widening the reference curve moves the corner sections and boxes so seats would no longer fit.
    const squeezed = {
      venue,
      spec: { ...spec, layoutVersion: 2, curve: { ...spec.curve, halfWidthM: 12.5 } },
    }
    expect(() => generateSeatLayout({ ...squeezed, identityFrom: layout })).toThrow(
      /below the 0.42 m minimum/,
    )
  })

  it('resolves seat codes to logical seats independent of the array index', () => {
    const i = Math.floor(layout.seatCount / 3)
    const code = seatCodeAt(layout, i)
    expect(indexOfSeatCode(index, code)).toBe(i)
    const seat = seatAt(index, i)
    expect(seat.code).toBe(code)
    expect(seat.id).toBe(deriveSeatId(layout.venueId, code))
    expect(JSON.stringify(seat)).not.toMatch(/"index"|positionsMm|"x"/) // no geometry, no render index
    expect(statusFromCode(0)).toBe('locked')
  })
})
