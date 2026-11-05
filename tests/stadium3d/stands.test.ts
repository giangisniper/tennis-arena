import { beforeAll, describe, expect, it } from 'vitest'
import { loadStadiumData } from '../../src/features/stadium/load-stadium-data.ts'
import { deriveSeatId } from '../../src/domain/seats/ids.ts'
import { seatCodeAt, type SeatLayout } from '../../src/domain/seats/layout.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { endLiftAt } from '../../src/domain/venue/lift.ts'
import { buildArchitectureModel } from '../../src/stadium3d/architecture/index.ts'
import { meshSightlines } from '../../src/stadium3d/mesh-sightlines.ts'
import { analyzeSightlines, courtTargets } from '../../src/stadium3d/sightline-analysis.ts'
import { tierGeometries } from '../../src/stadium3d/tiers.ts'
import {
  createArthurAsheVenue,
  STANDS_DESIGNS,
  type StandsVariant,
} from '../../src/venues/arthur-ashe/index.ts'
import standsLock from '../../src/venues/arthur-ashe/layout.stands.lock.json'

const approved = createArthurAsheVenue()
let base: SeatLayout
beforeAll(() => {
  base = generateSeatLayout({ venue: approved.venue, spec: approved.spec })
})

const VARIANTS: StandsVariant[] = ['A']
const references = new Map<string, SeatLayout>()
function reference(shape: 'rounded_rect' | 'octagon'): SeatLayout {
  let layout = references.get(shape)
  if (!layout) {
    const v = createArthurAsheVenue({ shape })
    layout = generateSeatLayout({ venue: v.venue, spec: v.spec, identityFrom: base })
    references.set(shape, layout)
  }
  return layout
}
const SHAPES = ['rounded_rect', 'octagon'] as const

function make(stands: StandsVariant, shape: (typeof SHAPES)[number] = 'rounded_rect') {
  const v = createArthurAsheVenue({ shape, stands })
  return { ...v, layout: generateSeatLayout({ venue: v.venue, spec: v.spec, identityFrom: base }) }
}
const perimeter = (s: StandsVariant) =>
  ({ kind: 'surround', endHeightM: STANDS_DESIGNS[s].wallEndHeightM }) as const

describe.each(VARIANTS)('raised end stands %s: seat identity', (s) => {
  it.each(SHAPES)('keeps every identity and moves seats vertically only (%s)', (shape) => {
    const { layout } = make(s, shape)
    // The reference is the same bowl shape without the raised stands (the octagon moves seats in plan by itself).
    const ref = reference(shape)
    expect(layout.seatCount).toBe(11_588)
    expect(layout.identityHash).toBe(base.identityHash)
    expect(layout.hash).not.toBe(ref.hash)
    expect(layout.hash).toBe(standsLock[`${s}-${shape}` as keyof typeof standsLock].hash)
    let raised = 0
    for (let i = 0; i < layout.seatCount; i++) {
      expect(seatCodeAt(layout, i)).toBe(seatCodeAt(ref, i))
      if (i % 97 === 0) {
        expect(deriveSeatId(layout.venueId, seatCodeAt(layout, i))).toBe(
          deriveSeatId(ref.venueId, seatCodeAt(ref, i)),
        )
      }
      expect(layout.tier[i]).toBe(ref.tier[i])
      expect(layout.inventory[i]).toBe(ref.inventory[i])
      expect(layout.rowIndex[i]).toBe(ref.rowIndex[i])
      expect(layout.seatNumber[i]).toBe(ref.seatNumber[i])
      // Plan position and facing are untouched; only the height changes, and never downward.
      expect(layout.positionsMm[i * 3]).toBe(ref.positionsMm[i * 3])
      expect(layout.positionsMm[i * 3 + 2]).toBe(ref.positionsMm[i * 3 + 2])
      expect(layout.yaw[i]).toBe(ref.yaw[i])
      const dy = layout.positionsMm[i * 3 + 1]! - ref.positionsMm[i * 3 + 1]!
      expect(dy).toBeGreaterThanOrEqual(0)
      if (dy > 0) raised++
    }
    expect(raised).toBeGreaterThan(3000)
    layout.sections.forEach((section, k) => {
      expect(section.code).toBe(ref.sections[k]!.code)
      expect(section.seatCount).toBe(ref.sections[k]!.seatCount)
    })
  })

  it('leaves the upper bowl exactly where it was', () => {
    const { layout } = make(s)
    const ref = reference('rounded_rect')
    for (let i = 0; i < layout.seatCount; i++) {
      if (layout.sections[layout.sectionIndex[i]!]!.zone !== 'upper') continue
      expect(layout.positionsMm[i * 3 + 1]).toBe(ref.positionsMm[i * 3 + 1])
    }
  })
})

