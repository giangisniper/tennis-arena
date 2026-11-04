/**
 * Seat transforms and their fixed-point quantization.
 *
 * Coordinate system (full description in docs/venue-data-model.md):
 *  - metres, right-handed, +Y up, origin at the centre of the court on the court surface (y = 0);
 *  - the court's long axis (23.77 m, baseline to baseline) runs along X, its short axis (10.97 m
 *    doubles width) along Z; north is -Z, east is +X;
 *  - a seat's model faces its local +Z axis (the glTF front); `yaw` rotates it about +Y so that it
 *    faces the world direction (sin yaw, 0, cos yaw), i.e. Three.js `rotation.y = yaw`;
 *  - `pitch` is the rake angle of the terrace under the seat (rise away from the court).
 *
 * The layout stores positions in integer millimetres and angles in 1/65536 of a turn, so a layout
 * is byte-for-byte reproducible and cannot carry floating-point noise.
 */
export interface SeatTransform {
  /** Seat cushion centre, metres. */
  readonly x: number
  readonly y: number
  readonly z: number
  /** Radians in [0, 2π). */
  readonly yaw: number
  /** Radians, signed, small. */
  readonly pitch: number
}

export const MM_PER_METRE = 1000
export const ANGLE_UNITS_PER_TURN = 65536
const TAU = Math.PI * 2

export function metresToMm(metres: number): number {
  const mm = Math.round(metres * MM_PER_METRE)
  return mm === 0 ? 0 : mm // normalise -0 so equal values are always identical
}

export function mmToMetres(mm: number): number {
  return mm / MM_PER_METRE
}

/** Unsigned angle units in [0, 65535]. */
export function radiansToAngleUnits(radians: number): number {
  const units = Math.round((radians / TAU) * ANGLE_UNITS_PER_TURN)
  return ((units % ANGLE_UNITS_PER_TURN) + ANGLE_UNITS_PER_TURN) % ANGLE_UNITS_PER_TURN
}

/** Signed angle units in [-32768, 32767] (covers ±180°). */
export function radiansToSignedAngleUnits(radians: number): number {
  const unsigned = radiansToAngleUnits(radians)
  return unsigned >= 32768 ? unsigned - ANGLE_UNITS_PER_TURN : unsigned
}

export function angleUnitsToRadians(units: number): number {
  return (units / ANGLE_UNITS_PER_TURN) * TAU
}

/** World-space direction (x, z) the seat faces for a given yaw. */
export function seatForward(yaw: number): { readonly x: number; readonly z: number } {
  return { x: Math.sin(yaw), z: Math.cos(yaw) }
}
