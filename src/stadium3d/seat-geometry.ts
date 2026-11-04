import { BufferGeometry, Float32BufferAttribute } from 'three'
import { MeshBuilder, type Vec3 } from './mesh-builder'
import type { SeatDetail } from './quality'

/**
 * One low-poly stadium chair, shared by every instance. Local frame: origin at the cushion centre,
 * the chair FACES +Z, +Y up, the floor is 0.40 m below the origin (SEAT_CUSHION_HEIGHT_M).
 *
 * Vertex colours separate the part that takes the seat's status or tier colour (cushion and back,
 * colour 1) from the dark frame (0.3). The instance colour multiplies both, so one geometry and one
 * material colour every seat. Detail levels only add or remove frame parts:
 *   low    cushion + back
 *   medium + pedestal and base plate
 *   high   + armrests and their posts
 */
export interface ChairData {
  readonly positions: Float32Array
  /** Per-vertex tint, 3 floats per vertex. */
  readonly tints: Float32Array
  readonly triangles: number
}

const FABRIC = 1
const FRAME = 0.3

export function buildChairData(detail: SeatDetail): ChairData {
  const fabric = new MeshBuilder()
  const frame = new MeshBuilder()

  // Cushion.
  fabric.box(0, 0, 0.01, 0.22, 0.04, 0.21, 0, { bottom: false })

  // Backrest, reclined: the top edge sits further back than the bottom edge.
  const back: Vec3[] = [
    [-0.21, 0.04, -0.22],
    [0.21, 0.04, -0.22],
    [0.21, 0.5, -0.28],
    [-0.21, 0.5, -0.28],
    [-0.21, 0.04, -0.17],
    [0.21, 0.04, -0.17],
    [0.21, 0.5, -0.23],
    [-0.21, 0.5, -0.23],
  ]
  fabric.hexahedron(back, { bottom: false })

  if (detail !== 'low') {
    frame.box(0, -0.22, -0.04, 0.025, 0.18, 0.025, 0, { bottom: false })
    frame.box(0, -0.39, -0.02, 0.15, 0.01, 0.15, 0, { bottom: false })
  }
  if (detail === 'high') {
    for (const side of [-1, 1]) {
      frame.box(side * 0.235, 0.12, -0.02, 0.018, 0.018, 0.17, 0, { bottom: false })
      frame.box(side * 0.235, -0.14, 0.11, 0.015, 0.26, 0.015, 0, { bottom: false })
    }
  }

  const a = fabric.toFloat32Array()
  const b = frame.toFloat32Array()
  const positions = new Float32Array(a.length + b.length)
  positions.set(a, 0)
  positions.set(b, a.length)
  const tints = new Float32Array(positions.length)
  tints.fill(FABRIC, 0, a.length)
  tints.fill(FRAME, a.length)
  return { positions, tints, triangles: positions.length / 9 }
}

export function createChairGeometry(detail: SeatDetail): BufferGeometry {
  const data = buildChairData(detail)
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(data.positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(data.tints, 3))
  geometry.computeBoundingSphere()
  return geometry
}
