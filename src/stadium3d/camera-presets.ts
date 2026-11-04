/**
 * Camera presets and limits (pure maths, no Three.js). Venue space: metres, +Y up, origin at the
 * court centre; north is -Z, so a top-down view with the camera slightly south keeps north up.
 */
export type CameraPresetName = 'threeQuarter' | 'overview' | 'top' | 'court'

export type Vec3 = readonly [number, number, number]

export interface CameraPose {
  readonly position: Vec3
  readonly target: Vec3
}

export const CAMERA_FOV_DEG = 38

/** The default and "Reset view" pose. */
export const DEFAULT_PRESET: CameraPresetName = 'threeQuarter'

export const CAMERA_LIMITS = {
  minDistance: 9,
  maxDistance: 250,
  /** Just above the horizon, so the camera never goes under the ground plane. */
  maxPolarAngle: (82 * Math.PI) / 180,
  minPolarAngle: 0,
  /** The orbit target is kept inside this box (pan limits). */
  targetMin: [-48, 0, -40] as Vec3,
  targetMax: [48, 24, 40] as Vec3,
  /** The camera is never lower than this, so it cannot sink into the court or terraces. */
  minCameraY: 2.2,
} as const

/** Radius of a sphere that holds the whole arena (shell and roof) for framing. */
const ARENA_RADIUS_M = 66

/** Distance at which a sphere of `radius` fits the narrower of the vertical and horizontal fov. */
export function fitDistance(
  radius: number,
  aspect: number,
  fovDeg: number = CAMERA_FOV_DEG,
): number {
  const v = (fovDeg * Math.PI) / 180
  const h = 2 * Math.atan(Math.tan(v / 2) * aspect)
  return radius / Math.sin(Math.min(v, h) / 2)
}

function along(direction: Vec3, distance: number, target: Vec3): Vec3 {
  const len = Math.hypot(direction[0], direction[1], direction[2])
  return [
    target[0] + (direction[0] / len) * distance,
    target[1] + (direction[1] / len) * distance,
    target[2] + (direction[2] / len) * distance,
  ]
}

const clampDistance = (d: number): number =>
  Math.min(CAMERA_LIMITS.maxDistance - 5, Math.max(CAMERA_LIMITS.minDistance, d))

export function cameraPose(name: CameraPresetName, aspect: number): CameraPose {
  const safeAspect = Math.max(0.3, aspect)
  switch (name) {
    case 'overview': {
      const target: Vec3 = [0, 6, 0]
      return {
        target,
        position: along(
          [0, 1.05, 0.95],
          clampDistance(fitDistance(ARENA_RADIUS_M * 0.92, safeAspect)),
          target,
        ),
      }
    }
    case 'top': {
      const target: Vec3 = [0, 0, 0]
      return {
        target,
        position: along(
          [0, 1, 0.012],
          clampDistance(fitDistance(ARENA_RADIUS_M * 0.98, safeAspect)),
          target,
        ),
      }
    }
    case 'court': {
      const target: Vec3 = [0, 0.5, 0]
      return {
        target,
        position: along([-0.55, 0.62, 0.95], clampDistance(fitDistance(21, safeAspect)), target),
      }
    }
    case 'threeQuarter':
    default: {
      const target: Vec3 = [0, 4, 0]
      return {
        target,
        position: along(
          [-0.62, 0.62, 0.82],
          clampDistance(fitDistance(ARENA_RADIUS_M * 0.86, safeAspect)),
          target,
        ),
      }
    }
  }
}

export const CAMERA_PRESET_LABELS: Readonly<Record<CameraPresetName, string>> = {
  threeQuarter: 'Three-quarter',
  overview: 'Overview',
  top: 'Top-down',
  court: 'Court',
}
