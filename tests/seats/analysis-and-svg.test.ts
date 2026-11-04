import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { renderLayoutSvg } from '../../src/domain/seats/debug-svg.ts'
import { generateDemoOccupancy } from '../../src/domain/seats/demo-occupancy.ts'
import type { SeatLayout } from '../../src/domain/seats/layout.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { ASHE_DEMO_OCCUPANCY_OPTIONS } from '../../src/venues/arthur-ashe/demo.ts'
import { createArthurAsheVariant } from '../../src/venues/arthur-ashe/variants.ts'
import { createRectVenue } from '../helpers/test-venues.ts'
import { repoRoot } from '../helpers/tmp.ts'

const { venue, spec } = createRectVenue()
const base = generateSeatLayout({ venue, spec })
const court = venue.court

function clone(layout: SeatLayout): SeatLayout {
  return {
    ...layout,
    positionsMm: layout.positionsMm.slice(),
    yaw: layout.yaw.slice(),
    pitch: layout.pitch.slice(),
    rowIndex: layout.rowIndex.slice(),
    seatNumber: layout.seatNumber.slice(),
    tier: layout.tier.slice(),
    inventory: layout.inventory.slice(),
  }
}

describe('layout analysis finds the defects it is meant to find', () => {
  it('passes a clean layout', () => {
    const report = analyzeLayout(base, { court, verifyIds: true })
    expect(report.ok).toBe(true)
    expect(report.duplicates).toEqual({ codes: 0, ids: 0 })
    expect(report.invalidTransforms.count).toBe(0)
    expect(report.overlaps.pairs).toBe(0)
    expect(report.membership.outsideSection).toBe(0)
    expect(report.overlaps.minNeighbourM).toBeGreaterThanOrEqual(0.42)
    expect(report.seatCount).toBe(base.seatCount)
    expect(Object.values(report.countsByTier).reduce((a, b) => a + b, 0)).toBe(base.seatCount)
  })

  it('detects duplicate seat codes', () => {
    const bad = clone(base)
    bad.rowIndex[1] = bad.rowIndex[0]!
    bad.seatNumber[1] = bad.seatNumber[0]!
    const report = analyzeLayout(bad, { court })
    expect(report.duplicates.codes).toBe(1)
    expect(report.ok).toBe(false)
  })

  it('detects a seat inside the court, a seat facing away, and an out-of-range position', () => {
    const inside = clone(base)
    inside.positionsMm.set([0, 500, 0], 5 * 3)
    const insideReport = analyzeLayout(inside, { court })
    expect(insideReport.invalidTransforms.examples.join()).toMatch(/inside the court area/)

    const away = clone(base)
    away.yaw[7] = (away.yaw[7]! + 32768) & 0xffff
    expect(analyzeLayout(away, { court }).invalidTransforms.examples.join()).toMatch(
      /does not face the court/,
    )

    const far = clone(base)
    far.positionsMm[0] = 2_000_000
    expect(analyzeLayout(far, { court }).invalidTransforms.examples.join()).toMatch(/out of range/)

    const steep = clone(base)
    steep.pitch[2] = 20000
    expect(analyzeLayout(steep, { court }).invalidTransforms.examples.join()).toMatch(/rake angle/)
  })

  it('detects overlapping seats and reports the nearest-neighbour distance', () => {
    const bad = clone(base)
    bad.positionsMm.set(bad.positionsMm.subarray(10 * 3, 10 * 3 + 3), 11 * 3)
    const report = analyzeLayout(bad, { court })
    expect(report.overlaps.pairs).toBeGreaterThanOrEqual(1)
    expect(report.overlaps.minNeighbourM).toBe(0)
    expect(report.overlaps.examples.length).toBeGreaterThan(0)
  })

  it('detects a seat that lies outside its own section', () => {
    const bad = clone(base)
    bad.positionsMm.set([40_000, 1000, 30_000], 20 * 3)
    expect(analyzeLayout(bad, { court }).membership.outsideSection).toBeGreaterThanOrEqual(1)
  })

  it('reports distribution errors against targets, per tier and in total', () => {
    const n = base.seatCount
    const good = analyzeLayout(base, {
      court,
      targets: {
        totalSeats: n,
        totalTolerancePct: 0,
        tiers: { standard: { seats: n, tolerancePct: 0 } },
      },
    })
    expect(good.distribution.ok).toBe(true)

    const off = analyzeLayout(base, {
      court,
      targets: {
        totalSeats: n * 2,
        totalTolerancePct: 1,
        tiers: {
          standard: { seats: n, tolerancePct: 0 },
          premium: { seats: 100, tolerancePct: 5 },
        },
      },
    })
    expect(off.distribution.ok).toBe(false)
    expect(off.distribution.totalDeviationPct).toBeCloseTo(50)
    expect(off.distribution.tiers.find((r) => r.tier === 'premium')).toMatchObject({
      target: 100,
      actual: 0,
      withinTolerance: false,
    })
    expect(off.ok).toBe(false)
  })
})

