import { describe, expect, it } from 'vitest'
import {
  SEAT_INVENTORIES,
  SEAT_STATUSES,
  SEAT_TIERS,
  SEAT_ZONES,
  STANDS,
  inventoryCode,
  inventoryFromCode,
  isSponsorInventory,
  isTierInventoryCompatible,
  statusCode,
  statusFromCode,
  tierCode,
  tierFromCode,
} from '../../src/domain/seats/enums.ts'
import {
  MAX_ROWS,
  SECTION_CODE_PATTERN,
  VENUE_CODE_PATTERN,
  deriveSeatId,
  deriveSectionId,
  formatSeatNumber,
  makeSeatCode,
  parseSeatCode,
  rowIndexFromLabel,
  rowLabel,
} from '../../src/domain/seats/ids.ts'
import { isUuid } from '../../src/domain/shared/uuid.ts'
import {
  angleUnitsToRadians,
  metresToMm,
  mmToMetres,
  radiansToAngleUnits,
  radiansToSignedAngleUnits,
  seatForward,
} from '../../src/domain/seats/transform.ts'

describe('closed vocabularies are append-only (their positions are binary codes)', () => {
  it('pins every list, so a reorder or removal fails loudly', () => {
    expect([...SEAT_TIERS]).toEqual([
      'standard',
      'premium',
      'front_row',
      'courtside',
      'vip_box',
      'sponsor_box',
    ])
    expect([...SEAT_INVENTORIES]).toEqual([
      'community',
      'sponsor_reserved',
      'sponsor_prize_pool',
      'house',
      'withheld',
    ])
    expect([...SEAT_STATUSES]).toEqual([
      'locked',
      'available',
      'held',
      'claimed',
      'sponsor',
      'withheld',
    ])
    expect([...SEAT_ZONES]).toEqual(['courtside', 'lower', 'suite', 'middle', 'upper'])
    expect([...STANDS]).toEqual(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'])
  })

  it('maps values to codes and back', () => {
    for (const tier of SEAT_TIERS) expect(tierFromCode(tierCode(tier))).toBe(tier)
    for (const inv of SEAT_INVENTORIES) expect(inventoryFromCode(inventoryCode(inv))).toBe(inv)
    for (const status of SEAT_STATUSES) expect(statusFromCode(statusCode(status))).toBe(status)
    expect(tierFromCode(99)).toBeUndefined()
    expect(() => tierCode('gold' as never)).toThrow(RangeError)
  })
})

describe('tier and inventory compatibility (sponsor separation)', () => {
  it('sponsor inventory exists only in the sponsor_box tier', () => {
    for (const tier of SEAT_TIERS) {
      for (const inventory of SEAT_INVENTORIES) {
        const compatible = isTierInventoryCompatible(tier, inventory)
        if (isSponsorInventory(inventory)) expect(compatible).toBe(tier === 'sponsor_box')
        if (tier === 'sponsor_box') expect(compatible).toBe(inventory !== 'community')
      }
    }
  })

  it('ordinary tiers allow community, house and withheld inventory', () => {
    for (const tier of ['standard', 'premium', 'front_row', 'courtside', 'vip_box'] as const) {
      expect(isTierInventoryCompatible(tier, 'community')).toBe(true)
      expect(isTierInventoryCompatible(tier, 'house')).toBe(true)
      expect(isTierInventoryCompatible(tier, 'withheld')).toBe(true)
    }
  })
})

describe('row labels, seat numbers and seat codes', () => {
  it('labels rows A..Z then AA..ZZ and round-trips every index', () => {
    expect(rowLabel(0)).toBe('A')
    expect(rowLabel(25)).toBe('Z')
    expect(rowLabel(26)).toBe('AA')
    expect(rowLabel(27)).toBe('AB')
    expect(rowLabel(51)).toBe('AZ')
    expect(rowLabel(52)).toBe('BA')
    expect(rowLabel(MAX_ROWS - 1)).toBe('ZZ')
    for (let i = 0; i < MAX_ROWS; i++) expect(rowIndexFromLabel(rowLabel(i))).toBe(i)
    expect(() => rowLabel(MAX_ROWS)).toThrow(RangeError)
    expect(() => rowLabel(-1)).toThrow(RangeError)
    expect(rowIndexFromLabel('a')).toBeNull()
    expect(rowIndexFromLabel('AAA')).toBeNull()
  })

  it('formats seat numbers with a fixed minimum width that never depends on the row length', () => {
    expect(formatSeatNumber(1)).toBe('01')
    expect(formatSeatNumber(9)).toBe('09')
    expect(formatSeatNumber(99)).toBe('99')
    expect(formatSeatNumber(100)).toBe('100')
    expect(() => formatSeatNumber(0)).toThrow(RangeError)
    expect(() => formatSeatNumber(1.5)).toThrow(RangeError)
  })

  it('builds and parses codes losslessly', () => {
    const code = makeSeatCode('AAS', 'L19', 1, 10)
    expect(code).toBe('AAS-L19-B-10')
    expect(parseSeatCode(code)).toEqual({
      venueCode: 'AAS',
      sectionCode: 'L19',
      rowIndex: 1,
      seatNumber: 10,
    })
    expect(parseSeatCode(makeSeatCode('AAS', 'U03', 30, 123))).toEqual({
      venueCode: 'AAS',
      sectionCode: 'U03',
      rowIndex: 30,
      seatNumber: 123,
    })
    for (const bad of [
      '',
      'AAS-L19-B',
      'aas-L19-B-10',
      'AAS-L19-b-10',
      'AAS-L19-B-1',
      'AAS-L19-B-00',
      'AAS-L-19-B-10',
    ]) {
      expect(parseSeatCode(bad), bad).toBeNull()
    }
  })

  it('enforces the code patterns', () => {
    expect(VENUE_CODE_PATTERN.test('AAS')).toBe(true)
    expect(VENUE_CODE_PATTERN.test('A')).toBe(false)
    expect(VENUE_CODE_PATTERN.test('ABCDEF')).toBe(false)
    expect(SECTION_CODE_PATTERN.test('L19')).toBe(true)
    expect(SECTION_CODE_PATTERN.test('L-19')).toBe(false)
    expect(SECTION_CODE_PATTERN.test('')).toBe(false)
  })
})

describe('stable identifiers', () => {
  const venue = 'fe941a3f-e1ea-4f5e-b38f-d16ecebd63e8'

  it('derives ids from (venue id, code) only: deterministic, valid, distinct', () => {
    const a = deriveSeatId(venue, 'AAS-L19-B-10')
    expect(a).toBe(deriveSeatId(venue, 'AAS-L19-B-10'))
    expect(isUuid(a)).toBe(true)
    expect(a).not.toBe(deriveSeatId(venue, 'AAS-L19-B-11'))
    expect(a).not.toBe(deriveSeatId('0b2c6f0e-6b4a-4d6f-9a53-3f1d0c7c9a11', 'AAS-L19-B-10'))
    expect(deriveSectionId(venue, 'L19')).not.toBe(deriveSeatId(venue, 'L19'))
  })

  it('pins golden ids so an accidental change to the derivation fails the build', () => {
    expect(deriveSeatId(venue, 'AAS-L19-B-10')).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(deriveSeatId(venue, 'AAS-C01-A-01')).toBe(GOLDEN.c01a01)
    expect(deriveSectionId(venue, 'L19')).toBe(GOLDEN.sectionL19)
  })
})

/** Computed once from the current derivation and frozen here. They must never change. */
const GOLDEN = {
  c01a01: '816ed1ca-589e-8920-b7e7-efdebff3f583',
  sectionL19: '48faa830-3d7f-8b97-a6ea-ff9ef4be9b84',
}

describe('transform quantization', () => {
  it('converts metres to millimetres and back without drift', () => {
    expect(metresToMm(1.2345)).toBe(1235)
    expect(metresToMm(-0.4)).toBe(-400)
    expect(Object.is(metresToMm(-0.0004), 0)).toBe(true) // never negative zero
    expect(mmToMetres(1500)).toBe(1.5)
    expect(metresToMm(mmToMetres(123456))).toBe(123456)
  })

  it('wraps yaw into [0, 65535] units and round-trips on the unit grid', () => {
    expect(radiansToAngleUnits(0)).toBe(0)
    expect(radiansToAngleUnits(Math.PI)).toBe(32768)
    expect(radiansToAngleUnits(-Math.PI / 2)).toBe(49152)
    expect(radiansToAngleUnits(Math.PI * 2)).toBe(0)
    expect(radiansToAngleUnits(Math.PI * 2 + 0.1)).toBe(radiansToAngleUnits(0.1))
    for (const units of [0, 1, 255, 16384, 32767, 32768, 65535]) {
      expect(radiansToAngleUnits(angleUnitsToRadians(units))).toBe(units)
    }
  })

  it('stores signed pitch in [-32768, 32767] units', () => {
    expect(radiansToSignedAngleUnits(0.1)).toBeGreaterThan(0)
    expect(radiansToSignedAngleUnits(-0.1)).toBeLessThan(0)
    expect(radiansToSignedAngleUnits(Math.PI * 0.9)).toBeLessThan(32768)
  })

  it('seatForward matches the documented Three.js yaw convention', () => {
    // yaw 0 faces +Z; yaw PI/2 faces +X; yaw -PI/2 (an east-stand seat) faces -X.
    expect(seatForward(0).z).toBeCloseTo(1)
    expect(seatForward(Math.PI / 2).x).toBeCloseTo(1)
    expect(seatForward(-Math.PI / 2).x).toBeCloseTo(-1)
    expect(Math.hypot(seatForward(1.234).x, seatForward(1.234).z)).toBeCloseTo(1)
  })
})
