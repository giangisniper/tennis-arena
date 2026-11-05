import {
  AdditiveBlending,
  BufferGeometry,
  CylinderGeometry,
  DirectionalLight,
  DynamicDrawUsage,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedBufferAttribute,
  InstancedMesh,
  Material,
  Mesh,
  MeshBasicMaterial,
  Object3D,
  Raycaster,
  StaticDrawUsage,
  TorusGeometry,
  Vector3,
  type MeshStandardMaterial,
} from 'three'
import type { SeatLayoutBody } from '@/domain/seats/layout'
import type { VenueDefinition } from '@/domain/venue/definition'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import {
  buildArchitectureModel,
  type AdSurface,
  type ArchGroup,
  type ArchPart,
  type CourtSurround,
  type RaisedStandsOptions,
} from './architecture'
import { createArchitectureMaterials, createSeatMaterial } from './materials'
import { SCENE_HEX, type ColorMode } from './palette'
import type { QualityPreset } from './quality'
import { fillSeatColors, writeSeatColor, type SeatCategory } from './seat-colors'
import { planSeatChunks, type SeatChunkPlan } from './seat-chunks'
import { buildChairData, createChairGeometry } from './seat-geometry'
import { isOccluded, pickSeatByRay } from './seat-picking'
import { buildSeatWorld, type SeatWorld } from './seat-world'

/** What the scene needs. `statuses` is one status code per seat in layout order. */
export interface StadiumSceneData {
  readonly layout: SeatLayoutBody
  readonly venue: VenueDefinition
  readonly spec: LayoutSpec
  readonly statuses: Uint8Array
  /** Court perimeter variant; "approved" (default) is the current look. */
  readonly courtSurround?: CourtSurround
  /** Raised end-stand candidate (?stands=A|B|C); absent for the approved venue. */
  readonly raised?: RaisedStandsOptions
}

export interface StadiumSceneStats {
  readonly seats: number
  readonly seatChunks: number
  readonly seatTriangles: number
  readonly architectureMeshes: number
  readonly architectureTriangles: number
  /** Draw calls per frame with everything visible (seat chunks + architecture + marker). */
  readonly drawCalls: number
  readonly chairTriangles: number
  /** Advertising panels (courtside LED modules plus rear billboards). */
  readonly adPanels: number
  /** Triangles of the far-distance chair stand-in (10). */
  readonly farChairTriangles: number
}

/** Linear colours for the hover and selection highlights (above 1 reads as bright white-hot). */
const HOVER_RGB = [0.7, 1.9, 2.4] as const
const SELECTED_RGB = [2.6, 2.6, 2.6] as const

/**
 * The 3D venue as one disposable object graph, built imperatively so it can be created and tested
 * without a WebGL context. React Three Fiber only mounts `root` and renders it.
 *
 * Seats: one InstancedMesh per chunk (about 150), a single shared chair geometry and material, and
 * chunk attributes that are subarray views of two venue-wide buffers (matrices, colours). Seat
 * identity never enters here: a chunk's instance i is seat `chunk.start + i` of the current layout
 * and the stable seat code is looked up from the layout, never stored on the GPU side.
 */
export class StadiumScene {
  readonly root = new Group()
  readonly seatWorld: SeatWorld
  readonly chunkPlan: SeatChunkPlan
  readonly seatMeshes: InstancedMesh[] = []
  readonly architectureMeshes: Mesh[] = []
  readonly occluders: Object3D[] = []
  readonly roof = new Group()
  /** Neutral advertising panels (ids, sizes, positions) ready for sponsor content. */
  readonly adSurfaces: readonly AdSurface[]
  readonly stats: StadiumSceneStats

  /** Set by the viewport; called whenever the picture changed and a frame is needed. */
  requestRender: (() => void) | null = null

  private readonly data: StadiumSceneData
  private readonly colors: Float32Array
  private readonly colorSource: { seatCount: number; tier: Uint8Array; statuses: Uint8Array }
  private readonly seatGeometry: BufferGeometry
  private readonly farGeometry: BufferGeometry
  private readonly lodNear: number
  /** Per chunk: true while it draws the far stand-in. */
  private readonly chunkIsFar: boolean[] = []
  private chairTriangles = 0
  private farChairTriangles = 0
  private readonly seatMaterial: MeshStandardMaterial
  private readonly archMaterials: Record<string, Material>
  private readonly ownedGeometries: BufferGeometry[] = []
  private readonly ownedMaterials: Material[] = []
  private readonly marker = new Group()
  private readonly beam: Mesh
  private readonly ring: Mesh
  private readonly raycaster = new Raycaster()
  private readonly key: DirectionalLight
  private mode: ColorMode = 'status'
  private isolate: SeatCategory | null = null
  private hover = -1
  private selected = -1
  private disposed = false

