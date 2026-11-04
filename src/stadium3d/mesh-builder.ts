/**
 * Minimal triangle-soup builder for procedural architecture. Positions only: materials use flat
 * shading, which derives face normals in the shader, so no normal or index buffers are needed and
 * every face stays crisp. Coordinates are metres in venue space (+Y up).
 */
export type Vec3 = readonly [number, number, number]

export class MeshBuilder {
  private readonly data: number[] = []
  private readonly uvData: number[] = []

  get triangleCount(): number {
    return this.data.length / 9
  }

  get isEmpty(): boolean {
    return this.data.length === 0
  }

  tri(a: Vec3, b: Vec3, c: Vec3): void {
    this.data.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  }

  /** Quad a-b-c-d (in order around the perimeter) as two triangles. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.tri(a, b, c)
    this.tri(a, c, d)
  }

  /**
   * A quad that carries texture coordinates (0..1 across the whole quad) so a sponsor image can
   * later be mapped onto it. Corners must be ordered bottom-left, bottom-right, top-right, top-left
   * as seen by the viewer.
   */
  uvQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    this.quad(a, b, c, d)
    this.uvData.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1)
  }

  /** Vertices written so far (three per triangle). */
  get vertexCount(): number {
    return this.data.length / 3
  }

  /** Texture coordinates, only if every triangle of this builder has them. */
  toUvFloat32Array(): Float32Array | undefined {
    return this.uvData.length === this.vertexCount * 2 && this.uvData.length > 0
      ? Float32Array.from(this.uvData)
      : undefined
  }

  /**
   * Box centred at (cx, cy, cz) with half-sizes (hx, hy, hz) along its local axes. `yaw` rotates it
   * about +Y like Three.js (local +Z maps to (sin yaw, 0, cos yaw)). Omit the bottom face for
   * objects that always rest on something.
   */
  box(
    cx: number,
    cy: number,
    cz: number,
    hx: number,
    hy: number,
    hz: number,
    yaw = 0,
    options: { readonly bottom?: boolean } = {},
  ): void {
    const s = Math.sin(yaw)
    const c = Math.cos(yaw)
    const corner = (sx: number, sy: number, sz: number): Vec3 => {
      const lx = sx * hx
      const lz = sz * hz
      return [cx + lx * c + lz * s, cy + sy * hy, cz - lx * s + lz * c]
    }
    const p000 = corner(-1, -1, -1)
    const p100 = corner(1, -1, -1)
    const p110 = corner(1, 1, -1)
    const p010 = corner(-1, 1, -1)
    const p001 = corner(-1, -1, 1)
    const p101 = corner(1, -1, 1)
    const p111 = corner(1, 1, 1)
    const p011 = corner(-1, 1, 1)
    this.quad(p001, p101, p111, p011) // +z
    this.quad(p100, p000, p010, p110) // -z
    this.quad(p101, p100, p110, p111) // +x
    this.quad(p000, p001, p011, p010) // -x
    this.quad(p011, p111, p110, p010) // top
    if (options.bottom !== false) this.quad(p000, p100, p101, p001)
  }

  /**
   * Hexahedron from eight corners ordered like `box`: (x-,y-,z-), (x+,y-,z-), (x+,y+,z-),
   * (x-,y+,z-), (x-,y-,z+), (x+,y-,z+), (x+,y+,z+), (x-,y+,z+). Lets a part lean (a backrest).
   */
  hexahedron(c: readonly Vec3[], options: { readonly bottom?: boolean } = {}): void {
    const [p000, p100, p110, p010, p001, p101, p111, p011] = c as [
      Vec3,
      Vec3,
      Vec3,
      Vec3,
      Vec3,
      Vec3,
      Vec3,
      Vec3,
    ]
    this.quad(p001, p101, p111, p011)
    this.quad(p100, p000, p010, p110)
    this.quad(p101, p100, p110, p111)
    this.quad(p000, p001, p011, p010)
    this.quad(p011, p111, p110, p010)
    if (options.bottom !== false) this.quad(p000, p100, p101, p001)
  }

  append(other: MeshBuilder): void {
    for (const value of other.data) this.data.push(value)
  }

  toFloat32Array(): Float32Array {
    return Float32Array.from(this.data)
  }
}
