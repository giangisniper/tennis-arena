import { beforeAll, describe, expect, it } from 'vitest'
import { loadStadiumData, type StadiumData } from '../../src/features/stadium/load-stadium-data.ts'
import { buildArchitectureModel } from '../../src/stadium3d/architecture/index.ts'
import {
  SHELL_END_HEIGHT_M,
  SHELL_SIDE_HEIGHT_M,
  createShellShape,
} from '../../src/stadium3d/shell-shape.ts'
import { tierGeometries } from '../../src/stadium3d/tiers.ts'
import lock from '../../src/venues/arthur-ashe/layout.lock.json'

let data: StadiumData

beforeAll(() => {
  data = loadStadiumData()
})

/** Signed distance to a rounded rectangle centred on the origin: negative inside. */
function signedDistance(
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  radius: number,
): number {
  const qx = Math.abs(x) - (halfX - radius)
  const qz = Math.abs(z) - (halfZ - radius)
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - radius
}

describe('refinement 1: rounded-rectangle envelope around unchanged M1 seats', () => {
  it('leaves seat identities, count and layout hashes exactly as locked', () => {
    expect(data.layout.seatCount).toBe(lock.seatCount)
    expect(data.layout.hash).toBe(lock.hash)
    expect(data.layout.identityHash).toBe(lock.identityHash)
    expect(data.lockCheck.geometryMatchesLock).toBe(true)
  })

  it('uses the same footprint with a much tighter corner radius than the seat rim', () => {
    const last = tierGeometries(data.spec).at(-1)!
    const shape = createShellShape(data.spec, last.outer + 2.2)
    const rimCornerRadius =
      data.spec.curve.kind === 'rounded_rect' ? data.spec.curve.cornerRadiusM + last.outer : 0
    expect(shape.halfX).toBeCloseTo(data.spec.curve.halfLengthM + last.outer + 2.2, 6)
    expect(shape.radius).toBeLessThan(rimCornerRadius / 1.5)
    expect(shape.radius).toBeGreaterThan(8) // still rounded, not square
  })

  it('encloses every one of the 11,588 seats with clearance, including the corners', () => {
    const last = tierGeometries(data.spec).at(-1)!
    const shape = createShellShape(data.spec, last.outer + 2.2)
    let worst = Infinity
    for (let i = 0; i < data.layout.seatCount; i++) {
      const x = data.layout.positionsMm[i * 3]! / 1000
      const z = data.layout.positionsMm[i * 3 + 2]! / 1000
      worst = Math.min(worst, -signedDistance(x, z, shape.halfX, shape.halfZ, shape.radius))
    }
    expect(worst).toBeGreaterThan(2) // never closer than 2 m to the wall face
  })

  it('is taller behind the end stands than along the long sides, easing through the corners', () => {
    const last = tierGeometries(data.spec).at(-1)!
    const shape = createShellShape(data.spec, last.outer + 2.2)
    expect(shape.heightAt(0)).toBeCloseTo(SHELL_SIDE_HEIGHT_M, 6)
    expect(shape.heightAt(shape.halfX)).toBeCloseTo(SHELL_END_HEIGHT_M, 6)
    expect(SHELL_END_HEIGHT_M).toBeGreaterThan(SHELL_SIDE_HEIGHT_M + 5)
    let previous = shape.heightAt(shape.halfX - shape.radius)
    for (let k = 1; k <= 10; k++) {
      const h = shape.heightAt(shape.halfX - shape.radius + (shape.radius * k) / 10)
      expect(h).toBeGreaterThanOrEqual(previous - 1e-9)
      previous = h
    }
  })

  it('joins the wall to the stand: the rear deck reaches from the last row to the wall base', () => {
    const model = buildArchitectureModel(data.venue, data.spec, 'medium')
    const deck = model.parts.find((p) => p.key === 'bowl:deck')!
    const last = tierGeometries(data.spec).at(-1)!
    // Some deck vertex lies at the last tier's tread height out near the wall.
    let reachesWall = false
    for (let i = 0; i < deck.positions.length; i += 3) {
      if (
        Math.abs(deck.positions[i + 1]! - last.floorLast) < 1e-4 &&
        Math.abs(deck.positions[i]!) > 57
      )
        reachesWall = true
    }
    expect(reachesWall).toBe(true)
  })

  it('keeps the roof an open structure, out of the way of picking', () => {
    const model = buildArchitectureModel(data.venue, data.spec, 'high')
    for (const part of model.parts) if (part.group === 'roof') expect(part.occluder).toBe(false)
    const roofTriangles = model.parts
      .filter((p) => p.group === 'roof')
      .reduce((s, p) => s + p.triangles, 0)
    expect(roofTriangles).toBeLessThan(12_000)
  })
})

