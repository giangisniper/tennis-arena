import { Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  loadStadiumData,
  type LayoutVariant,
  type StadiumData,
} from '../../src/features/stadium/load-stadium-data.ts'
import { buildCurve, offsetCurve } from '../../src/domain/venue/curve.ts'
import { buildArchitectureModel } from '../../src/stadium3d/architecture/index.ts'
import {
  BACKDROP_MODULE_WIDTH_M,
  BACKDROP_ROWS,
  SURROUND_BACK_M,
  SURROUND_END_HEIGHT_M,
  SURROUND_FRONT_M,
  SURROUND_SIDE_HEIGHT_M,
  surroundHeightAt,
} from '../../src/stadium3d/architecture/court-surround.ts'
import { QUALITY_PRESETS } from '../../src/stadium3d/quality.ts'
import { measureSightlines } from '../../src/stadium3d/sightlines.ts'
import { StadiumScene } from '../../src/stadium3d/stadium-scene.ts'

const data: Record<LayoutVariant, StadiumData> = {} as never
const scenes: StadiumScene[] = []
beforeAll(() => {
  data.approved = loadStadiumData('approved')
  data.candidate = loadStadiumData('candidate')
})
afterAll(() => scenes.forEach((s) => s.dispose()))

const COURT_KEYS = [
  'court:courtSurface',
  'court:courtLine',
  'court:courtApron',
  'court:net',
  'court:netTape',
  'court:structure',
]

for (const variant of ['approved', 'candidate'] as const) {
  describe(`court surround candidate on the ${variant} bowl`, () => {
    const models = () => {
      const d = data[variant]
      return {
        d,
        current: buildArchitectureModel(d.venue, d.spec, 'medium', 'approved'),
        cand: buildArchitectureModel(d.venue, d.spec, 'medium', 'candidate'),
      }
    }

    it('is off by default: the current perimeter has no surround wall or backdrop panels', () => {
      const { d, current } = models()
      const implicit = buildArchitectureModel(d.venue, d.spec, 'medium')
      expect(implicit.parts.map((p) => [p.key, p.triangles])).toEqual(
        current.parts.map((p) => [p.key, p.triangles]),
      )
      expect(
        current.parts.some((p) => p.material === 'surroundWall' || p.material === 'surroundTrim'),
      ).toBe(false)
      expect(current.adSurfaces.some((a) => a.id.includes('BACKDROP'))).toBe(false)
      expect(current.adSurfaces).toHaveLength(variant === 'approved' ? 89 : 88)
    })

    it('keeps the court, markings, net, apron and umpire chair exactly as they were', () => {
      const { current, cand } = models()
      for (const key of COURT_KEYS) {
        const a = current.parts.find((p) => p.key === key)!
        const b = cand.parts.find((p) => p.key === key)!
        expect(Array.from(b.positions)).toEqual(Array.from(a.positions))
      }
    })

    it('reuses the courtside LED modules with identical ids, sizes, positions and mesh ranges', () => {
      const { current, cand } = models()
      const led = (m: typeof current) => m.adSurfaces.filter((a) => a.kind === 'courtside_board')
      expect(led(cand)).toEqual(led(current))
      expect(led(current).length).toBeGreaterThanOrEqual(48)
      // Existing rear billboards are untouched too, and all earlier ids keep their order.
      expect(cand.adSurfaces.slice(0, current.adSurfaces.length)).toEqual(current.adSurfaces)
    })

    it('adds independent backdrop panels behind both baselines, two rows each, neutral and addressable', () => {
      const { d, cand } = models()
      const panels = cand.adSurfaces.filter((a) => a.id.includes('-AD-BACKDROP-'))
      expect(panels.length).toBe(20) // 2 ends x 2 rows x 5 modules
      expect(new Set(panels.map((p) => p.id)).size).toBe(panels.length)
      const hx = d.venue.court.lengthM / 2
      for (const p of panels) {
        expect(p.id).toMatch(/^AAS-AD-BACKDROP-[EW]-R[12]-0[1-5]$/)
        expect(p.mesh).toBe('court:adBackdropFace')
        expect(p.widthM).toBeGreaterThan(BACKDROP_MODULE_WIDTH_M - 0.3)
        expect(p.widthM).toBeLessThan(BACKDROP_MODULE_WIDTH_M + 0.1)
        // Behind a baseline, never over the court.
        expect(Math.abs(p.centre[0])).toBeGreaterThan(hx + 6.4)
        // Inside the wall's height range.
        const [lo, hi] = [BACKDROP_ROWS[0]![0], BACKDROP_ROWS[1]![1]]
        expect(p.centre[1] - p.heightM / 2).toBeGreaterThanOrEqual(lo - 0.05 - 0.05)
        expect(p.centre[1] + p.heightM / 2).toBeLessThanOrEqual(hi + 0.05)
        // Orientation: the face looks along the court's long axis toward the court centre.
        expect(Math.sin(p.facingYaw) * -p.centre[0]).toBeGreaterThan(0.9 * Math.abs(p.centre[0]))
      }
      expect(JSON.stringify(panels)).not.toMatch(/logo|brand/i)
    })

    it('keeps all advertising panels clear of the court and the full run-off area', () => {
      const { d, cand } = models()
      const hx = d.venue.court.lengthM / 2
      const hz = d.venue.court.widthM / 2
      for (const part of cand.parts) {
        if (
          !['surroundWall', 'surroundTrim', 'adBackdropFace', 'adLedFace', 'adFrame'].includes(
            part.material,
          )
        )
          continue
        if (part.group !== 'court') continue
        for (let i = 0; i < part.positions.length; i += 3) {
          const x = Math.abs(part.positions[i]!)
          const z = Math.abs(part.positions[i + 2]!)
          // Outside the run-off rectangle: 6.4 m behind a baseline, 3.66 m beside a sideline.
          expect(x > hx + 6.4 || z > hz + 3.66).toBe(true)
        }
      }
    })

    it('stands behind the apron boundary and clear of the first row of chairs', () => {
      const { d } = models()
      const curve = buildCurve(
        d.spec.curve.kind === 'chamfered_rect' ? d.spec.curve : { ...d.spec.curve, samples: 2048 },
      )
      const back = offsetCurve(curve, SURROUND_BACK_M)
      let worst = Infinity
      for (let i = 0; i < d.layout.seatCount; i++) {
        const px = d.layout.positionsMm[i * 3]! / 1000
        const pz = d.layout.positionsMm[i * 3 + 2]! / 1000
        if (Math.hypot(px, pz) > 30) continue
        for (let k = 0; k + 1 < back.x.length; k++) {
          const ax = back.x[k]!
          const az = back.z[k]!
          const sx = back.x[k + 1]! - ax
          const sz = back.z[k + 1]! - az
          const len2 = sx * sx + sz * sz || 1
          const u = Math.min(1, Math.max(0, ((px - ax) * sx + (pz - az) * sz) / len2))
          worst = Math.min(worst, Math.hypot(px - (ax + u * sx), pz - (az + u * sz)))
        }
      }
      expect(worst).toBeGreaterThan(0.25) // no chair touches the wall (chairs are 0.44 m wide)
    })

    it('is tall behind the baselines, low along the sidelines and eases through the corners', () => {
      const { d } = models()
      const hx = d.spec.curve.halfLengthM
      expect(SURROUND_END_HEIGHT_M).toBeGreaterThan(3)
      expect(surroundHeightAt(hx, d.spec.curve.halfLengthM)).toBeCloseTo(SURROUND_END_HEIGHT_M, 9)
      expect(surroundHeightAt(0, hx)).toBeCloseTo(SURROUND_SIDE_HEIGHT_M, 9)
      expect(SURROUND_SIDE_HEIGHT_M).toBeLessThan(1.1) // a low barrier: not an enclosing wall
      let previous = surroundHeightAt(hx - 3.5, hx)
      for (let k = 1; k <= 20; k++) {
        const h = surroundHeightAt(hx - 3.5 + (3.5 * k) / 20, hx)
        expect(h).toBeGreaterThanOrEqual(previous - 1e-9)
        previous = h
      }
    })

    it('never blocks the sidelines: every seat that loses its court view is behind a baseline', () => {
      const { d } = models()
      const hx = d.spec.curve.halfLengthM
      const r = measureSightlines(d.layout, d.spec, {
        frontM: SURROUND_FRONT_M,
        backM: SURROUND_BACK_M,
        wallTopAt: (x) => surroundHeightAt(x, hx),
      })
      const current = measureSightlines(d.layout, d.spec, {
        frontM: 0.06,
        backM: 0.18,
        wallTopAt: () => 1.02,
      })
      expect(current.blocked).toBe(0) // the current barrier blocks no one
      expect(r.blocked).toBeGreaterThan(0) // the tall end wall does: this is the documented trade-off
      expect(r.blocked).toBeLessThan(1300)
      expect(r.blockedByZone.suite + r.blockedByZone.middle + r.blockedByZone.upper).toBe(0)
      for (const i of r.blockedIndices) {
        expect(Math.abs(d.layout.positionsMm[i * 3]! / 1000)).toBeGreaterThan(14) // ends and corners only
      }
    })
  })
}