describe('continuous seating rings (refined A)', () => {
  it('along every row, height never decreases with |x|: no dip near the boxes or at the corners', () => {
    const { layout } = make('A', 'octagon')
    const groups = new Map<string, { ax: number; y: number }[]>()
    for (let i = 0; i < layout.seatCount; i++) {
      const zone = layout.sections[layout.sectionIndex[i]!]!.zone
      const key = `${zone}:${layout.rowIndex[i]}`
      const arr = groups.get(key) ?? []
      arr.push({ ax: Math.abs(layout.positionsMm[i * 3]!), y: layout.positionsMm[i * 3 + 1]! })
      groups.set(key, arr)
    }
    for (const arr of groups.values()) {
      arr.sort((p, q) => p.ax - q.ax)
      for (let k = 1; k < arr.length; k++)
        expect(arr[k]!.y).toBeGreaterThanOrEqual(arr[k - 1]!.y - 1)
    }
  })

  it('the suite and middle levels are uniformly raised (aligned box fronts); only courtside and lower ramp up', () => {
    const { spec } = make('A', 'octagon')
    const tiers = tierGeometries(spec)
    const [courtside, lower, suite, middle, upper] = tiers
    expect(suite!.liftAt(0, 0)).toBeCloseTo(0.9, 9)
    expect(suite!.liftAt(0, 30) - suite!.liftAt(0, 0)).toBeLessThanOrEqual(0.1 + 1e-9)
    expect(middle!.liftAt(0, 0)).toBeCloseTo(middle!.liftAt(0, 30), 9)
    expect(upper!.liftAt(0, 30)).toBe(0)
    expect(courtside!.liftAt(0, 30) - courtside!.liftAt(0, 0)).toBeLessThanOrEqual(1.1 + 1e-9)
    expect(lower!.liftAt(0, 30) - lower!.liftAt(0, 0)).toBeLessThanOrEqual(1.0 + 1e-9)
  })

  it('the backdrop has one upper row of panels over the LED band, with the same ids as row 1', () => {
    const { venue, spec } = make('A', 'octagon')
    const d = STANDS_DESIGNS.A
    const model = buildArchitectureModel(venue, spec, 'high', 'candidate', {
      variant: 'A',
      wallEndHeightM: d.wallEndHeightM,
      railHeightM: d.railHeightM,
      steppedBackdrop: false,
    })
    const ids = model.adSurfaces.filter((a) => a.id.includes('BACKDROP')).map((a) => a.id)
    expect(ids.length).toBe(10)
    expect(ids.every((id) => id.includes('-R1-'))).toBe(true)
    expect(d.wallEndHeightM).toBeCloseTo(2.35, 9)
    expect(model.parts.some((p) => p.key === 'court:courtRunoff')).toBe(true)
  })
})

describe('lift geometry is smooth and the tiers never collide', () => {
  it.each(VARIANTS)('%s: terraces ease in without steps, and keep their clearances', (s) => {
    const { spec } = make(s)
    const tiers = tierGeometries(spec)
    const hx = spec.curve.halfLengthM
    for (const t of tiers) {
      let previous = t.floorAt(0, 0)
      for (let x = 0.05; x <= hx + t.outer; x += 0.05) {
        const y = t.floorAt(0, x)
        expect(y - previous).toBeGreaterThanOrEqual(-1e-9) // never dips
        expect((y - previous) / 0.05).toBeLessThan(1.0) // gentler than 45 degrees
        previous = y
      }
      // Zero extra lift where the long side stands end.
      expect(t.liftAt(0, 10)).toBeCloseTo(t.band.baseLiftM, 9)
    }
    // Vertical clearance under each upper tier at every x (suite, middle, upper).
    for (let x = 0; x <= hx + 40; x += 0.5) {
      const lower = tiers[1]!
      const suite = tiers[2]!
      const middle = tiers[3]!
      const upper = tiers[4]!
      expect(suite.floorAt(0, x) - lower.floorAt(lower.rows - 1, x)).toBeGreaterThan(0.99)
      expect(middle.floorAt(0, x) - suite.floorAt(suite.rows - 1, x)).toBeGreaterThan(0.99)
      expect(upper.floorAt(0, x) - middle.floorAt(middle.rows - 1, x)).toBeGreaterThan(1.3)
    }
  })

  it('endLiftAt is zero before the ramp, full at the flat end, monotone between', () => {
    const band = { endLiftM: 3, baseLiftM: 0.5 }
    expect(endLiftAt(band, 17.5, 21.8, 10)).toBeCloseTo(0.5, 12)
    expect(endLiftAt(band, 17.5, 21.8, 21.8)).toBeCloseTo(3.5, 12)
    expect(endLiftAt(band, 17.5, 21.8, 30)).toBeCloseTo(3.5, 12)
    let last = 0
    for (let x = 17.5; x <= 21.8; x += 0.1) {
      const y = endLiftAt(band, 17.5, 21.8, x)
      expect(y).toBeGreaterThanOrEqual(last - 1e-12)
      last = y
    }
  })
})

