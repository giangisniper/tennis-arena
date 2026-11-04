import { frameAtU } from '../ring'
import { courtDeckHeight } from '../tiers'
import { addPanel, pad } from './ads'
import type { ArchitectureContext } from './parts'

/**
 * COURT SURROUND (candidate): the architecture immediately round the playing area, as one system.
 *
 *   A. a structural wall on the apron boundary: dark navy/charcoal, tall behind both baselines and
 *      easing down through the corners to a low barrier along both sidelines;
 *   B. large modular backdrop panels (neutral placeholders) integrated into the wall behind the
 *      baselines, in two rows;
 *   C. the existing lower courtside LED modules (same 53 ids) along the foot of the wall.
 *
 * The wall stands entirely OUTSIDE the apron (on the reference curve), so the court, its markings
 * and the full run-off are untouched, and it stays clear of the first row of chairs. It does not
 * change any seat position. A solid wall necessarily hides the court from seats directly behind the
 * baselines; `blockedSeats` in docs/stadium-3d.md measures exactly how many.
 */
/** Wall top behind the baselines, above the apron deck, metres. */
export const SURROUND_END_HEIGHT_M = 3.55
/** Wall top along the sidelines: level with the LED modules' top rail, so it never rises above the current barrier's sightline. */
export const SURROUND_SIDE_HEIGHT_M = 1.0
/** The wall occupies offsets [FRONT, BACK] outward from the apron boundary. */
export const SURROUND_FRONT_M = 0.06
export const SURROUND_BACK_M = 0.46
/** Backdrop panel rows (heights above the deck) and the module width along the flat end. */
export const BACKDROP_ROWS: readonly (readonly [number, number])[] = [
  [1.12, 2.22],
  [2.32, 3.42],
]
export const BACKDROP_MODULE_WIDTH_M = 3.4

const smoothstep = (t: number): number => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/**
 * Wall height above the deck at plan position x. Full height along the flat ends (|x| = half length),
 * easing to the sideline height across the corner, i.e. between |x| = halfLength - 3.5 (where the
 * flat sidelines end in both bowl shapes) and |x| = halfLength.
 */
export function surroundHeightAt(x: number, halfLength: number): number {
  const e = smoothstep((Math.abs(x) - (halfLength - 3.5)) / 3.5)
  return SURROUND_SIDE_HEIGHT_M + (SURROUND_END_HEIGHT_M - SURROUND_SIDE_HEIGHT_M) * e
}

export function addCourtSurround(ctx: ArchitectureContext): void {
  if (ctx.courtSurround !== 'candidate') return
  addWall(ctx)
  addBackdropPanels(ctx)
}

function addWall(ctx: ArchitectureContext): void {
  const { parts, ring, spec } = ctx
  const deck = courtDeckHeight(spec)
  const hx = spec.curve.halfLengthM
  const front = ring.points(SURROUND_FRONT_M)
  const back = ring.points(SURROUND_BACK_M)
  const lip = ring.points(SURROUND_FRONT_M - 0.035)
  const wall = parts.get('court', 'surroundWall')
  const trim = parts.get('court', 'surroundTrim')
  const top = (i: number): number => deck + surroundHeightAt(front.x[i]!, hx)

  for (let i = 0; i + 1 < ring.us.length; i++) {
    const t0 = top(i)
    const t1 = top(i + 1)
    // Court-facing face.
    wall.quad(
      [front.x[i]!, deck, front.z[i]!],
      [front.x[i + 1]!, deck, front.z[i + 1]!],
      [front.x[i + 1]!, t1, front.z[i + 1]!],
      [front.x[i]!, t0, front.z[i]!],
    )
    // Back face (seen from the stands).
    wall.quad(
      [back.x[i]!, deck, back.z[i]!],
      [back.x[i + 1]!, deck, back.z[i + 1]!],
      [back.x[i + 1]!, t1, back.z[i + 1]!],
      [back.x[i]!, t0, back.z[i]!],
    )
    // Top coping, a little wider than the wall, with a slim lip on the court side.
    trim.quad(
      [lip.x[i]!, t0 + 0.05, lip.z[i]!],
      [lip.x[i + 1]!, t1 + 0.05, lip.z[i + 1]!],
      [back.x[i + 1]!, t1 + 0.05, back.z[i + 1]!],
      [back.x[i]!, t0 + 0.05, back.z[i]!],
    )
    trim.quad(
      [lip.x[i]!, t0 - 0.1, lip.z[i]!],
      [lip.x[i + 1]!, t1 - 0.1, lip.z[i + 1]!],
      [lip.x[i + 1]!, t1 + 0.05, lip.z[i + 1]!],
      [lip.x[i]!, t0 + 0.05, lip.z[i]!],
    )
  }
}

/** Large modular backdrop panels on the flat ends (behind the baselines), in two rows. */
function addBackdropPanels(ctx: ArchitectureContext): void {
  const { curve, spec, venue } = ctx
  const deck = courtDeckHeight(spec)
  const offset = 0.045
  const gap = 0.07
  const stands = ['E', 'W'] as const
  for (const stand of stands) {
    const landmark = curve.landmarks.find((l) => l.stand === stand)
    if (!landmark) continue
    const a = frameAtU(curve, landmark.u0, offset)
    const b = frameAtU(curve, landmark.u1, offset)
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const count = Math.max(1, Math.round(length / BACKDROP_MODULE_WIDTH_M))
    const ux = (b.x - a.x) / length
    const uz = (b.z - a.z) / length
    // The face looks inward toward the court.
    const facing = { nx: -a.nx, nz: -a.nz }
    BACKDROP_ROWS.forEach(([y0, y1], row) => {
      for (let k = 0; k < count; k++) {
        const s0 = (length * k) / count + gap / 2
        const s1 = (length * (k + 1)) / count - gap / 2
        addPanel(
          ctx,
          'court',
          'adBackdropFace',
          { x: a.x + ux * s0, z: a.z + uz * s0 },
          { x: a.x + ux * s1, z: a.z + uz * s1 },
          deck + y0,
          deck + y1,
          {
            id: `${venue.code}-AD-BACKDROP-${stand}-R${row + 1}-${pad(k + 1, 2)}`,
            venueCode: venue.code,
            kind: 'led_board',
          },
          facing,
          true,
        )
      }
    })
  }
}
