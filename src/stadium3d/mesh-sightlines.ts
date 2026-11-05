import { angleUnitsToRadians } from '@/domain/seats/transform'
import type { SeatZone } from '@/domain/seats/enums'
import type { SeatLayoutBody } from '@/domain/seats/layout'
import type { ArchPart } from './architecture'
import { SEATED_EYE_FORWARD_M, SEATED_EYE_UP_M, type CourtTarget } from './sightline-analysis'

/**
 * Independent sightline check against the BUILT architecture mesh.
 *
 * sightline-analysis.ts models the wall and rails analytically; this ray-casts every seated eye to
 * every court target against the actual triangles of the scene (terraces, risers, decks, tier
 * walls, the court wall, pilasters, box partitions and the tier handrails), so a gap, step or
 * overlap in the architecture itself would show up here. Seats' own chairs and other spectators
 * are not modelled; the net and umpire chair belong to play, not architecture.
 */
export interface MeshSightlineReport {
  readonly seats: number
  readonly triangles: number
  readonly blocked: number
  readonly blockedByZone: Readonly<Record<SeatZone, number>>
  readonly blockedByTarget: Readonly<Record<string, number>>
  /** The mesh part that first hides a target, by part key, over all blocked (seat, target) pairs. */
  readonly blockedByPart: Readonly<Record<string, number>>
  readonly blockedIndices: readonly number[]
}

const CELL = 2

function isSightOccluder(part: ArchPart): boolean {
  if (part.group === 'roof' || part.group === 'shell') return false
  if (part.material === 'courtApron' || part.material === 'courtRunoff') return false
  if (part.group === 'court' && part.material === 'structure') return false // the umpire chair: part of play
  if (part.group === 'bowl' && part.material === 'rail') return true
  return part.occluder
}

export function meshSightlines(
  layout: Pick<SeatLayoutBody, 'seatCount' | 'positionsMm' | 'yaw' | 'sections' | 'sectionIndex'>,
  parts: readonly ArchPart[],
  targets: readonly CourtTarget[],
  options: { readonly eyeUpM?: number } = {},
): MeshSightlineReport {
  const eyeUp = options.eyeUpM ?? SEATED_EYE_UP_M
  const used = parts.filter(isSightOccluder)
  const tris: number[] = []
  const triPart: number[] = []
  used.forEach((part, pi) => {
    const p = part.positions
    for (let k = 0; k + 8 < p.length; k += 9) {
      for (let c = 0; c < 9; c++) tris.push(p[k + c]!)
      triPart.push(pi)
    }
  })
  const n = triPart.length
  // Plan grid.
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (let t = 0; t < n; t++) {
    for (let v = 0; v < 3; v++) {
      const x = tris[t * 9 + v * 3]!
      const z = tris[t * 9 + v * 3 + 2]!
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minZ = Math.min(minZ, z)
      maxZ = Math.max(maxZ, z)
    }
  }
  const nx = Math.ceil((maxX - minX) / CELL) + 1
  const nz = Math.ceil((maxZ - minZ) / CELL) + 1
  const cells: number[][] = Array.from({ length: nx * nz }, () => [])
  for (let t = 0; t < n; t++) {
    let x0 = Infinity
    let x1 = -Infinity
    let z0 = Infinity
    let z1 = -Infinity
    for (let v = 0; v < 3; v++) {
      const x = tris[t * 9 + v * 3]!
      const z = tris[t * 9 + v * 3 + 2]!
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      z0 = Math.min(z0, z)
      z1 = Math.max(z1, z)
    }
    for (let ix = Math.floor((x0 - minX) / CELL); ix <= Math.floor((x1 - minX) / CELL); ix++) {
      for (let iz = Math.floor((z0 - minZ) / CELL); iz <= Math.floor((z1 - minZ) / CELL); iz++) {
        cells[ix * nz + iz]!.push(t)
      }
    }
  }

  const stamp = new Int32Array(n)
  let stampId = 0
  /** Index of the first triangle hit by the segment (ox,oy,oz)->(tx,ty,tz), or -1. */
  const cast = (ox: number, oy: number, oz: number, tx: number, ty: number, tz: number): number => {
    const dx = tx - ox
    const dy = ty - oy
    const dz = tz - oz
    stampId++
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL / 2)))
    let best = -1
    let bestT = 1 - 1e-4
    for (let s = 0; s <= steps; s++) {
      const x = ox + (dx * s) / steps
      const z = oz + (dz * s) / steps
      const ix = Math.floor((x - minX) / CELL)
      const iz = Math.floor((z - minZ) / CELL)
      if (ix < 0 || iz < 0 || ix >= nx || iz >= nz) continue
      for (const t of cells[ix * nz + iz]!) {
        if (stamp[t] === stampId) continue
        stamp[t] = stampId
        const b = t * 9
        const ax = tris[b]!
        const ay = tris[b + 1]!
        const az = tris[b + 2]!
        const e1x = tris[b + 3]! - ax
        const e1y = tris[b + 4]! - ay
        const e1z = tris[b + 5]! - az
        const e2x = tris[b + 6]! - ax
        const e2y = tris[b + 7]! - ay
        const e2z = tris[b + 8]! - az
        const px = dy * e2z - dz * e2y
        const py = dz * e2x - dx * e2z
        const pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-12) continue
        const inv = 1 / det
        const sx = ox - ax
        const sy = oy - ay
        const sz = oz - az
        const u = (sx * px + sy * py + sz * pz) * inv
        if (u < 0 || u > 1) continue
        const qx = sy * e1z - sz * e1y
        const qy = sz * e1x - sx * e1z
        const qz = sx * e1y - sy * e1x
        const v = (dx * qx + dy * qy + dz * qz) * inv
        if (v < 0 || u + v > 1) continue
        const tt = (e2x * qx + e2y * qy + e2z * qz) * inv
        if (tt > 1e-6 && tt < bestT) {
          bestT = tt
          best = t
        }
      }
    }
    return best
  }

  const blockedByZone: Record<SeatZone, number> = {
    courtside: 0,
    lower: 0,
    suite: 0,
    middle: 0,
    upper: 0,
  }
  const blockedByTarget: Record<string, number> = {}
  const blockedByPart: Record<string, number> = {}
  const blockedIndices: number[] = []
  for (let i = 0; i < layout.seatCount; i++) {
    const yaw = angleUnitsToRadians(layout.yaw[i]!)
    const ex = layout.positionsMm[i * 3]! / 1000 + Math.sin(yaw) * SEATED_EYE_FORWARD_M
    const ey = layout.positionsMm[i * 3 + 1]! / 1000 + eyeUp
    const ez = layout.positionsMm[i * 3 + 2]! / 1000 + Math.cos(yaw) * SEATED_EYE_FORWARD_M
    let blocked = false
    for (const target of targets) {
      const hit = cast(ex, ey, ez, target.x, target.y, target.z)
      if (hit < 0) continue
      blocked = true
      blockedByTarget[target.id] = (blockedByTarget[target.id] ?? 0) + 1
      const key = used[triPart[hit]!]!.key
      blockedByPart[key] = (blockedByPart[key] ?? 0) + 1
    }
    if (blocked) {
      blockedIndices.push(i)
      blockedByZone[layout.sections[layout.sectionIndex[i]!]!.zone]++
    }
  }
  return {
    seats: layout.seatCount,
    triangles: n,
    blocked: blockedIndices.length,
    blockedByZone,
    blockedByTarget,
    blockedByPart,
    blockedIndices,
  }
}
