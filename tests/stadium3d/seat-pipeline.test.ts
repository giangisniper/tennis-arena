import { beforeAll, describe, expect, it } from 'vitest'
import { SEAT_STATUSES, SEAT_TIERS, statusCode, tierCode } from '../../src/domain/seats/enums.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import { seatCodeAt } from '../../src/domain/seats/layout.ts'
import { summarizeOccupancy } from '../../src/domain/seats/occupancy.ts'
import { loadStadiumData, type StadiumData } from '../../src/features/stadium/load-stadium-data.ts'
import { STATUS_HEX, TIER_HEX, DIMMED_HEX, hexToLinear } from '../../src/stadium3d/palette.ts'
import { countCategories, fillSeatColors, seatCategory } from '../../src/stadium3d/seat-colors.ts'
import {
  DEFAULT_MAX_INSTANCES_PER_CHUNK,
  instanceOfSeat,
  planSeatChunks,
  seatIndexOfInstance,
} from '../../src/stadium3d/seat-chunks.ts'
import { describeSeat, findSeatIndexByCode, tooltipText } from '../../src/stadium3d/seat-info.ts'
import { isOccluded, pickSeatByRay } from '../../src/stadium3d/seat-picking.ts'
import { buildSeatWorld } from '../../src/stadium3d/seat-world.ts'

let data: StadiumData

beforeAll(() => {
  data = loadStadiumData()
})

describe('stadium data (M1 venue, loaded as the browser loads it)', () => {
  it('has all 11,588 seats and 152 sections, matching the committed lock', () => {
    expect(data.layout.seatCount).toBe(11588)
    expect(data.layout.sections).toHaveLength(152)
    expect(data.lockCheck.identityMatchesLock).toBe(true)
    expect(data.lockCheck.geometryMatchesLock).toBe(true)
  })

  it('carries a demo-flagged occupancy with fictional holders only', () => {
    expect(data.isDemo).toBe(true)
    expect(data.holders.size).toBeGreaterThan(0)
    for (const holder of data.holders.values()) {
      expect(holder.nickname).toMatch(/^DemoFan-\d{5}$/)
      expect(holder.isDemo).toBe(true)
    }
  })

  it('accounts for every seat in the occupancy summary', () => {
    const summary = summarizeOccupancy(data.layout, {
      layoutVersion: data.layout.layoutVersion,
      layoutHash: data.layout.hash,
      isDemo: true,
      statuses: data.statuses,
    })
    const total = Object.values(summary.byStatus).reduce((a, b) => a + b, 0)
    expect(total).toBe(11588)
    // The M1 demo scenario locks the upper zone and sections M13-M16, and 240 seats are sponsor.
    expect(summary.byStatus.locked).toBeGreaterThan(2000)
    expect(summary.byStatus.sponsor).toBe(240)
    expect(summary.byStatus.withheld).toBe(165)
  })
})