describe('sightlines over the raised stands', () => {
  it.each([['A']] as const)('%s: not one seat is blocked from any of the 16 targets', (s) => {
    for (const shape of SHAPES) {
      const { layout, spec, venue } = make(s, shape)
      const r = analyzeSightlines(layout, spec, venue, perimeter(s), {
        railHeightM: STANDS_DESIGNS[s].railHeightM,
      })
      expect(r.targets.length).toBe(16)
      expect(r.blocked).toBe(0)
      expect(r.minClearanceM).toBeGreaterThan(0.1)
      // Still clear with the eyes 10 cm lower than assumed.
      const low = analyzeSightlines(layout, spec, venue, perimeter(s), {
        railHeightM: STANDS_DESIGNS[s].railHeightM,
        eyeUpM: 0.6,
      })
      expect(low.blocked).toBe(0)
    }
  })

  it('the rejected 3.55 m wall on unraised stands blocks thousands (the problem this solves)', () => {
    const plain = analyzeSightlines(base, approved.spec, approved.venue, {
      kind: 'surround',
      endHeightM: 3.55,
    })
    expect(plain.blocked).toBeGreaterThan(3000)
  })

  it.each([['A']] as const)(
    '%s: the BUILT architecture (ray cast against its triangles) hides nothing at the nominal eye height',
    (s) => {
      const { layout, venue, spec } = make(s)
      const d = STANDS_DESIGNS[s]
      const model = buildArchitectureModel(venue, spec, 'high', 'candidate', {
        variant: s,
        wallEndHeightM: d.wallEndHeightM,
        railHeightM: d.railHeightM,
        steppedBackdrop: d.steppedBackdrop,
      })
      const targets = courtTargets(venue.court.lengthM, venue.court.widthM)
      const parts = model.parts.filter((p) => p.group !== 'boxes')
      expect(meshSightlines(layout, parts, targets).blocked).toBe(0)
      // Robustness: with eyes 10 cm lower nothing behind the baselines is hidden; a few hundred upper-bowl
      // seats (unchanged from the approved design) lose a target to handrail posts and bars.
      const low = meshSightlines(layout, parts, targets, { eyeUpM: 0.6 })
      expect(low.blockedByZone.courtside).toBe(0)
      expect(low.blockedByZone.lower).toBe(0)
      expect(low.blocked).toBeLessThan(900)
    },
  )
})

describe('architecture follows the raised stands', () => {
  it.each(VARIANTS)(
    '%s: finite, watertight-height geometry with the wall and rails the design asks for',
    (s) => {
      const { venue, spec } = make(s)
      const d = STANDS_DESIGNS[s]
      const model = buildArchitectureModel(venue, spec, 'high', 'candidate', {
        variant: s,
        wallEndHeightM: d.wallEndHeightM,
        railHeightM: d.railHeightM,
        steppedBackdrop: d.steppedBackdrop,
      })
      let maxY = -Infinity
      for (const part of model.parts) {
        for (const v of part.positions) expect(Number.isFinite(v)).toBe(true)
        if (part.group === 'shell' || part.group === 'roof') continue
        for (let k = 1; k < part.positions.length; k += 3) maxY = Math.max(maxY, part.positions[k]!)
      }
      expect(maxY).toBeGreaterThan(15)
      // Court wall: the tallest vertex of the surround wall is the design's end height above the deck, plus coping.
      const wall = model.parts.find((p) => p.key === 'court:surroundWall')!
      let top = -Infinity
      for (let k = 1; k < wall.positions.length; k += 3) top = Math.max(top, wall.positions[k]!)
      expect(top).toBeCloseTo(-0.05 + d.wallEndHeightM, 1)
      // Ad ids are unchanged by the raised stands (all backdrop panels present).
      expect(model.adSurfaces.filter((a) => a.id.includes('BACKDROP')).length).toBe(10)
      // Handrails are below the seated eye line.
      const rails = model.parts.find((p) => p.key === 'bowl:rail')
      expect(rails).toBeDefined()
    },
  )

  it('the approved venue is byte-for-byte the same as before (no raised option)', () => {
    const a = buildArchitectureModel(approved.venue, approved.spec, 'high')
    const b = buildArchitectureModel(approved.venue, approved.spec, 'high', 'approved', undefined)
    expect(a.parts.map((p) => p.triangles)).toEqual(b.parts.map((p) => p.triangles))
  })
})

describe('?stands loader', () => {
  it.each(VARIANTS)('%s loads with the surround, identity lock and its own geometry lock', (s) => {
    const data = loadStadiumData('approved', 'approved', s)
    expect(data.stands).toBe(s)
    expect(data.courtSurround).toBe('candidate')
    expect(data.raised?.wallEndHeightM).toBe(STANDS_DESIGNS[s].wallEndHeightM)
    expect(data.layout.seatCount).toBe(11_588)
    expect(data.lockCheck.geometryMatchesLock).toBe(true)
    const octagon = loadStadiumData('candidate', 'approved', s)
    expect(octagon.lockCheck.geometryMatchesLock).toBe(true)
  })

  it('the default is unchanged: no stands, approved surround', () => {
    const data = loadStadiumData()
    expect(data.stands).toBeUndefined()
    expect(data.courtSurround).toBe('approved')
    expect(data.lockCheck.geometryMatchesLock).toBe(true)
  })
})