describe('court surround in the scene', () => {
  it('builds a scene with the surround, counts the extra panels and keeps all seats', () => {
    const d = { ...data.approved, courtSurround: 'candidate' as const }
    const scene = new StadiumScene(d, QUALITY_PRESETS.low)
    scenes.push(scene)
    const base = new StadiumScene(data.approved, QUALITY_PRESETS.low)
    scenes.push(base)
    expect(scene.stats.adPanels).toBe(base.stats.adPanels + 20)
    expect(scene.seatMeshes.reduce((n, m) => n + m.count, 0)).toBe(11_588)
    expect(scene.stats.drawCalls).toBeLessThanOrEqual(base.stats.drawCalls + 5)
  })

  it('treats the wall as solid for picking: a seat hidden behind the end wall cannot be selected', () => {
    const d = { ...data.approved, courtSurround: 'candidate' as const }
    const scene = new StadiumScene(d, QUALITY_PRESETS.low)
    scenes.push(scene)
    const seat =
      data.approved.layout.positionsMm.findIndex(
        (_, i) =>
          i % 3 === 0 &&
          Math.abs(data.approved.layout.positionsMm[i]! / 1000) > 21.3 &&
          Math.abs(data.approved.layout.positionsMm[i]! / 1000) < 21.9 &&
          Math.abs(data.approved.layout.positionsMm[i + 2]! / 1000) < 3,
      ) / 3
    const c = new Vector3(
      scene.seatWorld.pickCentres[seat * 3],
      scene.seatWorld.pickCentres[seat * 3 + 1],
      scene.seatWorld.pickCentres[seat * 3 + 2],
    )
    const origin = new Vector3(Math.sign(c.x) * 12, 1.8, c.z) // standing in the run-off, looking at the wall
    const dir = c.clone().sub(origin).normalize()
    expect(scene.pickSeat(origin, dir, 0)).not.toBe(seat)
    const base = new StadiumScene(data.approved, QUALITY_PRESETS.low)
    scenes.push(base)
    expect(base.pickSeat(origin, dir, 0)).toBe(seat) // with the current low barrier it is visible
  })
})
