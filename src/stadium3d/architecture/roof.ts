import { buildCurve } from '@/domain/venue/curve'
import type { MeshBuilder, Vec3 } from '../mesh-builder'
import { pointsAlongRing, ribbon, yawOfNormal } from '../ring'
import { ParamRing, loftParams } from '../shell-shape'
import type { ArchitectureContext } from './parts'

/** Ring heights above the court: clear of the tallest rear wall (behind the end stands). */
const OUTER_RING_Y = 43
const INNER_RING_Y = 40
/** The outer ring sits this far inside the wall's inner face. */
const OUTER_INSET_M = 1.5
const INNER_RING_OFFSET_M = 17.35
const INNER_RING_RADIUS_M = 9

/**
 * Retractable-roof-inspired structure, drawn OPEN: an outer compression ring on masts, an inner
 * ring over the lower bowl, radial trusses between them, two parked panel frames at the ends of the
 * venue and a lighting catwalk with fixtures and floodlight banks.
 *
 * Both rings are rounded rectangles on the same envelope as the rear walls (shell-shape.ts), so the
 * roof reads as one building with them. It is made only of slim members: with the roof visible the
 * court and the bowls stay readable. The whole group is hidden by the HUD roof toggle.
 */
export function addRoof(ctx: ArchitectureContext): void {
  const { parts, shape, detail } = ctx
  const steel = parts.get('roof', 'steel')
  const lights = parts.get('roof', 'light')
  const cornerSegments = detail === 'low' ? 12 : detail === 'medium' ? 18 : 24
  const step = detail === 'high' ? 3 : detail === 'medium' ? 4.5 : 7

  const spec = ctx.spec.curve
  const innerCurve = buildCurve({
    kind: 'rounded_rect',
    halfLengthM: spec.halfLengthM + INNER_RING_OFFSET_M,
    halfWidthM: spec.halfWidthM + INNER_RING_OFFSET_M,
    cornerRadiusM: INNER_RING_RADIUS_M,
    samples: 1024,
  })
  const params = loftParams(shape.curve, cornerSegments, step)
  const outer = new ParamRing(shape.curve, params)
  const inner = new ParamRing(innerCurve, params)
  const n = outer.count
  const outerAt = (i: number): Vec3 => {
    const f = outer.frame(i, -OUTER_INSET_M)
    return [f.x, OUTER_RING_Y, f.z]
  }
  const innerAt = (i: number): Vec3 => {
    const f = inner.frame(i)
    return [f.x, INNER_RING_Y, f.z]
  }
  const mix = (a: Vec3, b: Vec3, k: number): Vec3 => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ]

  // Rings as chains of level beams.
  for (let i = 0; i + 1 < n; i++) {
    beam(steel, outerAt(i), outerAt(i + 1), 0.42)
    beam(steel, innerAt(i), innerAt(i + 1), 0.3)
  }

  // Radial trusses between matching points of the two rings (at the coarser corner/step spacing).
  const trussStep = detail === 'high' ? 7.5 : detail === 'medium' ? 10 : 14
  const trussParams = loftParams(
    shape.curve,
    Math.max(4, Math.round(cornerSegments / 4)),
    trussStep,
  )
  const trussOuter = new ParamRing(shape.curve, trussParams)
  const trussInner = new ParamRing(innerCurve, trussParams)
  for (let i = 0; i + 1 < trussOuter.count; i++) {
    const o = trussOuter.frame(i, -OUTER_INSET_M)
    const q = trussInner.frame(i)
    truss(steel, [o.x, OUTER_RING_Y, o.z], [q.x, INNER_RING_Y, q.z])
  }

  // Masts from the top of the rear wall to the outer ring.
  const masts = detail === 'low' ? 8 : 16
  const mastFrames = pointsAlongRing(shape.curve, 0, shape.curve.length / masts, 0.25)
  for (const f of mastFrames) {
    ribbon(steel, f, [0.6, shape.heightAt(f.x)], [-OUTER_INSET_M, OUTER_RING_Y], 0.7)
  }

  addPanelFrames(ctx, OUTER_RING_Y + 0.9)

  // Lighting catwalk 40% of the way from the outer to the inner ring, with warm-white fixtures.
  const catwalk = (i: number): Vec3 => {
    const p = mix(outerAt(i), innerAt(i), 0.4)
    return [p[0], p[1] - 1.2, p[2]]
  }
  for (let i = 0; i + 1 < n; i++) beam(steel, catwalk(i), catwalk(i + 1), 0.2, 0.06)
  for (let i = 0; i + 1 < n; i++) {
    const a = catwalk(i)
    const b = catwalk(i + 1)
    const dx = b[0] - a[0]
    const dz = b[2] - a[2]
    // Align the fixture's long axis (local x) with the chord.
    const yaw = Math.atan2(-dz, dx)
    lights.box((a[0] + b[0]) / 2, a[1] - 0.35, (a[2] + b[2]) / 2, 0.32, 0.13, 0.22, yaw)
  }

  // Floodlight banks on the outer ring.
  const banks = detail === 'low' ? 6 : 12
  for (const f of pointsAlongRing(
    shape.curve,
    -OUTER_INSET_M - 0.9,
    shape.curve.length / banks,
    0.5,
  )) {
    lights.box(f.x, OUTER_RING_Y - 0.6, f.z, 1.9, 0.9, 0.14, yawOfNormal(f))
  }
}

