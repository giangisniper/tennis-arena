import type { MeshBuilder } from '../mesh-builder'
import { frameAtU, pointsAlongRing, ribbon, sweepRect, yawOfNormal } from '../ring'
import { SHELL_HEIGHT } from './shell'
import type { ArchitectureContext } from './parts'

/**
 * Retractable-roof-inspired structure, drawn OPEN: an outer compression ring on masts, an inner
 * ring over the lower bowl, radial trusses between them, two parked panel frames at the ends of
 * the venue and a lighting catwalk with fixtures and floodlight banks.
 *
 * It is a stylised original and made only of slim members, so with the roof visible the court and
 * the bowls stay clearly readable. The whole group is hidden by the HUD roof toggle.
 */
export function addRoof(ctx: ArchitectureContext): void {
  const { parts, ring, curve, detail } = ctx
  const outerOffset = ctx.shellInner - 1.5
  const innerOffset = Math.max(8, outerOffset * 0.48)
  const outerY = SHELL_HEIGHT + 12.5
  const innerY = SHELL_HEIGHT + 9.5
  const steel = parts.get('roof', 'steel')

  sweepRect(steel, ring, outerOffset, outerY, 0.7, 0.7)
  sweepRect(steel, ring, innerOffset, innerY, 0.45, 0.45)

  // Radial trusses: a vertical web and a top flange from the outer to the inner ring.
  const trussSpacing = detail === 'high' ? 5.5 : detail === 'medium' ? 8 : 12
  for (const frame of pointsAlongRing(curve, 0, trussSpacing)) {
    truss(steel, frame, outerOffset, outerY, innerOffset, innerY)
  }

  // Masts from the top of the shell to the outer ring.
  const masts = detail === 'low' ? 8 : 16
  for (let i = 0; i < masts; i++) {
    const frame = frameAtU(curve, (i + 0.25) / masts, 0)
    ribbon(steel, frame, [ctx.shellInner + 0.6, SHELL_HEIGHT], [outerOffset, outerY], 0.7)
  }

  addPanelFrames(ctx, outerOffset, outerY + 0.9)
  addLightingRig(ctx, outerOffset, outerY, innerOffset, innerY)
}

/** One truss: vertical web (side view) plus a flat top flange. */
function truss(
  b: MeshBuilder,
  frame: { x: number; z: number; nx: number; nz: number },
  oOuter: number,
  yOuter: number,
  oInner: number,
  yInner: number,
): void {
  const h = 0.5
  // Web: a quad in the plane spanned by the outward normal and +Y.
  const p = (offset: number, y: number): [number, number, number] => [
    frame.x + offset * frame.nx,
    y,
    frame.z + offset * frame.nz,
  ]
  b.quad(p(oOuter, yOuter - h), p(oOuter, yOuter + h), p(oInner, yInner + h), p(oInner, yInner - h))
  ribbon(b, frame, [oOuter, yOuter + h], [oInner, yInner + h], 0.28)
}

/** Two parked retractable-panel frames over the ends of the venue, plus their tracks. */
function addPanelFrames(ctx: ArchitectureContext, outerOffset: number, y: number): void {
  const steel = ctx.parts.get('roof', 'steel')
  const curveX = ctx.spec.curve.kind === 'rounded_rect' ? ctx.spec.curve.halfLengthM : 20
  const start = curveX + outerOffset * 0.55
  const end = curveX + outerOffset * 0.97
  const halfZ = 13
  const t = 0.3
  for (const side of [-1, 1]) {
    const x0 = Math.min(side * start, side * end)
    const x1 = Math.max(side * start, side * end)
    const cx = (x0 + x1) / 2
    const hx = (x1 - x0) / 2
    // Outline beams.
    steel.box(cx, y, -halfZ, hx, t, t)
    steel.box(cx, y, halfZ, hx, t, t)
    steel.box(x0, y, 0, t, t, halfZ)
    steel.box(x1, y, 0, t, t, halfZ)
    // Cross members.
    for (let i = 1; i < 4; i++) steel.box(x0 + ((x1 - x0) * i) / 4, y, 0, t * 0.6, t * 0.6, halfZ)
  }
  // Tracks along the long axis.
  for (const z of [-halfZ, halfZ]) {
    steel.box(0, y - 0.5, z, curveX + outerOffset * 0.97, 0.12, 0.18)
  }
}

/** Catwalk ring with warm-white fixtures, and floodlight banks on the outer ring. */
function addLightingRig(
  ctx: ArchitectureContext,
  outerOffset: number,
  outerY: number,
  innerOffset: number,
  innerY: number,
): void {
  const { parts, ring, curve, detail } = ctx
  const catwalkOffset = innerOffset + (outerOffset - innerOffset) * 0.4
  const catwalkY = innerY + (outerY - innerY) * 0.4 - 1.2
  sweepRect(parts.get('roof', 'steel'), ring, catwalkOffset, catwalkY, 0.35, 0.06)

  const lights = parts.get('roof', 'light')
  const spacing = detail === 'high' ? 2.6 : detail === 'medium' ? 4.2 : 7
  for (const frame of pointsAlongRing(curve, catwalkOffset, spacing, 0.5)) {
    lights.box(frame.x, catwalkY - 0.35, frame.z, 0.32, 0.13, 0.22, yawOfNormal(frame))
  }

  const banks = detail === 'low' ? 6 : 12
  for (let i = 0; i < banks; i++) {
    const frame = frameAtU(curve, (i + 0.5) / banks, outerOffset - 0.9)
    lights.box(frame.x, outerY - 0.6, frame.z, 1.9, 0.9, 0.14, yawOfNormal(frame))
  }
}