  constructor(data: StadiumSceneData, quality: QualityPreset) {
    this.data = data
    const { layout } = data
    this.root.name = 'stadium'

    // ---- Seats -----------------------------------------------------------------------------
    this.seatWorld = buildSeatWorld(layout)
    this.chunkPlan = planSeatChunks(layout, quality.maxInstancesPerChunk)
    this.colorSource = { seatCount: layout.seatCount, tier: layout.tier, statuses: data.statuses }
    this.colors = new Float32Array(layout.seatCount * 3)
    fillSeatColors(this.colors, this.colorSource, this.mode, this.isolate)

    this.seatGeometry = createChairGeometry(quality.seatDetail)
    this.farGeometry = createChairGeometry('far')
    this.lodNear = quality.lodNearDistance
    this.chairTriangles = buildChairData(quality.seatDetail).triangles
    this.farChairTriangles = buildChairData('far').triangles
    this.seatMaterial = createSeatMaterial()
    const seats = new Group()
    seats.name = 'seats'
    for (const chunk of this.chunkPlan.chunks) {
      const mesh = new InstancedMesh(this.seatGeometry, this.seatMaterial, chunk.count)
      mesh.name = `seats:${chunk.sectionCode}:${chunk.id}`
      const matrices = new InstancedBufferAttribute(
        this.seatWorld.matrices.subarray(chunk.start * 16, (chunk.start + chunk.count) * 16),
        16,
      )
      matrices.setUsage(StaticDrawUsage)
      mesh.instanceMatrix = matrices
      const colours = new InstancedBufferAttribute(
        this.colors.subarray(chunk.start * 3, (chunk.start + chunk.count) * 3),
        3,
      )
      colours.setUsage(DynamicDrawUsage)
      mesh.instanceColor = colours
      mesh.matrixAutoUpdate = false
      mesh.receiveShadow = quality.shadows
      mesh.userData['chunkId'] = chunk.id
      mesh.computeBoundingSphere()
      seats.add(mesh)
      this.seatMeshes.push(mesh)
      this.chunkIsFar.push(false)
    }
    this.root.add(seats)

    // ---- Architecture ----------------------------------------------------------------------
    this.archMaterials = createArchitectureMaterials()
    for (const material of Object.values(this.archMaterials)) this.ownedMaterials.push(material)
    const groups: Record<ArchGroup, Group> = {
      court: new Group(),
      bowl: new Group(),
      boxes: new Group(),
      shell: new Group(),
      roof: this.roof,
    }
    for (const [name, group] of Object.entries(groups)) {
      group.name = name
      if (group !== this.roof) this.root.add(group)
    }
    this.root.add(this.roof)
    const model = buildArchitectureModel(
      data.venue,
      data.spec,
      quality.architectureDetail,
      data.courtSurround ?? 'approved',
      data.raised,
    )
    this.adSurfaces = model.adSurfaces
    const parts = model.parts
    let architectureTriangles = 0
    for (const part of parts) {
      const mesh = this.meshForPart(part, quality.shadows)
      groups[part.group].add(mesh)
      this.architectureMeshes.push(mesh)
      if (part.occluder) this.occluders.push(mesh)
      architectureTriangles += part.triangles
    }

    // ---- Lights ----------------------------------------------------------------------------
    const hemisphere = new HemisphereLight(SCENE_HEX.skyLight, SCENE_HEX.groundLight, 1.45)
    this.key = new DirectionalLight(SCENE_HEX.keyLight, 2.6)
    this.key.position.set(-50, 100, 55)
    this.key.target.position.set(0, 0, 0)
    this.key.castShadow = quality.shadows
    if (quality.shadows) {
      this.key.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize)
      const cam = this.key.shadow.camera
      cam.left = -75
      cam.right = 75
      cam.top = 75
      cam.bottom = -75
      cam.near = 20
      cam.far = 260
      this.key.shadow.bias = -0.0006
      this.key.shadow.normalBias = 0.35
    }
    const fill = new DirectionalLight('#6f8fff', 0.7)
    fill.position.set(60, 55, -50)
    this.root.add(hemisphere, this.key, this.key.target, fill)

