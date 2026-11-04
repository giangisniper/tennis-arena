import { pointsAlongRing, sweepRing, yawOfNormal } from '../ring'
import { courtDeckHeight } from '../tiers'
import type { Vec3 } from '../mesh-builder'
import { PILASTER_SPACING_M } from './shell'
import type { ArchGroup, ArchitectureContext, MaterialKey } from './parts'

/**
 * Advertising surfaces built into the architecture, empty and ready for sponsors.
 *
 * Every surface is an independent rectangular panel with a stable id, real-world size, position,
 * facing and its own 0..1 texture coordinates, registered in `ArchitectureContext.ads` (and so in
 * `StadiumScene.adSurfaces`). Today they are neutral blank panels with a generic placeholder
 * material: no logo, brand name or artwork. To show a sponsor later, give a surface's mesh a
 * texture (or an atlas and remap its UVs with `vertexStart`); geometry and ids stay as they are.
 * The record shape matches `AdPlacement` in src/domain/partners/sponsor-inventory.ts.
 */
export type AdSurfaceKind = 'courtside_board' | 'led_board'

export interface AdSurface {
  /** Stable id, e.g. "AAS-AD-LED-007" or "AAS-AD-REAR-E-R1-03". Order is deterministic. */
  readonly id: string
  readonly venueCode: string
  readonly kind: AdSurfaceKind
  readonly widthM: number
  readonly heightM: number
  /** Centre of the face, venue coordinates (metres). */
  readonly centre: Vec3
  /** Yaw of the direction the face looks toward (Three.js: world direction (sin yaw, 0, cos yaw)). */
  readonly facingYaw: number
  /** Mesh holding the face quad, "group:material", and the index of its first vertex (6 per quad). */
  readonly mesh: string
  readonly vertexStart: number
}

/** Courtside LED band: low, continuous around the playing area, in modules of about this width. */
export const LED_MODULE_WIDTH_M = 2.4
export const LED_BAND_HEIGHT_M = 0.9
/** Rear billboards: wide panels between the pilasters of the rear wall. */
export const BILLBOARD_HEIGHT_M = 3.4
const BILLBOARD_ROW_GAP_M = 0.8
/** Clear height above the last row's deck so billboards never sit in the sightline of the top row. */
const BILLBOARD_MIN_ABOVE_DECK_M = 2.5
const PILASTER_CLEAR_M = 1.5

const MESH_LED = 'court:adLedFace'
const MESH_BOARD = 'shell:adBillboardFace'

/** Registers one panel: the face quad (with UVs) and, optionally, bezel bars around it. */
function addPanel(
  ctx: ArchitectureContext,
  group: ArchGroup,
  material: MaterialKey,
  left: { x: number; z: number },
  right: { x: number; z: number },
  y0: number,
  y1: number,
  meta: Omit<AdSurface, 'centre' | 'facingYaw' | 'mesh' | 'vertexStart' | 'widthM' | 'heightM'>,
  facing: { nx: number; nz: number },
  bezel: boolean,
): void {
  const face = ctx.parts.get(group, material)
  const vertexStart = face.vertexCount
  face.uvQuad(
    [left.x, y0, left.z],
    [right.x, y0, right.z],
    [right.x, y1, right.z],
    [left.x, y1, left.z],
  )
  const widthM = Math.hypot(right.x - left.x, right.z - left.z)
  const heightM = y1 - y0
  const cx = (left.x + right.x) / 2
  const cz = (left.z + right.z) / 2
  if (bezel) {
    // Thin frame bars around the face, in the panel's own plane.
    const frame = ctx.parts.get(group, 'adFrame')
    const yaw = Math.atan2(-(right.z - left.z), right.x - left.x)
    const bar = 0.09
    frame.box(cx, y1 + bar / 2, cz, widthM / 2 + bar, bar / 2, 0.07, yaw, { bottom: false })
    frame.box(cx, y0 - bar / 2, cz, widthM / 2 + bar, bar / 2, 0.07, yaw, { bottom: false })
    for (const side of [left, right]) {
      frame.box(side.x, (y0 + y1) / 2, side.z, bar / 2, heightM / 2, 0.07, yaw, { bottom: false })
    }
  }
  ctx.ads.push({
    ...meta,
    widthM,
    heightM,
    centre: [cx, (y0 + y1) / 2, cz],
    facingYaw: Math.atan2(facing.nx, facing.nz),
    mesh: group === 'court' ? MESH_LED : MESH_BOARD,
    vertexStart,
  })
}

const pad = (n: number, width: number): string => String(n).padStart(width, '0')

/**
 * Courtside LED band: independent modules in a continuous perimeter directly round the playing
 * area (behind both baselines and beside both sidelines), facing the court. Each module is a
 * separate addressable face with dark seams between modules and continuous top and bottom rails,
 * so the band reads as a row of advertising boards rather than a decorative strip.
 */
