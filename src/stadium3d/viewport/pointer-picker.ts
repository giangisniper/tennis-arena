import { Raycaster, Vector2, type PerspectiveCamera } from 'three'
import type { StadiumScene } from '../stadium-scene'

/** Pixels of pointer slack when picking (a far-away seat is smaller than a pixel). */
const PICK_SLACK_PX = 3
/** A press that moves less than this and ends within CLICK_MS is a click, not a camera drag. */
const CLICK_MOVE_PX = 6
const CLICK_MS = 600

export interface PointerPickerOptions {
  readonly camera: PerspectiveCamera
  readonly element: HTMLCanvasElement
  readonly tooltip: () => HTMLElement | null
  readonly getStadium: () => StadiumScene | null
  readonly describeHover: (index: number) => string
  readonly onSelectSeat: (index: number) => void
}

/**
 * Hover and click picking from DOM pointer events: no React state, no R3F raycasting. Hover is
 * throttled to one pick per animation frame; a click is a short press that did not drag the camera.
 * Touch has no hover, so a tap selects directly.
 */
export class PointerPicker {
  private readonly o: PointerPickerOptions
  private readonly raycaster = new Raycaster()
  private readonly ndc = new Vector2()
  private frame = 0
  private pending: { x: number; y: number } | null = null
  private down: { x: number; y: number; t: number } | null = null

  constructor(options: PointerPickerOptions) {
    this.o = options
    const el = options.element
    el.style.cursor = 'grab'
    el.addEventListener('pointermove', this.onMove)
    el.addEventListener('pointerdown', this.onDown)
    el.addEventListener('pointerup', this.onUp)
    el.addEventListener('pointerleave', this.onLeave)
  }

  dispose(): void {
    if (this.frame) cancelAnimationFrame(this.frame)
    const el = this.o.element
    el.removeEventListener('pointermove', this.onMove)
    el.removeEventListener('pointerdown', this.onDown)
    el.removeEventListener('pointerup', this.onUp)
    el.removeEventListener('pointerleave', this.onLeave)
  }

  private pick(clientX: number, clientY: number): number {
    const stadium = this.o.getStadium()
    if (!stadium) return -1
    const rect = this.o.element.getBoundingClientRect()
    this.ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.ndc, this.o.camera)
    const fov = (this.o.camera.fov * Math.PI) / 180
    return stadium.pickSeat(
      this.raycaster.ray.origin,
      this.raycaster.ray.direction,
      (fov / rect.height) * PICK_SLACK_PX,
    )
  }

  private showTooltip(index: number, clientX: number, clientY: number): void {
    const tip = this.o.tooltip()
    if (!tip) return
    if (index < 0) {
      tip.hidden = true
      return
    }
    const host = this.o.element.parentElement!.getBoundingClientRect()
    tip.textContent = this.o.describeHover(index)
    tip.hidden = false
    const x = Math.min(host.width - tip.offsetWidth - 8, clientX - host.left + 14)
    const y = Math.max(8, clientY - host.top - 38)
    tip.style.transform = `translate(${Math.max(8, x)}px, ${y}px)`
  }

  private readonly flush = (): void => {
    this.frame = 0
    const point = this.pending
    this.pending = null
    const stadium = this.o.getStadium()
    if (!point || !stadium) return
    const index = this.pick(point.x, point.y)
    stadium.setHover(index)
    this.o.element.style.cursor = index >= 0 ? 'pointer' : 'grab'
    this.showTooltip(index, point.x, point.y)
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch' || event.buttons !== 0) return
    this.pending = { x: event.clientX, y: event.clientY }
    if (!this.frame) this.frame = requestAnimationFrame(this.flush)
  }

  private readonly onDown = (event: PointerEvent): void => {
    this.down = { x: event.clientX, y: event.clientY, t: performance.now() }
    if (event.pointerType !== 'touch') this.o.element.style.cursor = 'grabbing'
    this.o.getStadium()?.setHover(-1)
    this.showTooltip(-1, 0, 0)
  }

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'touch') this.o.element.style.cursor = 'grab'
    const start = this.down
    this.down = null
    if (!start || event.button > 0) return
    const moved = Math.hypot(event.clientX - start.x, event.clientY - start.y)
    if (moved > CLICK_MOVE_PX || performance.now() - start.t > CLICK_MS) return
    this.o.onSelectSeat(this.pick(event.clientX, event.clientY))
  }

  private readonly onLeave = (): void => {
    this.pending = null
    this.o.getStadium()?.setHover(-1)
    this.showTooltip(-1, 0, 0)
  }
}
