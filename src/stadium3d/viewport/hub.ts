import type { WebGLRenderer } from 'three'
import type { StadiumScene } from '../stadium-scene'
import type { CameraController } from './camera-controller'
import type { StadiumViewportProps, ViewportDiagnostics } from './types'

const EMPTY_STATS = {
  seats: 0,
  seatChunks: 0,
  seatTriangles: 0,
  architectureMeshes: 0,
  architectureTriangles: 0,
  drawCalls: 0,
  chairTriangles: 0,
  farChairTriangles: 0,
  adPanels: 0,
} as const

/**
 * The mutable objects of one viewport (venue scene, camera controller, renderer, tooltip element
 * and the latest props), owned by a plain class so React components only call its methods. Event
 * handlers and the render loop read it; React never renders from it.
 */
export class ViewportHub {
  /** Latest props, for event handlers (never read during render). */
  props: StadiumViewportProps | null = null
  stadium: StadiumScene | null = null
  camera: CameraController | null = null
  renderer: WebGLRenderer | null = null
  tooltip: HTMLDivElement | null = null

  readonly setTooltip = (element: HTMLDivElement | null): void => {
    this.tooltip = element
  }

  update(props: StadiumViewportProps): void {
    this.props = props
  }

  attachStadium(stadium: StadiumScene | null): void {
    this.stadium = stadium
  }

  attachCamera(camera: CameraController | null): void {
    this.camera = camera
  }

  attachRenderer(renderer: WebGLRenderer | null): void {
    this.renderer = renderer
  }

  diagnostics(): ViewportDiagnostics {
    const gl = this.renderer
    return {
      frame: gl?.info.render.frame ?? 0,
      drawCalls: gl?.info.render.calls ?? 0,
      triangles: gl?.info.render.triangles ?? 0,
      geometries: gl?.info.memory.geometries ?? 0,
      textures: gl?.info.memory.textures ?? 0,
      programs: gl?.info.programs?.length ?? 0,
      pixelRatio: gl?.getPixelRatio() ?? 0,
      canvasWidth: gl?.domElement.width ?? 0,
      canvasHeight: gl?.domElement.height ?? 0,
      scene: this.stadium?.stats ?? EMPTY_STATS,
      liveSeatTriangles: this.stadium?.liveSeatTriangles ?? 0,
      camera: this.camera?.pose() ?? null,
    }
  }
}