    // ---- Selection marker ------------------------------------------------------------------
    const beamGeometry = new CylinderGeometry(0.07, 0.07, 1, 10, 1, true)
    beamGeometry.translate(0, 0.5, 0)
    const ringGeometry = new TorusGeometry(0.5, 0.035, 6, 28)
    ringGeometry.rotateX(Math.PI / 2)
    const markerMaterial = new MeshBasicMaterial({
      color: SCENE_HEX.neon,
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
    })
    this.beam = new Mesh(beamGeometry, markerMaterial)
    this.ring = new Mesh(ringGeometry, markerMaterial)
    this.ownedGeometries.push(beamGeometry, ringGeometry)
    this.ownedMaterials.push(markerMaterial)
    this.marker.add(this.beam, this.ring)
    this.marker.visible = false
    this.root.add(this.marker)

    // ---- Statistics ------------------------------------------------------------------------
    const chairTriangles = this.chairTriangles
    this.stats = {
      seats: layout.seatCount,
      seatChunks: this.chunkPlan.chunks.length,
      seatTriangles: chairTriangles * layout.seatCount,
      architectureMeshes: this.architectureMeshes.length,
      architectureTriangles,
      drawCalls: this.chunkPlan.chunks.length + this.architectureMeshes.length + 2,
      chairTriangles,
      farChairTriangles: this.farChairTriangles,
      adPanels: model.adSurfaces.length,
    }
  }

  private meshForPart(part: ArchPart, shadows: boolean): Mesh {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(part.positions, 3))
    if (part.uvs) geometry.setAttribute('uv', new Float32BufferAttribute(part.uvs, 2))
    geometry.computeBoundingSphere()
    this.ownedGeometries.push(geometry)
    const mesh = new Mesh(geometry, this.archMaterials[part.material])
    mesh.name = part.key
    mesh.matrixAutoUpdate = false
    mesh.userData['occluder'] = part.occluder
    if (shadows && part.occluder) {
      mesh.castShadow = true
      mesh.receiveShadow = true
    }
    return mesh
  }

  // ---- State changes ---------------------------------------------------------------------------

  /** Colour seats by status or tier; `isolate` keeps one category lit and dims the rest. */
  setColorMode(mode: ColorMode, isolate: SeatCategory | null = null): void {
    this.mode = mode
    this.isolate = isolate
    fillSeatColors(this.colors, this.colorSource, mode, isolate)
    this.applyHighlight(this.hover, HOVER_RGB)
    this.applyHighlight(this.selected, SELECTED_RGB)
    for (const mesh of this.seatMeshes) mesh.instanceColor!.needsUpdate = true
    this.requestRender?.()
  }

  /** Highlights one seat under the pointer (or clears it with -1). */
  setHover(index: number): void {
    if (index === this.hover || this.disposed) return
    const previous = this.hover
    this.hover = index
    this.restore(previous)
    this.applyHighlight(index, HOVER_RGB)
    // The selected seat keeps its own highlight.
    this.applyHighlight(this.selected, SELECTED_RGB)
    this.touch(previous)
    this.touch(index)
    this.requestRender?.()
  }

  /** Marks the selected seat: bright seat colour plus a beam and ring for far-away readability. */
  setSelected(index: number): void {
    if (index === this.selected || this.disposed) return
    const previous = this.selected
    this.selected = index
    this.restore(previous)
    if (previous >= 0 && previous === this.hover) this.applyHighlight(previous, HOVER_RGB)
    this.applyHighlight(index, SELECTED_RGB)
    this.touch(previous)
    this.touch(index)
    if (index >= 0) {
      const p = this.seatWorld.positions
      this.marker.position.set(p[index * 3]!, p[index * 3 + 1]! + 0.05, p[index * 3 + 2]!)
      this.marker.visible = true
    } else {
      this.marker.visible = false
    }
    this.requestRender?.()
  }

  get hoveredIndex(): number {
    return this.hover
  }

  get selectedIndex(): number {
    return this.selected
  }

  setRoofVisible(visible: boolean): void {
    this.roof.visible = visible
    this.requestRender?.()
  }

  /** Keeps the selection marker readable at any distance by scaling it with the camera distance. */
  updateMarkerScale(cameraDistance: number): void {
    if (!this.marker.visible) return
    const s = Math.min(6, Math.max(1, cameraDistance / 45))
    this.beam.scale.set(s, 6 * s, s)
    this.ring.scale.setScalar(s)
  }

  private restore(index: number): void {
    if (index < 0) return
    writeSeatColor(this.colors, index, this.colorSource, this.mode, this.isolate)
  }

  private applyHighlight(index: number, rgb: readonly [number, number, number]): void {
    if (index < 0) return
    this.colors[index * 3] = rgb[0]
    this.colors[index * 3 + 1] = rgb[1]
    this.colors[index * 3 + 2] = rgb[2]
  }

  private touch(index: number): void {
    if (index < 0) return
    const chunkId = this.chunkPlan.chunkOfSeat[index]
    if (chunkId !== undefined) this.seatMeshes[chunkId]!.instanceColor!.needsUpdate = true
  }

  // ---- Level of detail -------------------------------------------------------------------------

  /**
   * Chunk-level LOD: a seat chunk far from the camera draws a 10-triangle wedge instead of the
   * full chair (a chair is a few pixels there); a nearby chunk draws the full chair. Switching
   * only swaps the mesh's geometry: instance counts, matrices, colours and seat mapping are
   * untouched. 8% hysteresis stops chunks flickering at the threshold. Call once per frame.
   */
  updateLod(camera: { readonly x: number; readonly y: number; readonly z: number }): void {
    if (this.disposed) return
    for (let i = 0; i < this.seatMeshes.length; i++) {
      const mesh = this.seatMeshes[i]!
      const sphere = mesh.boundingSphere
      if (!sphere) continue
      const edge =
        Math.hypot(
          sphere.center.x - camera.x,
          sphere.center.y - camera.y,
          sphere.center.z - camera.z,
        ) - sphere.radius
      const far = this.chunkIsFar[i]!
      const wantFar = far ? edge > this.lodNear * 0.92 : edge > this.lodNear * 1.08
      if (wantFar !== far) {
        this.chunkIsFar[i] = wantFar
        mesh.geometry = wantFar ? this.farGeometry : this.seatGeometry
      }
    }
  }

  /** Seat triangles in the current frame's geometry (chunks near the camera are heavier). */
  get liveSeatTriangles(): number {
    let triangles = 0
    for (let i = 0; i < this.seatMeshes.length; i++) {
      triangles +=
        this.seatMeshes[i]!.count *
        (this.chunkIsFar[i]! ? this.farChairTriangles : this.chairTriangles)
    }
    return triangles
  }

  // ---- Picking ---------------------------------------------------------------------------------

  /**
   * Seat under a ray, or -1. `angularTolerance` is radians per pixel times the pixel slack (see
   * seat-picking). A seat behind architecture is not pickable.
   */
  pickSeat(origin: Vector3, direction: Vector3, angularTolerance: number): number {
    const hit = pickSeatByRay(
      this.seatWorld.pickCentres,
      [origin.x, origin.y, origin.z],
      [direction.x, direction.y, direction.z],
      { angularTolerance },
    )
    if (!hit) return -1
    this.raycaster.set(origin, direction)
    this.raycaster.near = 0
    this.raycaster.far = hit.distance
    const blocker = this.raycaster.intersectObjects(this.occluders, false)[0]
    return isOccluded(hit.distance, blocker ? blocker.distance : null) ? -1 : hit.index
  }

  // ---- Lifetime --------------------------------------------------------------------------------

  /** Releases every GPU resource this scene created. Safe to call more than once. */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    for (const mesh of this.seatMeshes) mesh.dispose()
    this.seatGeometry.dispose()
    this.farGeometry.dispose()
    this.seatMaterial.dispose()
    for (const geometry of this.ownedGeometries) geometry.dispose()
    for (const material of this.ownedMaterials) material.dispose()
    this.key.shadow.map?.dispose()
    this.root.clear()
    this.requestRender = null
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  /** The layout this scene was built from (for consumers that need the same instance). */
  get layout(): SeatLayoutBody {
    return this.data.layout
  }
}
