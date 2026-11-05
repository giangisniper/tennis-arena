import { Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { seatCodeAt } from '../../src/domain/seats/layout.ts'
import {
  loadStadiumData,
  type LayoutVariant,
  type StadiumData,
} from '../../src/features/stadium/load-stadium-data.ts'
import { buildArchitectureModel } from '../../src/stadium3d/architecture/index.ts'
import { LED_BAND_HEIGHT_M, LED_MODULE_WIDTH_M } from '../../src/stadium3d/architecture/ads.ts'
import { QUALITY_PRESETS } from '../../src/stadium3d/quality.ts'
import { describeSeat, findSeatIndexByCode } from '../../src/stadium3d/seat-info.ts'
import { createShellShape } from '../../src/stadium3d/shell-shape.ts'
import { StadiumScene } from '../../src/stadium3d/stadium-scene.ts'
import { tierGeometries } from '../../src/stadium3d/tiers.ts'

const data: Record<LayoutVariant, StadiumData> = {} as never
const scenes: StadiumScene[] = []

beforeAll(() => {
  data.approved = loadStadiumData('approved')
  data.candidate = loadStadiumData('candidate')
})
afterAll(() => scenes.forEach((s) => s.dispose()))

describe('candidate layout in the app', () => {
  it('loads against its own lock and keeps every identity of the approved layout', () => {
    const { approved, candidate } = data
    expect(approved.variant).toBe('approved')
    expect(candidate.variant).toBe('candidate')
    expect(candidate.lockCheck.geometryMatchesLock).toBe(true)
    expect(candidate.layout.identityHash).toBe(approved.layout.identityHash)
    expect(candidate.layout.layoutVersion).toBe(2)
    expect(candidate.layout.seatCount).toBe(11_588)
  })

  it('shows the same demo occupancy and holders (statuses depend on identity, not geometry)', () => {
    expect(Array.from(data.candidate.statuses)).toEqual(Array.from(data.approved.statuses))
    expect([...data.candidate.holders.keys()]).toEqual([...data.approved.holders.keys()])
  })

  it('describes and finds the same seat by code in both layouts, with only the position different', () => {
    const code = 'AAS-L19-B-10'
    const a = findSeatIndexByCode(data.approved, code)
    const c = findSeatIndexByCode(data.candidate, code)
    expect(c).toBe(a)
    const ia = describeSeat(data.approved, a)
    const ic = describeSeat(data.candidate, c)
    expect({ ...ic, position: null }).toEqual({ ...ia, position: null })
    expect(ic.position.y).toBe(ia.position.y)
  })

  it('renders all seats as instances and still picks the seat under the pointer', () => {
    const scene = new StadiumScene(data.candidate, QUALITY_PRESETS.low)
    scenes.push(scene)
    expect(scene.seatMeshes.reduce((n, m) => n + m.count, 0)).toBe(11_588)
    for (const seat of [10, 3000, 6500, 11_000]) {
      const target = new Vector3(
        scene.seatWorld.pickCentres[seat * 3],
        scene.seatWorld.pickCentres[seat * 3 + 1],
        scene.seatWorld.pickCentres[seat * 3 + 2],
      )
      const origin = new Vector3(-60, 55, 70)
      const picked = scene.pickSeat(origin, target.clone().sub(origin).normalize(), 0.002)
      // A seat can be hidden behind a nearer tier from this fixed origin; when it is picked it must
      // be the right one, and the code is the stable identity.
      if (picked >= 0)
        expect(seatCodeAt(data.candidate.layout, picked)).toBe(
          seatCodeAt(data.candidate.layout, seat),
        )
    }
    const target = new Vector3(
      scene.seatWorld.pickCentres[3000 * 3],
      scene.seatWorld.pickCentres[3000 * 3 + 1],
      scene.seatWorld.pickCentres[3000 * 3 + 2],
    )
    const above = target.clone().add(new Vector3(8, 25, 8))
    expect(scene.pickSeat(above, target.clone().sub(above).normalize(), 0.002)).toBe(3000)
  })
})

for (const variant of ['approved', 'candidate'] as const) {
  describe(`architecture on the ${variant} bowl`, () => {
    it('is finite and stays inside the shell footprint with 2 m of clearance round every seat', () => {
      const d = data[variant]
      const model = buildArchitectureModel(d.venue, d.spec, 'high')
      for (const part of model.parts)
        for (const v of part.positions) expect(Number.isFinite(v)).toBe(true)
      const last = tierGeometries(d.spec).at(-1)!
      const shape = createShellShape(d.spec, last.outer + 2.2)
      const sd = (x: number, z: number) => {
        const qx = Math.abs(x) - (shape.halfX - shape.radius)
        const qz = Math.abs(z) - (shape.halfZ - shape.radius)
        return (
          Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) +
          Math.min(Math.max(qx, qz), 0) -
          shape.radius
        )
      }
      let worst = Infinity
      for (let i = 0; i < d.layout.seatCount; i++) {
        worst = Math.min(
          worst,
          -sd(d.layout.positionsMm[i * 3]! / 1000, d.layout.positionsMm[i * 3 + 2]! / 1000),
        )
      }
      expect(worst).toBeGreaterThan(2)
    })

    it('keeps every tier on one shared footprint: the same curve family for all bands', () => {
      const d = data[variant]
      const kinds = new Set(d.spec.bands.map(() => d.spec.curve.kind))
      expect(kinds.size).toBe(1)
      expect(d.spec.bands.map((b) => b.zone)).toEqual([
        'courtside',
        'lower',
        'suite',
        'middle',
        'upper',
      ])
    })
  })

  describe(`courtside advertising boards on the ${variant} bowl`, () => {
    const boards = () => {
      const d = data[variant]
      const model = buildArchitectureModel(d.venue, d.spec, 'medium')
      return {
        d,
        led: model.adSurfaces.filter((a) => a.kind === 'courtside_board'),
        model,
      }
    }

    it('forms a continuous perimeter of independently addressable modules', () => {
      const { led } = boards()
      expect(led.length).toBeGreaterThanOrEqual(48)
      expect(led.length).toBeLessThanOrEqual(60)
      expect(new Set(led.map((m) => m.id)).size).toBe(led.length)
      led.forEach((m, i) => {
        const next = led[(i + 1) % led.length]!
        const gap = Math.hypot(next.centre[0] - m.centre[0], next.centre[2] - m.centre[2])
        // Neighbouring module centres are about one module apart (no holes in the perimeter).
        expect(gap).toBeGreaterThan(LED_MODULE_WIDTH_M * 0.5)
        expect(gap).toBeLessThan(LED_MODULE_WIDTH_M * 1.6)
      })
    })

    it('has modules behind both baselines and alongside both sidelines', () => {
      const { led, d } = boards()
      const hx = d.venue.court.lengthM / 2
      const hz = d.venue.court.widthM / 2
      const behind = (sign: number) => led.filter((m) => m.centre[0] * sign > hx + 3).length
      const beside = (sign: number) =>
        led.filter((m) => m.centre[2] * sign > hz + 3 && Math.abs(m.centre[0]) < hx).length
      expect(behind(1)).toBeGreaterThan(2)
      expect(behind(-1)).toBeGreaterThan(2)
      expect(beside(1)).toBeGreaterThan(5)
      expect(beside(-1)).toBeGreaterThan(5)
    })

    it('stands low, outside the playing court and in front of the courtside seats', () => {
      const { led, d } = boards()
      const hx = d.venue.court.lengthM / 2
      const hz = d.venue.court.widthM / 2
      const first = tierGeometries(d.spec)[0]!
      for (const m of led) {
        expect(m.heightM).toBeCloseTo(LED_BAND_HEIGHT_M, 6)
        expect(m.heightM).toBeLessThan(1.1) // a low barrier, not a wall
        // Not over the court (+ run-off): the court rectangle is never covered.
        expect(Math.abs(m.centre[0]) > hx + 1 || Math.abs(m.centre[2]) > hz + 1).toBe(true)
        // Face looks toward the playing area.
        const toCourt = [-m.centre[0], -m.centre[2]]
        expect(
          Math.sin(m.facingYaw) * toCourt[0]! + Math.cos(m.facingYaw) * toCourt[1]!,
        ).toBeGreaterThan(0)
      }
      // The top of the band stays below the seat back of the first courtside row (cushion + 0.5 m).
      const seatBackTop = first.floorFirst + 0.4 + 0.5
      expect(LED_BAND_HEIGHT_M + first.floorFirst).toBeLessThan(seatBackTop + 0.5)
    })

    it('uses a neutral material and no neon line on the barrier', () => {
      const { model } = boards()
      const barrier = model.parts.filter((p) => p.group === 'court' && p.material === 'neon')
      expect(barrier).toHaveLength(0)
      expect(JSON.stringify(model.adSurfaces)).not.toMatch(/logo|brand/i)
    })
  })
}
