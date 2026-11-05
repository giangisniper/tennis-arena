import type { CameraPresetName } from '../camera-presets'
import type { ColorMode } from '../palette'
import type { QualityPreset } from '../quality'
import type { SeatCategory } from '../seat-colors'
import type { StadiumSceneData, StadiumSceneStats } from '../stadium-scene'

export type ViewportFailure = 'unsupported' | 'context-lost' | 'error'

/** Imperative controls for the HUD (buttons that move the camera). */
export interface StadiumViewportHandle {
  setPreset(name: CameraPresetName): void
  /** Dolly by a factor: 0.8 moves closer, 1.25 moves away. */
  zoomBy(factor: number): void
  /** Orbit around the target by an azimuth angle in radians. */
  orbitBy(azimuthRad: number): void
  /** Frame a seat (by layout index) and keep the orbit target on it. */
  focusSeat(index: number): void
  /** Instant exact camera pose (subject to the camera limits); for repeatable views. */
  setPose(
    position: readonly [number, number, number],
    target: readonly [number, number, number],
  ): void
  /** Renderer counters for diagnostics and benchmarks. */
  diagnostics(): ViewportDiagnostics
}

export interface ViewportDiagnostics {
  /** Number of frames the renderer has drawn so far (renderer.info.render.frame). */
  readonly frame: number
  readonly drawCalls: number
  readonly triangles: number
  readonly geometries: number
  readonly textures: number
  readonly programs: number
  readonly pixelRatio: number
  readonly canvasWidth: number
  readonly canvasHeight: number
  readonly scene: StadiumSceneStats
  /** Seat triangles drawn right now (after level-of-detail), not the worst case. */
  readonly liveSeatTriangles: number
  readonly camera: {
    readonly position: readonly [number, number, number]
    readonly target: readonly [number, number, number]
    readonly distance: number
  } | null
}

export interface StadiumViewportProps {
  readonly data: StadiumSceneData
  readonly quality: QualityPreset
  readonly mode: ColorMode
  readonly isolate: SeatCategory | null
  readonly roofVisible: boolean
  /** Selected seat (layout index) or -1. */
  readonly selectedSeat: number
  /** Called with the picked seat index, or -1 when empty space is clicked. */
  readonly onSelectSeat: (index: number) => void
  /** Text for the hover tooltip of a seat index. */
  readonly describeHover: (index: number) => string
  readonly onReady?: () => void
  readonly onFailure?: (reason: ViewportFailure) => void
  readonly ref?: React.Ref<StadiumViewportHandle>
}
