import { describe, expect, it } from 'vitest'
import { analyzeLayout } from '../../src/domain/seats/analysis.ts'
import { decodeSeatLayout, serializeSeatLayout } from '../../src/domain/seats/layout-binary.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { runBenchmark } from '../../scripts/layout/benchmark.ts'
import {
  ASHE_VARIANTS,
  createArthurAsheVariant,
  type AsheVariantName,
} from '../../src/venues/arthur-ashe/variants.ts'

/**
 * Scale validation at 1,000, ~11,500 and 50,000 seats. Correctness is asserted exactly; timing is
 * only checked against very generous ceilings (the real measurements are in docs/seat-layout-format.md
 * and `pnpm layout:bench`), so these tests stay reproducible on slow machines.
 */
const EXPECTED: Record<AsheVariantName, [number, number]> = {
  small: [900, 1100],
  standard: [11_327, 11_672],
  stress: [47_500, 52_500],
}

describe.each(Object.keys(ASHE_VARIANTS) as AsheVariantName[])('variant %s', (variant) => {
  const built = createArthurAsheVariant(variant)

  it('generates the expected number of seats, all valid', { timeout: 60_000 }, () => {
    const start = performance.now()
    const layout = generateSeatLayout(built)
    const generateMs = performance.now() - start
    const [min, max] = EXPECTED[variant]
    expect(layout.seatCount).toBeGreaterThanOrEqual(min)
    expect(layout.seatCount).toBeLessThanOrEqual(max)

    const report = analyzeLayout(layout, { court: built.venue.court, verifyIds: true })
    expect(report.duplicates).toEqual({ codes: 0, ids: 0 })
    expect(report.invalidTransforms.count).toBe(0)
    expect(report.overlaps.pairs).toBe(0)
    expect(report.membership.outsideSection).toBe(0)
    expect(report.overlaps.minNeighbourM).toBeGreaterThanOrEqual(0.42)
    expect(report.ok).toBe(true)
    expect(generateMs).toBeLessThan(20_000)
  })

  it(
    'exports and imports losslessly and compactly, with a reproducible hash',
    { timeout: 60_000 },
    () => {
      const layout = generateSeatLayout(built)
      const bytes = serializeSeatLayout(layout)
      const decoded = decodeSeatLayout(bytes, {
        hash: layout.hash,
        identityHash: layout.identityHash,
      })
      expect(decoded.seatCount).toBe(layout.seatCount)
      expect(decoded.hash).toBe(layout.hash)
      expect(Buffer.from(serializeSeatLayout(decoded))).toEqual(Buffer.from(bytes))
      expect(Buffer.from(serializeSeatLayout(generateSeatLayout(built)))).toEqual(
        Buffer.from(bytes),
      )
      expect(bytes.length / layout.seatCount).toBeLessThan(40)
    },
  )

  it('keeps every seat identifier unique', { timeout: 60_000 }, () => {
    const layout = generateSeatLayout(built)
    const report = analyzeLayout(layout, { court: built.venue.court, verifyIds: true })
    expect(report.duplicates.codes).toBe(0)
    expect(report.duplicates.ids).toBe(0)
    expect(report.seatCount).toBe(layout.seatCount)
  })
})

describe('benchmark harness', () => {
  it(
    'runs all three sizes, reports sensible numbers and validates each layout',
    { timeout: 120_000 },
    () => {
      const rows = runBenchmark(1)
      expect(rows.map((r) => r.variant)).toEqual(['small', 'standard', 'stress'])
      for (const row of rows) {
        expect(row.ok).toBe(true)
        expect(row.binaryBytes).toBeGreaterThan(row.seats * 20)
        expect(row.generateMs).toBeGreaterThan(0)
        expect(row.minNeighbourM).toBeGreaterThanOrEqual(0.42)
      }
      expect(rows[2]!.seats).toBeGreaterThan(rows[1]!.seats * 3)
    },
  )
})