describe('chunk plan: instance <-> seat mapping', () => {
  it('covers every seat exactly once, in order, within the instance budget', () => {
    const plan = planSeatChunks(data.layout)
    let expectedStart = 0
    let seats = 0
    for (const chunk of plan.chunks) {
      expect(chunk.count).toBeGreaterThan(0)
      expect(chunk.count).toBeLessThanOrEqual(DEFAULT_MAX_INSTANCES_PER_CHUNK)
      expect(chunk.start).toBe(expectedStart)
      expectedStart += chunk.count
      seats += chunk.count
    }
    expect(seats).toBe(11588)
  })

  it('keeps every chunk inside one section', () => {
    const plan = planSeatChunks(data.layout)
    for (const chunk of plan.chunks) {
      const section = data.layout.sections[chunk.sectionOrdinal]!
      expect(chunk.start).toBeGreaterThanOrEqual(section.startIndex)
      expect(chunk.start + chunk.count).toBeLessThanOrEqual(section.startIndex + section.seatCount)
      expect(chunk.sectionCode).toBe(section.code)
    }
  })

  it('round-trips every seat: seat -> (chunk, instance) -> the same seat and the same code', () => {
    const plan = planSeatChunks(data.layout)
    for (let seat = 0; seat < data.layout.seatCount; seat++) {
      const ref = instanceOfSeat(plan, seat)!
      expect(seatIndexOfInstance(plan, ref.chunkId, ref.instanceId)).toBe(seat)
    }
  })

  it('maps instances back to the same stable seat codes after the plan is regenerated', () => {
    const codesBefore = new Map<string, string>()
    const small = planSeatChunks(data.layout, 64)
    const large = planSeatChunks(data.layout, 512)
    expect(small.chunks.length).toBeGreaterThan(large.chunks.length)
    // Different chunking = different render indices for the same seat, but the SAME identity.
    for (let seat = 0; seat < data.layout.seatCount; seat += 7) {
      const a = instanceOfSeat(small, seat)!
      const b = instanceOfSeat(large, seat)!
      const codeA = seatCodeAt(data.layout, seatIndexOfInstance(small, a.chunkId, a.instanceId))
      const codeB = seatCodeAt(data.layout, seatIndexOfInstance(large, b.chunkId, b.instanceId))
      expect(codeA).toBe(codeB)
      codesBefore.set(codeA, codeB)
    }
    expect(codesBefore.size).toBeGreaterThan(1000)
  })

  it('rejects instance ids that do not exist', () => {
    const plan = planSeatChunks(data.layout)
    expect(seatIndexOfInstance(plan, -1, 0)).toBe(-1)
    expect(seatIndexOfInstance(plan, 0, plan.chunks[0]!.count)).toBe(-1)
    expect(seatIndexOfInstance(plan, 9999, 0)).toBe(-1)
    expect(seatIndexOfInstance(plan, 0, 1.5)).toBe(-1)
    expect(instanceOfSeat(plan, -1)).toBeUndefined()
    expect(() => planSeatChunks(data.layout, 0)).toThrow(RangeError)
  })

  it('splits oversized sections into equal parts', () => {
    const plan = planSeatChunks(data.layout, 100)
    for (const chunk of plan.chunks) expect(chunk.count).toBeLessThanOrEqual(100)
    const seats = plan.chunks.reduce((sum, c) => sum + c.count, 0)
    expect(seats).toBe(11588)
  })
})

describe('stable seat identity is independent of rendering', () => {
  it('derives each seat id from (venue id, seat code) only', () => {
    for (const index of [0, 1, 777, 5000, 11587]) {
      const info = describeSeat(data, index)
      expect(info.id).toBe(deriveSeatId(data.layout.venueId, info.code))
      expect(info.code).toBe(seatCodeAt(data.layout, index))
    }
  })

  it('finds a seat by code and returns the same seat', () => {
    for (const index of [0, 42, 3000, 11587]) {
      const code = seatCodeAt(data.layout, index)
      expect(findSeatIndexByCode(data, code)).toBe(index)
      expect(findSeatIndexByCode(data, ` ${code.toLowerCase()} `)).toBe(index)
    }
    expect(findSeatIndexByCode(data, 'AAS-L19-B-10')).toBeGreaterThanOrEqual(0)
    expect(findSeatIndexByCode(data, 'AAS-L19-B-9999')).toBe(-1)
    expect(findSeatIndexByCode(data, 'nonsense')).toBe(-1)
  })
})

