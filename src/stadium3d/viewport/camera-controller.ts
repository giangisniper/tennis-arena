import { MOUSE, TOUCH, Vector3, type PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CAMERA_LIMITS, DEFAULT_PRESET, cameraPose, type CameraPresetName } from '../camera-presets'
import type { QualityPreset } from '../quality'
import type { StadiumScene } from '../stadium-scene'

export interface CameraControllerOptions {
  readonly camera: PerspectiveCamera
  readonly element: HTMLElement
  readonly quality: QualityPreset
  /** Seat positions in millimetres (layout.positionsMm), to frame a seat by index. */
  readonly seatPositionsMm: Int32Array
  readonly invalidate: () => void
  readonly setDpr: (dpr: number) => void
  readonly getSize: () => { readonly width: number; readonly height: number }
  readonly getStadium: () => StadiumScene | null
}

interface Tween {
  readonly t0: number
  readonly duration: number
  readonly fromPosition: Vector3
  readonly toPosition: Vector3
  readonly fromTarget: Vector3
  readonly toTarget: Vector3
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/**
 * Orbit camera for the arena: damping, distance/polar/pan limits, preset and focus animations, and
 * a lower pixel ratio while the user drags. Plain class (no React) so the rendering loop owns it.
 *
 * Mouse: left rotates, right pans, wheel zooms. Touch: one finger rotates, two fingers pinch-zoom
 * and pan. Keyboard: arrow keys pan (the canvas is focusable).
 */
export class CameraController {
  private readonly o: CameraControllerOptions
  private readonly controls: OrbitControls
  private tween: Tween | null = null
  private readonly settledDpr: number
  private readonly onChange = (): void => this.o.invalidate()
  private readonly onStart = (): void => {
    this.tween = null
    this.o.setDpr(Math.max(0.5, this.settledDpr * this.o.quality.interactionScale))
  }
  private readonly onEnd = (): void => {
    this.o.setDpr(this.settledDpr)
    this.o.invalidate()
  }

  constructor(options: CameraControllerOptions) {
    this.o = options
    this.settledDpr = Math.min(window.devicePixelRatio || 1, options.quality.dprMax)
    const controls = new OrbitControls(options.camera, options.element)
    controls.enableDamping = true
    controls.dampingFactor = 0.09
    controls.rotateSpeed = 0.6
    controls.zoomSpeed = 0.9
    controls.panSpeed = 0.8
    controls.screenSpacePanning = false
    controls.minDistance = CAMERA_LIMITS.minDistance
    controls.maxDistance = CAMERA_LIMITS.maxDistance
    controls.minPolarAngle = CAMERA_LIMITS.minPolarAngle
    controls.maxPolarAngle = CAMERA_LIMITS.maxPolarAngle
    controls.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN }
    controls.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN }
    controls.listenToKeyEvents(options.element)
    this.controls = controls

    const { width, height } = options.getSize()
    const pose = cameraPose(DEFAULT_PRESET, width / Math.max(1, height))
    options.camera.position.set(...pose.position)
    controls.target.set(...pose.target)
    controls.update()

    controls.addEventListener('change', this.onChange)
    controls.addEventListener('start', this.onStart)
    controls.addEventListener('end', this.onEnd)
    options.invalidate()
  }

  setPreset(name: CameraPresetName): void {
    const { width, height } = this.o.getSize()
    const pose = cameraPose(name, width / Math.max(1, height))
    this.moveTo(new Vector3(...pose.position), new Vector3(...pose.target), 800)
  }

  zoomBy(factor: number): void {
    const offset = this.o.camera.position.clone().sub(this.controls.target)
    offset.setLength(this.clampDistance(offset.length() * factor))
    this.moveTo(this.controls.target.clone().add(offset), this.controls.target.clone(), 260)
  }

  orbitBy(azimuthRad: number): void {
    const offset = this.o.camera.position.clone().sub(this.controls.target)
    offset.applyAxisAngle(new Vector3(0, 1, 0), azimuthRad)
    this.moveTo(this.controls.target.clone().add(offset), this.controls.target.clone(), 360)
  }

  /** Moves the camera instantly to an exact pose (repeatable views for screenshots and benchmarks). */
  setPose(
    position: readonly [number, number, number],
    target: readonly [number, number, number],
  ): void {
    this.moveTo(new Vector3(...position), new Vector3(...target), 0)
  }

  /** Frames a seat (layout index) at close range, keeping the current viewing direction. */
  focusSeat(index: number): void {
    const p = this.o.seatPositionsMm
    if (index < 0 || index * 3 + 2 >= p.length) return
    const target = new Vector3(
      p[index * 3]! / 1000,
      p[index * 3 + 1]! / 1000,
      p[index * 3 + 2]! / 1000,
    )
    const offset = this.o.camera.position.clone().sub(this.controls.target)
    offset.setLength(this.clampDistance(Math.min(offset.length(), 38)))
    this.moveTo(target.clone().add(offset), target, 900)
  }

  /** Called once per rendered frame, before drawing. Advances animations and enforces limits. */
  frame(): void {
    const { camera } = this.o
    const running = this.tween
    if (running) {
      const t = Math.min(1, (performance.now() - running.t0) / running.duration)
      const k = easeInOut(t)
      camera.position.lerpVectors(running.fromPosition, running.toPosition, k)
      this.controls.target.lerpVectors(running.fromTarget, running.toTarget, k)
      if (t >= 1) this.tween = null
      else this.o.invalidate()
    }
    const lo = CAMERA_LIMITS.targetMin
    const hi = CAMERA_LIMITS.targetMax
    const target = this.controls.target
    target.set(
      Math.min(hi[0], Math.max(lo[0], target.x)),
      Math.min(hi[1], Math.max(lo[1], target.y)),
      Math.min(hi[2], Math.max(lo[2], target.z)),
    )
    this.controls.update()
    if (camera.position.y < CAMERA_LIMITS.minCameraY) camera.position.y = CAMERA_LIMITS.minCameraY
    const stadium = this.o.getStadium()
    if (stadium) {
      stadium.updateLod(camera.position)
      stadium.updateMarkerScale(camera.position.distanceTo(target))
    }
  }

  /** Current camera position, orbit target and distance (diagnostics and tests). */
  pose(): {
    readonly position: readonly [number, number, number]
    readonly target: readonly [number, number, number]
    readonly distance: number
  } {
    const { position } = this.o.camera
    const { target } = this.controls
    return {
      position: [position.x, position.y, position.z],
      target: [target.x, target.y, target.z],
      distance: position.distanceTo(target),
    }
  }

  dispose(): void {
    this.controls.removeEventListener('change', this.onChange)
    this.controls.removeEventListener('start', this.onStart)
    this.controls.removeEventListener('end', this.onEnd)
    this.controls.dispose()
  }

  private clampDistance(distance: number): number {
    return Math.min(
      CAMERA_LIMITS.maxDistance - 2,
      Math.max(CAMERA_LIMITS.minDistance + 0.5, distance),
    )
  }

  private moveTo(toPosition: Vector3, toTarget: Vector3, duration: number): void {
    const { camera } = this.o
    if (prefersReducedMotion() || duration <= 0) {
      camera.position.copy(toPosition)
      this.controls.target.copy(toTarget)
      this.controls.update()
      this.o.invalidate()
      return
    }
    this.tween = {
      t0: performance.now(),
      duration,
      fromPosition: camera.position.clone(),
      toPosition,
      fromTarget: this.controls.target.clone(),
      toTarget,
    }
    this.o.invalidate()
  }
}