describe('refinement 2: rear walls', () => {
  it('stand behind the last row and never inside the seating', () => {
    const last = tierGeometries(data.spec).at(-1)!
    const shape = createShellShape(data.spec, last.outer + 2.2)
    // The wall's inner face is at the envelope; the last seat row is 2+ m inside it (tested above)
    // and the wall's base is at the last tread height, so it never rises through a seat.
    expect(last.floorLast).toBeGreaterThan(15)
    expect(shape.heightAt(shape.halfX)).toBeGreaterThan(last.floorLast + 15)
  })
})

describe('refinement 3: sponsor-ready advertising surfaces', () => {
  it('registers courtside LED modules and several independent rear billboards', () => {
    const { adSurfaces } = buildArchitectureModel(data.venue, data.spec, 'high')
    const led = adSurfaces.filter((a) => a.kind === 'courtside_board')
    const rear = adSurfaces.filter((a) => a.kind === 'led_board')
    expect(led.length).toBeGreaterThan(40)
    expect(rear.length).toBeGreaterThanOrEqual(24)
    for (const a of led) {
      expect(a.heightM).toBeGreaterThan(0.5)
      expect(a.heightM).toBeLessThan(1.1) // a low perimeter band
      expect(a.widthM).toBeGreaterThan(1.5)
      expect(a.widthM).toBeLessThan(3)
    }
    for (const a of rear) {
      expect(a.widthM).toBeGreaterThan(8) // wide billboards
      expect(a.widthM / a.heightM).toBeGreaterThan(2.5)
    }
  })

  it('gives every surface a unique, stable id, and the order is deterministic', () => {
    const a = buildArchitectureModel(data.venue, data.spec, 'medium').adSurfaces
    const b = buildArchitectureModel(data.venue, data.spec, 'high').adSurfaces
    expect(new Set(a.map((s) => s.id)).size).toBe(a.length)
    expect(a.map((s) => s.id)).toEqual(b.map((s) => s.id)) // not detail dependent
    for (const s of a) expect(s.id).toMatch(/^AAS-AD-(LED-\d{3}|REAR-[ENWS]-R\d-\d{2})$/)
  })

  it('has more rows of billboards behind the end stands than along the long sides', () => {
    const { adSurfaces } = buildArchitectureModel(data.venue, data.spec, 'medium')
    const rows = (side: string) =>
      Math.max(
        0,
        ...adSurfaces
          .filter((s) => s.id.includes(`REAR-${side}-`))
          .map((s) => Number(/-R(\d)-/.exec(s.id)![1])),
      )
    expect(rows('E')).toBeGreaterThanOrEqual(3)
    expect(rows('W')).toBeGreaterThanOrEqual(3)
    expect(rows('N')).toBe(1)
    expect(rows('S')).toBe(1)
  })

  it('keeps billboards above and behind the seating (clear sightlines)', () => {
    const last = tierGeometries(data.spec).at(-1)!
    const { adSurfaces } = buildArchitectureModel(data.venue, data.spec, 'medium')
    for (const s of adSurfaces.filter((a) => a.kind === 'led_board')) {
      expect(s.centre[1] - s.heightM / 2).toBeGreaterThanOrEqual(last.floorLast + 2.4)
      expect(Math.max(Math.abs(s.centre[0]), Math.abs(s.centre[2]))).toBeGreaterThan(45)
    }
  })

  it('draws neutral placeholder faces with texture coordinates and no brand data', () => {
    const { parts, adSurfaces } = buildArchitectureModel(data.venue, data.spec, 'medium')
    for (const key of ['court:adLedFace', 'shell:adBillboardFace']) {
      const part = parts.find((p) => p.key === key)!
      expect(part.uvs).toBeDefined()
      expect(part.uvs!.length / 2).toBe(part.positions.length / 3)
      expect(part.occluder).toBe(false)
    }
    // Each surface's face quad is addressable: vertexStart is a multiple of 6 inside its mesh.
    for (const s of adSurfaces) {
      const part = parts.find((p) => p.key === s.mesh)!
      expect(s.vertexStart % 6).toBe(0)
      expect(s.vertexStart + 6).toBeLessThanOrEqual(part.positions.length / 3)
    }
    // Nothing carries a name other than a neutral id.
    expect(JSON.stringify(adSurfaces)).not.toMatch(/logo|brand|sponsor name/i)
  })

  it('faces every LED module toward the court and every billboard toward the stands', () => {
    const { adSurfaces } = buildArchitectureModel(data.venue, data.spec, 'medium')
    for (const s of adSurfaces) {
      const fx = Math.sin(s.facingYaw)
      const fz = Math.cos(s.facingYaw)
      const toCentre = [-s.centre[0], -s.centre[2]]
      expect(fx * toCentre[0]! + fz * toCentre[1]!).toBeGreaterThan(0)
    }
  })
})
