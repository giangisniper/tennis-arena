/**
 * Quality presets. Seats are the cost: ~11.6k chairs, so the chair's triangle count is the main
 * lever, followed by device pixel ratio, shadows and antialiasing.
 *
 * Default is "balanced". "high" is an opt-in for desktops, "low" is chosen automatically on small
 * touch devices. Nothing here depends on measuring the GPU; the user can always change it.
 */
export type QualityName = 'high' | 'balanced' | 'low'
export type SeatDetail = 'high' | 'medium' | 'low'

export interface QualityPreset {
  readonly name: QualityName
  readonly label: string
  /** Upper bound of the device pixel ratio while idle. */
  readonly dprMax: number
  /** Multiplier applied to the pixel ratio while the camera is moving. */
  readonly interactionScale: number
  readonly shadows: boolean
  readonly shadowMapSize: number
  readonly seatDetail: SeatDetail
  /** Seat chunks nearer than this (metres from the camera) draw the full chair; others a simple wedge. */
  readonly lodNearDistance: number
  readonly architectureDetail: SeatDetail
  readonly antialias: boolean
  readonly maxInstancesPerChunk: number
}

export const QUALITY_PRESETS: Readonly<Record<QualityName, QualityPreset>> = {
  high: {
    name: 'high',
    label: 'High',
    dprMax: 2,
    interactionScale: 0.75,
    shadows: true,
    shadowMapSize: 2048,
    seatDetail: 'high',
    lodNearDistance: 85,
    architectureDetail: 'high',
    antialias: true,
    maxInstancesPerChunk: 512,
  },
  balanced: {
    name: 'balanced',
    label: 'Balanced',
    dprMax: 1.5,
    interactionScale: 0.75,
    shadows: false,
    shadowMapSize: 1024,
    seatDetail: 'medium',
    lodNearDistance: 55,
    architectureDetail: 'medium',
    antialias: true,
    maxInstancesPerChunk: 512,
  },
  low: {
    name: 'low',
    label: 'Low',
    dprMax: 1,
    interactionScale: 0.6,
    shadows: false,
    shadowMapSize: 512,
    seatDetail: 'low',
    lodNearDistance: 38,
    architectureDetail: 'low',
    antialias: false,
    maxInstancesPerChunk: 512,
  },
}

export const QUALITY_ORDER: readonly QualityName[] = ['high', 'balanced', 'low']

export function isQualityName(value: unknown): value is QualityName {
  return value === 'high' || value === 'balanced' || value === 'low'
}

/** Initial preset: "low" on small touch screens, otherwise "balanced". */
export function defaultQuality(env: {
  readonly coarsePointer: boolean
  readonly viewportWidth: number
}): QualityName {
  return env.coarsePointer && env.viewportWidth < 820 ? 'low' : 'balanced'
}