describe('seat colours', () => {
  const source = () => ({
    seatCount: data.layout.seatCount,
    tier: data.layout.tier,
    statuses: data.statuses,
  })

  it('colours every seat by status using the status palette', () => {
    const out = new Float32Array(data.layout.seatCount * 3)
    fillSeatColors(out, source(), 'status')
    for (let i = 0; i < data.layout.seatCount; i += 13) {
      const status = SEAT_STATUSES[data.statuses[i]!]!
      expect(Array.from(out.subarray(i * 3, i * 3 + 3))).toEqual(
        Array.from(hexToLinear(STATUS_HEX[status]), Math.fround),
      )
    }
  })

  it('colours every seat by tier: VIP is purple and sponsor is magenta', () => {
    const out = new Float32Array(data.layout.seatCount * 3)
    fillSeatColors(out, source(), 'tier')
    expect(TIER_HEX.vip_box).toBe('#a855f7')
    expect(TIER_HEX.sponsor_box).toBe('#ec4899')
    for (let i = 0; i < data.layout.seatCount; i += 11) {
      const tier = SEAT_TIERS[data.layout.tier[i]!]!
      expect(Array.from(out.subarray(i * 3, i * 3 + 3))).toEqual(
        Array.from(hexToLinear(TIER_HEX[tier]), Math.fround),
      )
    }
  })

  it('dims everything outside the isolated category', () => {
    const out = new Float32Array(data.layout.seatCount * 3)
    fillSeatColors(out, source(), 'tier', 'vip_box')
    const dim = Array.from(hexToLinear(DIMMED_HEX), Math.fround)
    const vip = Array.from(hexToLinear(TIER_HEX.vip_box), Math.fround)
    let vipSeats = 0
    for (let i = 0; i < data.layout.seatCount; i++) {
      const isVip = data.layout.tier[i] === tierCode('vip_box')
      if (isVip) vipSeats++
      expect(Array.from(out.subarray(i * 3, i * 3 + 3))).toEqual(isVip ? vip : dim)
    }
    expect(vipSeats).toBe(320)
  })

  it('rejects a colour buffer of the wrong size', () => {
    expect(() => fillSeatColors(new Float32Array(10), source(), 'status')).toThrow(RangeError)
  })

  it('counts categories so that they sum to the seat count, in both modes', () => {
    for (const mode of ['status', 'tier'] as const) {
      const counts = countCategories(source(), mode)
      expect(counts.reduce((sum, c) => sum + c.count, 0)).toBe(11588)
    }
    const tiers = Object.fromEntries(
      countCategories(source(), 'tier').map((c) => [c.category, c.count]),
    )
    expect(tiers).toMatchObject({ vip_box: 320, sponsor_box: 240, courtside: 192, front_row: 788 })
    expect(seatCategory(source(), 0, 'status')).toBe(SEAT_STATUSES[data.statuses[0]!])
  })

  it('uses a defined colour for every status', () => {
    for (const status of SEAT_STATUSES) {
      expect(statusCode(status)).toBeGreaterThanOrEqual(0)
      expect(STATUS_HEX[status]).toMatch(/^#[0-9a-f]{6}$/)
    }
  })
})

describe('seat world data (M1 transforms -> render matrices)', () => {
  it('places each instance at the M1 position and faces it along the layout yaw', () => {
    const world = buildSeatWorld(data.layout)
    expect(world.matrices).toHaveLength(11588 * 16)
    for (const index of [0, 100, 4000, 9000, 11587]) {
      const m = world.matrices.subarray(index * 16, index * 16 + 16)
      const x = data.layout.positionsMm[index * 3]! / 1000
      const y = data.layout.positionsMm[index * 3 + 1]! / 1000
      const z = data.layout.positionsMm[index * 3 + 2]! / 1000
      expect([m[12], m[13], m[14]]).toEqual([
        expect.closeTo(x, 5),
        expect.closeTo(y, 5),
        expect.closeTo(z, 5),
      ])
      // Local +Z maps to column 2 = (sin yaw, 0, cos yaw): it must point at the court centre
      // (every seat faces inwards), i.e. have a positive dot product with the direction to origin.
      const toCourt = [-x, -z]
      const facing = [m[8]!, m[10]!]
      expect(facing[0]! * toCourt[0]! + facing[1]! * toCourt[1]!).toBeGreaterThan(0)
    }
  })

  it('keeps every seat inside the documented footprint', () => {
    const world = buildSeatWorld(data.layout)
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < world.seatCount; i++) {
      const y = world.positions[i * 3 + 1]!
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      expect(Math.abs(world.positions[i * 3]!)).toBeLessThanOrEqual(55.6)
      expect(Math.abs(world.positions[i * 3 + 2]!)).toBeLessThanOrEqual(46.6)
    }
    expect(minY).toBeCloseTo(0.35, 2)
    expect(maxY).toBeCloseTo(19.29, 2)
  })
})