describe('2D debug SVG', () => {
  it('draws exactly one dot per seat and is reproducible', () => {
    const svg = renderLayoutSvg(base, { colorBy: 'tier', court })
    expect(svg.match(/h0/g)!.length).toBe(base.seatCount)
    expect(renderLayoutSvg(base, { colorBy: 'tier', court })).toBe(svg)
  })

  it('is a standalone document: no scripts and no external references', () => {
    const svg = renderLayoutSvg(base, { colorBy: 'zone', court })
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg).not.toMatch(/<script|<image|<use|href=|src=|@import|url\(http/i)
    expect(svg.replace('http://www.w3.org/2000/svg', '')).not.toMatch(/https?:\/\//)
  })

  it('has separate layers for outlines, court, seats by category, labels and legend', () => {
    const svg = renderLayoutSvg(base, { colorBy: 'tier', court })
    for (const id of ['outlines', 'court', 'seats-standard', 'labels', 'legend', 'meta']) {
      expect(svg).toContain(`id="${id}"`)
    }
    const bare = renderLayoutSvg(base, {
      colorBy: 'tier',
      court,
      showOutlines: false,
      showLabels: false,
      showCourt: false,
      showLegend: false,
    })
    for (const id of ['outlines', 'court', 'labels', 'legend'])
      expect(bare).not.toContain(`id="${id}"`)
  })

  it("requires an occupancy snapshot for 'status' colouring and marks demo data", () => {
    expect(() => renderLayoutSvg(base, { colorBy: 'status', court })).toThrow(RangeError)
    const demo = generateDemoOccupancy(base)
    const svg = renderLayoutSvg(base, { colorBy: 'status', occupancy: demo.snapshot, court })
    expect(svg).toContain('DEMO DATA (fictional)')
    expect(svg).toContain('id="seats-claimed"')
  })

  it('the committed docs images are exactly what the current generator produces', () => {
    const ashe = createArthurAsheVariant('standard')
    const layout = generateSeatLayout(ashe)
    const demo = generateDemoOccupancy(layout, ASHE_DEMO_OCCUPANCY_OPTIONS)
    const tiers = readFileSync(
      path.join(repoRoot, 'docs/assets/arthur-ashe-layout-tiers.svg'),
      'utf8',
    )
    const status = readFileSync(
      path.join(repoRoot, 'docs/assets/arthur-ashe-layout-status-demo.svg'),
      'utf8',
    )
    expect(tiers).toBe(renderLayoutSvg(layout, { colorBy: 'tier', court: ashe.venue.court }))
    expect(status).toBe(
      renderLayoutSvg(layout, {
        colorBy: 'status',
        occupancy: demo.snapshot,
        court: ashe.venue.court,
      }),
    )
  })
})
