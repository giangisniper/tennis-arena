/**
 * A tiny software rasteriser (z-buffer, flat shading, PNG output) used to draw what a seated
 * spectator actually sees from an exact eye position. The app's orbit camera cannot be placed lower
 * than 2.2 m, so seat-level views are rendered here from the same architecture triangles and seat
 * positions the viewer uses. No dependencies: PNG is written with node:zlib.
 */
import { deflateSync } from 'node:zlib'

export interface Camera {
  readonly eye: readonly [number, number, number]
  readonly target: readonly [number, number, number]
  /** Horizontal field of view, degrees. */
  readonly fovDeg: number
  readonly width: number
  readonly height: number
}

export type Rgb = readonly [number, number, number]

export class Raster {
  readonly color: Uint8Array
  private readonly depth: Float32Array
  private readonly right: [number, number, number]
  private readonly up: [number, number, number]
  private readonly forward: [number, number, number]
  private readonly focal: number

  readonly cam: Camera

  constructor(cam: Camera, background: Rgb) {
    this.cam = cam
    const { width, height } = cam
    this.color = new Uint8Array(width * height * 3)
    this.depth = new Float32Array(width * height).fill(Infinity)
    for (let i = 0; i < width * height; i++) this.color.set(background, i * 3)
    const f = sub(cam.target, cam.eye)
    this.forward = norm(f)
    this.right = norm(cross(this.forward, [0, 1, 0]))
    this.up = cross(this.right, this.forward)
    this.focal = width / 2 / Math.tan((cam.fovDeg * Math.PI) / 360)
  }

  /** Draws a triangle with a flat colour, lit by the angle between its normal and the light. */
  tri(a: V3, b: V3, c: V3, base: Rgb, fog = 0.0025): void {
    const n = norm(cross(sub(b, a), sub(c, a)))
    const light = norm([-0.35, 0.8, 0.45])
    const lambert = 0.45 + 0.55 * Math.abs(dot(n, light))
    const centre: V3 = [
      (a[0] + b[0] + c[0]) / 3,
      (a[1] + b[1] + c[1]) / 3,
      (a[2] + b[2] + c[2]) / 3,
    ]
    const dist = Math.hypot(...sub(centre, this.cam.eye))
    const haze = Math.min(0.55, dist * fog)
    const col: Rgb = [
      Math.round(base[0] * lambert * (1 - haze) + 18 * haze),
      Math.round(base[1] * lambert * (1 - haze) + 26 * haze),
      Math.round(base[2] * lambert * (1 - haze) + 48 * haze),
    ]
    const pa = this.toCamera(a)
    const pb = this.toCamera(b)
    const pc = this.toCamera(c)
    this.clipAndFill([pa, pb, pc], col)
  }

  private toCamera(p: V3): V3 {
    const d = sub(p, this.cam.eye)
    return [dot(d, this.right), dot(d, this.up), dot(d, this.forward)]
  }

  private clipAndFill(poly: V3[], col: Rgb): void {
    const near = 0.05
    const out: V3[] = []
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!
      const q = poly[(i + 1) % poly.length]!
      const pin = p[2] >= near
      const qin = q[2] >= near
      if (pin) out.push(p)
      if (pin !== qin) {
        const t = (near - p[2]) / (q[2] - p[2])
        out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), near])
      }
    }
    for (let i = 1; i + 1 < out.length; i++) this.fill(out[0]!, out[i]!, out[i + 1]!, col)
  }

  private fill(a: V3, b: V3, c: V3, col: Rgb): void {
    const { width, height } = this.cam
    const cx = width / 2
    const cy = height / 2
    const proj = (p: V3): [number, number, number] => [
      cx + (p[0] / p[2]) * this.focal,
      cy - (p[1] / p[2]) * this.focal,
      1 / p[2],
    ]
    const A = proj(a)
    const B = proj(b)
    const C = proj(c)
    const minX = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0])))
    const maxX = Math.min(width - 1, Math.ceil(Math.max(A[0], B[0], C[0])))
    const minY = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1])))
    const maxY = Math.min(height - 1, Math.ceil(Math.max(A[1], B[1], C[1])))
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])
    if (Math.abs(area) < 1e-9) return
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5
        const py = y + 0.5
        const w0 = ((B[0] - px) * (C[1] - py) - (B[1] - py) * (C[0] - px)) / area
        const w1 = ((C[0] - px) * (A[1] - py) - (C[1] - py) * (A[0] - px)) / area
        const w2 = 1 - w0 - w1
        if (w0 < 0 || w1 < 0 || w2 < 0) continue
        const invZ = w0 * A[2] + w1 * B[2] + w2 * C[2]
        const z = 1 / invZ
        const idx = y * width + x
        if (z < this.depth[idx]!) {
          this.depth[idx] = z
          this.color.set(col, idx * 3)
        }
      }
    }
  }

  /** Axis-aligned box helper for seats (12 triangles). */
  box(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    yaw: number,
    col: Rgb,
  ): void {
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const p = (x: number, y: number, z: number): V3 => [
      cx + x * c + z * s,
      cy + y,
      cz - x * s + z * c,
    ]
    const v = [
      p(-hx, -hy, -hz),
      p(hx, -hy, -hz),
      p(hx, hy, -hz),
      p(-hx, hy, -hz),
      p(-hx, -hy, hz),
      p(hx, -hy, hz),
      p(hx, hy, hz),
      p(-hx, hy, hz),
    ] as const
    const faces = [
      [0, 1, 2, 3],
      [5, 4, 7, 6],
      [4, 0, 3, 7],
      [1, 5, 6, 2],
      [3, 2, 6, 7],
      [4, 5, 1, 0],
    ] as const
    for (const [i, j, k, l] of faces) {
      this.tri(v[i], v[j], v[k], col)
      this.tri(v[i], v[k], v[l], col)
    }
  }

  png(): Buffer {
    const { width, height } = this.cam
    const raw = Buffer.alloc((width * 3 + 1) * height)
    for (let y = 0; y < height; y++) {
      raw[y * (width * 3 + 1)] = 0
      Buffer.from(this.color.buffer, y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1)
    }
    const crcTable = new Int32Array(256).map((_, n) => {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      return c
    })
    const crc = (buf: Buffer): number => {
      let c = -1
      for (const byte of buf) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8)
      return (c ^ -1) >>> 0
    }
    const chunk = (type: string, data: Buffer): Buffer => {
      const len = Buffer.alloc(4)
      len.writeUInt32BE(data.length)
      const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
      const sum = Buffer.alloc(4)
      sum.writeUInt32BE(crc(body))
      return Buffer.concat([len, body, sum])
    }
    const head = Buffer.alloc(13)
    head.writeUInt32BE(width, 0)
    head.writeUInt32BE(height, 4)
    head[8] = 8
    head[9] = 2
    return Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk('IHDR', head),
      chunk('IDAT', deflateSync(raw)),
      chunk('IEND', Buffer.alloc(0)),
    ])
  }
}

type V3 = readonly [number, number, number]
const sub = (a: V3, b: V3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): [number, number, number] => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const norm = (a: V3): [number, number, number] => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
