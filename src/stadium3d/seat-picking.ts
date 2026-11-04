/**
 * Seat picking by ray, without Three.js and without per-instance raycasting.
 *
 * The scene has ~11.6k seats in ~150 instanced meshes. Raycasting every instance of every mesh
 * would test hundreds of thousands of triangles per pointer move. Instead the ray is tested against
 * one small sphere per seat (11.6k cheap tests, well under a millisecond), directly on the layout's
 * positions. The result is a SEAT INDEX of the current layout, which the caller maps to the stable
 * seat code; render (chunk, instance) ids never take part in identity.
 *
 * Whether the seat is hidden behind architecture is decided by the caller with one raycast against
 * the few architecture meshes (see `isOccluded`).
 */
export interface PickOptions {
  /** Sphere radius around the seat, metres. */
  readonly radiusM?: number
  /**
   * Extra radius per metre of distance (radians), so far-away seats that are sub-pixel remain
   * hoverable. About 3 px of tolerance: angularTolerance = 3 * (vertical fov / viewport height).
   */
  readonly angularTolerance?: number
  readonly maxDistanceM?: number
}

export interface SeatHit {
  readonly index: number
  /** Distance along the ray to the closest approach, metres. */
  readonly distance: number
}

export const DEFAULT_PICK_RADIUS_M = 0.3

/**
 * Closest seat to the ray among those whose (distance-scaled) sphere it passes through. "Closest"
 * is the smallest normalised miss distance, so with overlapping spheres the one under the cursor
 * wins, not merely the nearest to the camera.
 *
 * `dir` must be a unit vector.
 */
export function pickSeatByRay(
  centres: Float32Array,
  origin: readonly [number, number, number],
  dir: readonly [number, number, number],
  options: PickOptions = {},
): SeatHit | null {
  const radius = options.radiusM ?? DEFAULT_PICK_RADIUS_M
  const tolerance = options.angularTolerance ?? 0
  const maxDistance = options.maxDistanceM ?? Infinity
  const [ox, oy, oz] = origin
  const [dx, dy, dz] = dir
  const n = centres.length / 3

  let best = -1
  let bestScore = Infinity
  let bestT = 0
  for (let i = 0; i < n; i++) {
    const wx = centres[i * 3]! - ox
    const wy = centres[i * 3 + 1]! - oy
    const wz = centres[i * 3 + 2]! - oz
    const t = wx * dx + wy * dy + wz * dz
    if (t <= 0 || t > maxDistance) continue
    const miss2 = wx * wx + wy * wy + wz * wz - t * t
    const r = radius + t * tolerance
    const r2 = r * r
    if (miss2 > r2) continue
    const score = miss2 / r2
    if (score < bestScore || (score === bestScore && t < bestT)) {
      best = i
      bestScore = score
      bestT = t
    }
  }
  return best < 0 ? null : { index: best, distance: bestT }
}

/**
 * A seat is occluded when architecture is hit clearly in front of it. `margin` absorbs the tread
 * the seat stands on and the chair's own depth, so a seat is never "hidden" by its own floor.
 */
export function isOccluded(
  seatDistance: number,
  architectureDistance: number | null,
  marginM = 0.6,
): boolean {
  return architectureDistance !== null && architectureDistance < seatDistance - marginM
}