describe('seat picking', () => {
  it('finds the seat a ray points at and maps it to its stable code', () => {
    const world = buildSeatWorld(data.layout)
    for (const index of [3, 2500, 6000, 11000]) {
      const cx = world.pickCentres[index * 3]!
      const cy = world.pickCentres[index * 3 + 1]!
      const cz = world.pickCentres[index * 3 + 2]!
      // A camera 40 m away, aimed exactly at that seat.
      const origin: [number, number, number] = [cx + 20, cy + 30, cz - 20]
      const d = [cx - origin[0], cy - origin[1], cz - origin[2]]
      const len = Math.hypot(d[0]!, d[1]!, d[2]!)
      const hit = pickSeatByRay(world.pickCentres, origin, [d[0]! / len, d[1]! / len, d[2]! / len])
      expect(hit).not.toBeNull()
      expect(hit!.index).toBe(index)
      expect(describeSeat(data, hit!.index).code).toBe(seatCodeAt(data.layout, index))
    }
  })

  it('misses when the ray points at empty space and ignores seats behind the camera', () => {
    const world = buildSeatWorld(data.layout)
    expect(pickSeatByRay(world.pickCentres, [0, 200, 0], [0, 1, 0])).toBeNull()
    // Looking straight down at the court centre from above: no seat there.
    expect(pickSeatByRay(world.pickCentres, [0, 50, 0], [0, -1, 0])).toBeNull()
  })

  it('widens the pick radius with distance so far seats stay hoverable', () => {
    // One lone seat 150 m away; the ray passes 0.9 m beside it.
    const centres = new Float32Array([150, 0.9, 0])
    const origin: [number, number, number] = [0, 0, 0]
    const dir: [number, number, number] = [1, 0, 0]
    expect(pickSeatByRay(centres, origin, dir, { angularTolerance: 0 })).toBeNull()
    // 0.004 rad (about 3 px on a 40 degree view of an 700 px viewport) -> radius 0.3 + 150 * 0.004.
    const hit = pickSeatByRay(centres, origin, dir, { angularTolerance: 0.004 })
    expect(hit?.index).toBe(0)
    expect(hit?.distance).toBeCloseTo(150, 5)
    // A seat further than maxDistance, or behind the camera, is never returned.
    expect(
      pickSeatByRay(centres, origin, dir, { angularTolerance: 0.004, maxDistanceM: 100 }),
    ).toBeNull()
    expect(pickSeatByRay(centres, origin, [-1, 0, 0], { angularTolerance: 0.004 })).toBeNull()
  })

  it('prefers the seat under the cursor when several spheres overlap', () => {
    // Two seats at the same distance, 0.5 m apart; the ray points exactly at the second one.
    const centres = new Float32Array([100, 0, 0, 100, 0, 0.5])
    const hit = pickSeatByRay(centres, [0, 0, 0.5], [1, 0, 0], { angularTolerance: 0.01 })
    expect(hit?.index).toBe(1)
  })

  it('treats a seat as hidden only when architecture is clearly in front of it', () => {
    expect(isOccluded(40, null)).toBe(false)
    expect(isOccluded(40, 39.8)).toBe(false) // its own tread
    expect(isOccluded(40, 30)).toBe(true) // a wall in front
  })
})

describe('selected-seat information', () => {
  it('describes a claimed demo seat with a fictional holder and metric coordinates', () => {
    const holder = [...data.holders.values()][0]!
    const index = findSeatIndexByCode(data, holder.seatCode)
    const info = describeSeat(data, index)
    expect(info.code).toBe(holder.seatCode)
    expect(info.status).toBe('claimed')
    expect(info.statusLabel).toBe('Claimed (demo)')
    expect(info.holder?.nickname).toBe(holder.nickname)
    expect(info.isDemo).toBe(true)
    expect(Number.isFinite(info.position.x + info.position.y + info.position.z)).toBe(true)
    expect(tooltipText(info)).toContain(info.code)
  })

  it('has no holder on seats that are not claimed', () => {
    const index = findSeatIndexByCode(data, 'AAS-VB01-A-01')
    const info = describeSeat(data, index)
    expect(info.tier).toBe('vip_box')
    expect(info.zone).toBe('suite')
    expect(info.holder === null || info.status === 'claimed').toBe(true)
  })

  it('refuses an index outside the layout', () => {
    expect(() => describeSeat(data, -1)).toThrow(RangeError)
    expect(() => describeSeat(data, 11588)).toThrow(RangeError)
  })
})
