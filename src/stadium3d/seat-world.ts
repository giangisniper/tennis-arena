import { angleUnitsToRadians, mmToMetres } from '@/domain/seats/transform'
import type { SeatLayoutBody } from '@/domain/seats/layout'

/**
 * World-space data derived from the M1 seat transforms, in layout index order.
 *
 * Coordinates follow docs/venue-data-model.md: metres, +Y up, origin at the court centre, a seat
 * model faces its local +Z and `yaw` rotates it about +Y (Three.js `rotation.y = yaw`), so the
 * model matrix below is exactly the Three.js matrix of that rotation plus the position.
 *
 * The chair is drawn LEVEL on its tread; the layout's `pitch` is the rake of the terrace and is
 * used by the bowl geometry, not to tilt individual chairs.
 */
export interface SeatWorld {
  readonly seatCount: number
  /** 4x4 column-major matrix per seat (16 floats), ready to be an InstancedBufferAttribute. */
  readonly matrices: Float32Array
  /** A point inside each chair (seat + back), for picking; 3 floats per seat. */
  readonly pickCentres: Float32Array
  /** Seat cushion centre in metres; 3 floats per seat. */
  readonly positions: Float32Array
}

/** Height of the cushion above the tread it stands on, metres. The bowl geometry uses the same. */
export const SEAT_CUSHION_HEIGHT_M = 0.4

export function buildSeatWorld(
  layout: Pick<SeatLayoutBody, 'seatCount' | 'positionsMm' | 'yaw'>,
): SeatWorld {
  const n = layout.seatCount
  const matrices = new Float32Array(n * 16)
  const pickCentres = new Float32Array(n * 3)
  const positions = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const x = mmToMetres(layout.positionsMm[i * 3]!)
    const y = mmToMetres(layout.positionsMm[i * 3 + 1]!)
    const z = mmToMetres(layout.positionsMm[i * 3 + 2]!)
    const yaw = angleUnitsToRadians(layout.yaw[i]!)
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const m = i * 16
    // Column-major rotation about +Y followed by translation.
    matrices[m] = c
    matrices[m + 1] = 0
    matrices[m + 2] = -s
    matrices[m + 4] = 0
    matrices[m + 5] = 1
    matrices[m + 6] = 0
    matrices[m + 8] = s
    matrices[m + 9] = 0
    matrices[m + 10] = c
    matrices[m + 12] = x
    matrices[m + 13] = y
    matrices[m + 14] = z
    matrices[m + 15] = 1
    positions[i * 3] = x
    positions[i * 3 + 1] = y
    positions[i * 3 + 2] = z
    // Behind the cushion centre (away from the court) and above it: the middle of seat plus back.
    pickCentres[i * 3] = x - 0.06 * s
    pickCentres[i * 3 + 1] = y + 0.22
    pickCentres[i * 3 + 2] = z - 0.06 * c
  }
  return { seatCount: n, matrices, pickCentres, positions }
}