function addLedBand(ctx: ArchitectureContext): void {
  const base = courtDeckHeight(ctx.spec) + 0.06
  const offset = 0.045
  const frames = pointsAlongRing(ctx.curve, offset, LED_MODULE_WIDTH_M)
  const gap = 0.035
  const rails = ctx.parts.get('court', 'adFrame')
  // Continuous rails above and below the modules, and a seam between neighbouring modules.
  sweepRing(rails, ctx.ring, [
    [0.035, base + LED_BAND_HEIGHT_M],
    [0.035, base + LED_BAND_HEIGHT_M + 0.07],
    [0.19, base + LED_BAND_HEIGHT_M + 0.07],
  ])
  sweepRing(rails, ctx.ring, [
    [0.035, base - 0.06],
    [0.035, base + 0.02],
  ])
  frames.forEach((a, i) => {
    const b = frames[(i + 1) % frames.length]!
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len = Math.hypot(dx, dz) || 1
    const left = { x: a.x + (dx / len) * gap, z: a.z + (dz / len) * gap }
    const right = { x: b.x - (dx / len) * gap, z: b.z - (dz / len) * gap }
    // The face looks inward (toward the court): opposite the outward ring normal.
    const mid = { nx: -(a.nx + b.nx) / 2, nz: -(a.nz + b.nz) / 2 }
    addPanel(
      ctx,
      'court',
      'adLedFace',
      left,
      right,
      base,
      base + LED_BAND_HEIGHT_M,
      {
        id: `${ctx.venue.code}-AD-LED-${pad(i + 1, 3)}`,
        venueCode: ctx.venue.code,
        kind: 'courtside_board',
      },
      mid,
      false,
    )
    rails.box(
      a.x,
      base + LED_BAND_HEIGHT_M / 2,
      a.z,
      0.04,
      LED_BAND_HEIGHT_M / 2,
      0.05,
      yawOfNormal(a),
      {
        bottom: false,
      },
    )
  })
}

const SIDE_OF = (nx: number, nz: number): string =>
  Math.abs(nx) > Math.abs(nz) ? (nx > 0 ? 'E' : 'W') : nz > 0 ? 'S' : 'N'

/**
 * Billboards on the rear wall: between consecutive pilasters on the straight stretches, in as many
 * rows as the wall height allows (three behind the end stands, one along the long sides).
 */
function addRearBillboards(ctx: ArchitectureContext): void {
  const { shape, tiers } = ctx
  const last = tiers[tiers.length - 1]
  if (!last) return
  const deckY = last.floorLast
  const frames = pointsAlongRing(shape.curve, 0, PILASTER_SPACING_M, 0.5)
  const counters = new Map<string, number>()
  frames.forEach((a, i) => {
    const b = frames[(i + 1) % frames.length]!
    // Only planar bays: both pilasters on the same straight wall.
    if (a.nx * b.nx + a.nz * b.nz < 0.9995) return
    const top = shape.heightAt(a.x)
    const available = top - 2.5 - (deckY + BILLBOARD_MIN_ABOVE_DECK_M)
    const rows = Math.floor(
      (available + BILLBOARD_ROW_GAP_M) / (BILLBOARD_HEIGHT_M + BILLBOARD_ROW_GAP_M),
    )
    if (rows < 1) return
    const dx = b.x - a.x
    const dz = b.z - a.z
    const len = Math.hypot(dx, dz)
    const ux = dx / len
    const uz = dz / len
    const half = Math.max(0, len / 2 - PILASTER_CLEAR_M / 2)
    const mx = (a.x + b.x) / 2 - 0.12 * a.nx
    const mz = (a.z + b.z) / 2 - 0.12 * a.nz
    const side = SIDE_OF(a.nx, a.nz)
    const n = (counters.get(side) ?? 0) + 1
    counters.set(side, n)
    // The face looks inward (toward the stands). Seen from inside, ring travel runs left to right
    // for a clockwise ring; faces are ordered the same way.
    const left = { x: mx - ux * half, z: mz - uz * half }
    const right = { x: mx + ux * half, z: mz + uz * half }
    for (let row = 0; row < rows; row++) {
      const y1 = top - 2.5 - row * (BILLBOARD_HEIGHT_M + BILLBOARD_ROW_GAP_M)
      addPanel(
        ctx,
        'shell',
        'adBillboardFace',
        // Inward-looking viewer: left/right swap relative to the outward direction.
        left,
        right,
        y1 - BILLBOARD_HEIGHT_M,
        y1,
        {
          id: `${ctx.venue.code}-AD-REAR-${side}-R${row + 1}-${pad(n, 2)}`,
          venueCode: ctx.venue.code,
          kind: 'led_board',
        },
        { nx: -a.nx, nz: -a.nz },
        true,
      )
    }
  })
}

export function addAdSurfaces(ctx: ArchitectureContext): void {
  addLedBand(ctx)
  addRearBillboards(ctx)
}