/** A level box beam between two points (chords of a ring). */
function beam(b: MeshBuilder, a: Vec3, c: Vec3, half: number, halfHeight = half): void {
  const dx = c[0] - a[0]
  const dz = c[2] - a[2]
  const len = Math.hypot(dx, dz)
  if (len < 1e-6) return
  b.box(
    (a[0] + c[0]) / 2,
    (a[1] + c[1]) / 2,
    (a[2] + c[2]) / 2,
    half,
    halfHeight,
    len / 2 + half * 0.5,
    Math.atan2(dx, dz),
  )
}

/** One truss: a vertical web (side view) between two points plus a flat top flange. */
function truss(b: MeshBuilder, from: Vec3, to: Vec3): void {
  const h = 0.32
  b.quad(
    [from[0], from[1] - h, from[2]],
    [from[0], from[1] + h, from[2]],
    [to[0], to[1] + h, to[2]],
    [to[0], to[1] - h, to[2]],
  )
  const dx = to[0] - from[0]
  const dz = to[2] - from[2]
  const len = Math.hypot(dx, dz) || 1
  const px = (-dz / len) * 0.2
  const pz = (dx / len) * 0.2
  b.quad(
    [from[0] - px, from[1] + h, from[2] - pz],
    [from[0] + px, from[1] + h, from[2] + pz],
    [to[0] + px, to[1] + h, to[2] + pz],
    [to[0] - px, to[1] + h, to[2] - pz],
  )
}

/** Two parked retractable-panel frames over the ends of the venue, plus their tracks. */
function addPanelFrames(ctx: ArchitectureContext, y: number): void {
  const steel = ctx.parts.get('roof', 'steel')
  const innerHalfX = ctx.spec.curve.halfLengthM + INNER_RING_OFFSET_M
  const outerHalfX = ctx.shape.halfX - OUTER_INSET_M - 0.5
  const halfZ = 13
  const t = 0.3
  for (const side of [-1, 1]) {
    const x0 = Math.min(side * (innerHalfX + 2), side * outerHalfX)
    const x1 = Math.max(side * (innerHalfX + 2), side * outerHalfX)
    const cx = (x0 + x1) / 2
    const hx = (x1 - x0) / 2
    steel.box(cx, y, -halfZ, hx, t, t)
    steel.box(cx, y, halfZ, hx, t, t)
    steel.box(x0, y, 0, t, t, halfZ)
    steel.box(x1, y, 0, t, t, halfZ)
    for (let i = 1; i < 4; i++) steel.box(x0 + ((x1 - x0) * i) / 4, y, 0, t * 0.6, t * 0.6, halfZ)
  }
  for (const z of [-halfZ, halfZ]) steel.box(0, y - 0.5, z, outerHalfX, 0.12, 0.18)
}
