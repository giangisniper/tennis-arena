import { describe, expect, it } from 'vitest'
import { generateDemoOccupancy } from '../../src/domain/seats/demo-occupancy.ts'
import {
  SEAT_STATUSES,
  inventoryFromCode,
  statusCode,
  statusFromCode,
  tierFromCode,
} from '../../src/domain/seats/enums.ts'
import { layoutRef, seatCodeAt } from '../../src/domain/seats/layout.ts'
import {
  OccupancyError,
  assertSnapshotMatchesLayout,
  decodeOccupancy,
  encodeOccupancy,
  summarizeOccupancy,
  validateOccupancy,
  type OccupancySnapshot,
} from '../../src/domain/seats/occupancy.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { ASHE_DEMO_OCCUPANCY_OPTIONS } from '../../src/venues/arthur-ashe/demo.ts'
import { createArthurAsheVariant } from '../../src/venues/arthur-ashe/variants.ts'

const standard = createArthurAsheVariant('standard')
const layout = generateSeatLayout(standard)
const demo = generateDemoOccupancy(layout, ASHE_DEMO_OCCUPANCY_OPTIONS)

function codeOf(fn: () => unknown): string {
  try {
    fn()
    return 'no-error'
  } catch (error) {
    return error instanceof OccupancyError ? error.code : String(error)
  }
}

describe('demo occupancy is deterministic and clearly fictional', () => {
  it('repeats exactly for the same seed and changes for another', () => {
    const again = generateDemoOccupancy(layout, ASHE_DEMO_OCCUPANCY_OPTIONS)
    expect(Buffer.from(again.snapshot.statuses)).toEqual(Buffer.from(demo.snapshot.statuses))
    expect(again.holders).toEqual(demo.holders)
    const other = generateDemoOccupancy(layout, { ...ASHE_DEMO_OCCUPANCY_OPTIONS, seed: 7 })
    expect(Buffer.from(other.snapshot.statuses)).not.toEqual(Buffer.from(demo.snapshot.statuses))
  })

  it('flags the snapshot as demo and names every holder DemoFan-NNNNN', () => {
    expect(demo.snapshot.isDemo).toBe(true)
    expect(demo.holders.length).toBeGreaterThan(1000)
    for (const [i, holder] of demo.holders.entries()) {
      expect(holder.isDemo).toBe(true)
      expect(holder.nickname).toBe(`DemoFan-${String(i + 1).padStart(5, '0')}`)
      expect(holder.avatarKey).toMatch(/^demo-avatar-\d{1,2}$/)
    }
    expect(new Set(demo.holders.map((h) => h.seatCode)).size).toBe(demo.holders.length)
  })

  it('has exactly one holder per claimed seat, on community seats only', () => {
    const summary = summarizeOccupancy(layout, demo.snapshot)
    expect(summary.byStatus.claimed).toBe(demo.holders.length)
    const claimedCodes = new Set<string>()
    for (let i = 0; i < layout.seatCount; i++) {
      if (statusFromCode(demo.snapshot.statuses[i]!) === 'claimed') {
        claimedCodes.add(seatCodeAt(layout, i))
        expect(inventoryFromCode(layout.inventory[i]!)).toBe('community')
      }
    }
    expect(new Set(demo.holders.map((h) => h.seatCode))).toEqual(claimedCodes)
  })

  it('shows every status the founders asked to distinguish', () => {
    const summary = summarizeOccupancy(layout, demo.snapshot)
    for (const status of [
      'locked',
      'available',
      'held',
      'claimed',
      'sponsor',
      'withheld',
    ] as const) {
      expect(summary.byStatus[status], status).toBeGreaterThan(0)
    }
    expect(summary.byTierAndStatus.vip_box.available).toBeGreaterThan(0)
    expect(summary.byTierAndStatus.vip_box.claimed).toBeGreaterThan(0)
    expect(summary.byTierAndStatus.sponsor_box.sponsor).toBe(
      layout.tier.filter((t) => tierFromCode(t) === 'sponsor_box').length,
    )
    const total = Object.values(summary.byStatus).reduce((a, b) => a + b, 0)
    expect(total).toBe(layout.seatCount)
  })

  it('locks whole zones and listed sections, and nothing else', () => {
    for (let i = 0; i < layout.seatCount; i++) {
      const section = layout.sections[layout.sectionIndex[i]!]!
      const community = inventoryFromCode(layout.inventory[i]!) === 'community'
      const status = statusFromCode(demo.snapshot.statuses[i]!)
      const shouldLock =
        community &&
        (section.zone === 'upper' || ['M13', 'M14', 'M15', 'M16'].includes(section.code))
      expect(status === 'locked', `${seatCodeAt(layout, i)} ${status}`).toBe(shouldLock)
    }
  })

  it('sponsor seats are never claimed or available; house/withheld are withheld', () => {
    expect(validateOccupancy(layout, demo.snapshot)).toEqual([])
    for (let i = 0; i < layout.seatCount; i++) {
      const inventory = inventoryFromCode(layout.inventory[i]!)!
      const status = statusFromCode(demo.snapshot.statuses[i]!)!
      if (inventory === 'sponsor_reserved' || inventory === 'sponsor_prize_pool')
        expect(status).toBe('sponsor')
      if (inventory === 'house' || inventory === 'withheld') expect(status).toBe('withheld')
    }
  })
})

describe('occupancy is a separate layer bound to one exact layout', () => {
  it('round-trips through the binary codec, including the demo flag', () => {
    const decoded = decodeOccupancy(encodeOccupancy(demo.snapshot))
    expect(decoded.isDemo).toBe(true)
    expect(decoded.layoutHash).toBe(layout.hash)
    expect(decoded.layoutVersion).toBe(layout.layoutVersion)
    expect(Buffer.from(decoded.statuses)).toEqual(Buffer.from(demo.snapshot.statuses))
    const real = decodeOccupancy(encodeOccupancy({ ...demo.snapshot, isDemo: false }))
    expect(real.isDemo).toBe(false)
  })

  it('is tiny: one byte per seat plus a 52-byte header', () => {
    expect(encodeOccupancy(demo.snapshot).length).toBe(52 + layout.seatCount)
  })

  it('applies to its own layout and refuses any other layout, version or length', () => {
    expect(() => assertSnapshotMatchesLayout(demo.snapshot, layout)).not.toThrow()
    const small = generateSeatLayout(createArthurAsheVariant('small'))
    expect(codeOf(() => assertSnapshotMatchesLayout(demo.snapshot, small))).toBe('layout_mismatch')
    const otherVersion = { ...layoutRef(layout), seatCount: layout.seatCount, layoutVersion: 2 }
    expect(codeOf(() => assertSnapshotMatchesLayout(demo.snapshot, otherVersion))).toBe(
      'layout_mismatch',
    )
    const shorter: OccupancySnapshot = {
      ...demo.snapshot,
      statuses: demo.snapshot.statuses.slice(1),
    }
    expect(codeOf(() => assertSnapshotMatchesLayout(shorter, layout))).toBe('layout_mismatch')
  })

  it('rejects malformed snapshot files', () => {
    const bytes = encodeOccupancy(demo.snapshot)
    expect(codeOf(() => decodeOccupancy(bytes.slice(0, 10)))).toBe('truncated')
    const badMagic = bytes.slice()
    badMagic[0] = 0
    expect(codeOf(() => decodeOccupancy(badMagic))).toBe('bad_magic')
    const badMajor = bytes.slice()
    new DataView(badMajor.buffer).setUint16(4, 9, true)
    expect(codeOf(() => decodeOccupancy(badMajor))).toBe('unsupported_major')
    expect(codeOf(() => decodeOccupancy(bytes.slice(0, bytes.length - 1)))).toBe('bad_length')
    const badStatus = bytes.slice()
    badStatus[60] = 200
    expect(codeOf(() => decodeOccupancy(badStatus))).toBe('bad_status')
    expect(codeOf(() => encodeOccupancy({ ...demo.snapshot, layoutHash: 'xyz' }))).toBe(
      'layout_mismatch',
    )
  })

  it('catches statuses that contradict the static inventory (sponsor seat claimed, community seat sponsor)', () => {
    let sponsorIndex = -1
    let communityIndex = -1
    for (let i = 0; i < layout.seatCount; i++) {
      const inventory = inventoryFromCode(layout.inventory[i]!)
      if (inventory === 'sponsor_reserved' && sponsorIndex < 0) sponsorIndex = i
      if (inventory === 'community' && communityIndex < 0) communityIndex = i
    }
    const statuses = demo.snapshot.statuses.slice()
    statuses[sponsorIndex] = statusCode('claimed')
    expect(validateOccupancy(layout, { ...demo.snapshot, statuses })[0]).toMatch(
      /sponsor_reserved seat has status claimed/,
    )
    const statuses2 = demo.snapshot.statuses.slice()
    statuses2[communityIndex] = statusCode('sponsor')
    expect(validateOccupancy(layout, { ...demo.snapshot, statuses: statuses2 })[0]).toMatch(
      /community seat has status sponsor/,
    )
  })

  it('covers the full status vocabulary', () => {
    expect(SEAT_STATUSES.length).toBe(6)
  })
})
