import { Vector3, type BufferGeometry, type Material } from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { tierCode } from '../../src/domain/seats/enums.ts'
import { seatCodeAt } from '../../src/domain/seats/layout.ts'
import { loadStadiumData, type StadiumData } from '../../src/features/stadium/load-stadium-data.ts'
import { buildArchitecture } from '../../src/stadium3d/architecture/index.ts'
import { QUALITY_PRESETS, defaultQuality } from '../../src/stadium3d/quality.ts'
import { buildChairData } from '../../src/stadium3d/seat-geometry.ts'
import { StadiumScene } from '../../src/stadium3d/stadium-scene.ts'

let data: StadiumData
const scenes: StadiumScene[] = []

function make(quality = QUALITY_PRESETS.balanced): StadiumScene {
  const scene = new StadiumScene(data, quality)
  scenes.push(scene)
  return scene
}

beforeAll(() => {
  data = loadStadiumData()
})

afterAll(() => {
  for (const scene of scenes) scene.dispose()
})

describe('procedural architecture', () => {
  it('builds the court, bowls, boxes, shell and roof with finite coordinates', () => {
    const parts = buildArchitecture(data.venue, data.spec, 'high')
    const groups = new Set(parts.map((p) => p.group))
    expect([...groups].sort()).toEqual(['bowl', 'boxes', 'court', 'roof', 'shell'])
    for (const part of parts) {
      expect(part.positions.length % 9).toBe(0)
      expect(part.triangles).toBe(part.positions.length / 9)
      for (const value of part.positions) expect(Number.isFinite(value)).toBe(true)
    }
  })

  it('keeps the court ITF-sized and centred at the origin', () => {
    const parts = buildArchitecture(data.venue, data.spec, 'medium')
    const surface = parts.find((p) => p.key === 'court:courtSurface')!
    const xs = Array.from(
      { length: surface.positions.length / 3 },
      (_, i) => surface.positions[i * 3]!,
    )
    const zs = Array.from(
      { length: surface.positions.length / 3 },
      (_, i) => surface.positions[i * 3 + 2]!,
    )
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(23.77, 6)
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(10.97, 6)
    expect((Math.max(...xs) + Math.min(...xs)) / 2).toBeCloseTo(0, 6)
  })

  it('contains the stands: nothing but the plaza and shell lies beyond the shell footprint', () => {
    const parts = buildArchitecture(data.venue, data.spec, 'medium')
    for (const part of parts) {
      if (part.material === 'ground') continue
      for (let i = 0; i < part.positions.length; i += 3) {
        expect(Math.abs(part.positions[i]!)).toBeLessThan(70)
        expect(Math.abs(part.positions[i + 2]!)).toBeLessThan(60)
        expect(part.positions[i + 1]!).toBeGreaterThan(-0.2)
        expect(part.positions[i + 1]!).toBeLessThan(45)
      }
    }
  })

  it('never lets the roof or the thin trim hide seats (they are not occluders)', () => {
    const parts = buildArchitecture(data.venue, data.spec, 'high')
    for (const part of parts) {
      if (part.group === 'roof') expect(part.occluder).toBe(false)
      if (
        ['neon', 'trimVip', 'trimSponsor', 'rail', 'light', 'portalGlow'].includes(part.material)
      ) {
        expect(part.occluder).toBe(false)
      }
    }
    expect(parts.some((p) => p.occluder)).toBe(true)
  })

  it('uses purple for VIP boxes and magenta for sponsor boxes', () => {
    const parts = buildArchitecture(data.venue, data.spec, 'medium')
    expect(parts.some((p) => p.key === 'boxes:trimVip')).toBe(true)
    expect(parts.some((p) => p.key === 'boxes:trimSponsor')).toBe(true)
  })

  it('is deterministic', () => {
    const a = buildArchitecture(data.venue, data.spec, 'medium')
    const b = buildArchitecture(data.venue, data.spec, 'medium')
    expect(a.map((p) => [p.key, p.triangles])).toEqual(b.map((p) => [p.key, p.triangles]))
    expect(Array.from(a[0]!.positions.subarray(0, 60))).toEqual(
      Array.from(b[0]!.positions.subarray(0, 60)),
    )
  })

  it('has fewer triangles at lower detail', () => {
    const count = (detail: 'high' | 'medium' | 'low') =>
      buildArchitecture(data.venue, data.spec, detail).reduce((s, p) => s + p.triangles, 0)
    expect(count('high')).toBeGreaterThan(count('medium'))
    expect(count('medium')).toBeGreaterThan(count('low'))
  })
})

describe('chair geometry', () => {
  it('is low-poly and gets lighter at lower detail', () => {
    const high = buildChairData('high').triangles
    const medium = buildChairData('medium').triangles
    const low = buildChairData('low').triangles
    expect(low).toBeLessThan(medium)
    expect(medium).toBeLessThan(high)
    expect(high).toBeLessThanOrEqual(100)
  })

  it('tints the cushion and back at 1 and the frame darker', () => {
    const data = buildChairData('high')
    expect(Math.max(...data.tints)).toBe(1)
    expect(Math.min(...data.tints)).toBeCloseTo(0.3, 6)
    expect(data.tints).toHaveLength(data.positions.length)
  })
})

describe('stadium scene: instanced seats', () => {
  it('renders all 11,588 seats as instances in ~150 chunks of at most 512, not as 11,588 objects', () => {
    const scene = make()
    const instances = scene.seatMeshes.reduce((sum, m) => sum + m.count, 0)
    expect(instances).toBe(11588)
    expect(scene.seatMeshes.length).toBe(scene.chunkPlan.chunks.length)
    expect(scene.seatMeshes.length).toBeGreaterThan(100)
    expect(scene.seatMeshes.length).toBeLessThan(250)
    for (const mesh of scene.seatMeshes) expect(mesh.count).toBeLessThanOrEqual(512)
    // Draw calls stay in the budget of docs/venue-asset-spec.md (about 60 to 120 + the chunk count).
    expect(scene.stats.drawCalls).toBeLessThan(220)
  })

  it('shares one geometry and one material across every seat chunk', () => {
    const scene = make()
    const geometries = new Set(scene.seatMeshes.map((m) => m.geometry))
    const materials = new Set(scene.seatMeshes.map((m) => m.material))
    expect(geometries.size).toBe(1)
    expect(materials.size).toBe(1)
  })

  it('puts each instance at its M1 seat position, chunk by chunk', () => {
    const scene = make()
    for (const mesh of scene.seatMeshes) {
      const chunk = scene.chunkPlan.chunks[mesh.userData['chunkId'] as number]!
      for (const instance of [0, Math.floor(chunk.count / 2), chunk.count - 1]) {
        const seat = chunk.start + instance
        const m = mesh.instanceMatrix.array
        expect(m[instance * 16 + 12]!).toBeCloseTo(data.layout.positionsMm[seat * 3]! / 1000, 4)
        expect(m[instance * 16 + 13]!).toBeCloseTo(data.layout.positionsMm[seat * 3 + 1]! / 1000, 4)
        expect(m[instance * 16 + 14]!).toBeCloseTo(data.layout.positionsMm[seat * 3 + 2]! / 1000, 4)
      }
    }
  })

  it('gives every chunk a bounding sphere so frustum culling works per section', () => {
    const scene = make()
    for (const mesh of scene.seatMeshes) {
      expect(mesh.boundingSphere).not.toBeNull()
      expect(mesh.boundingSphere!.radius).toBeGreaterThan(0)
    }
  })

  it('recolours seats when the mode changes and dims outside an isolated category', () => {
    const scene = make()
    const colorOf = (seat: number): number[] => {
      const ref = scene.chunkPlan.chunks[scene.chunkPlan.chunkOfSeat[seat]!]!
      const array = scene.seatMeshes[ref.id]!.instanceColor!.array
      const at = (seat - ref.start) * 3
      return [array[at]!, array[at + 1]!, array[at + 2]!]
    }
    scene.setColorMode('status')
    const byStatus = colorOf(10)
    scene.setColorMode('tier')
    const byTier = colorOf(10)
    expect(byTier).not.toEqual(byStatus)
    scene.setColorMode('tier', 'vip_box')
    expect(data.layout.tier[10]).not.toBe(tierCode('vip_box'))
    expect(colorOf(10)[0]!).toBeLessThan(0.05) // a non-VIP seat is dimmed
    const vipSeat = data.layout.tier.findIndex((t) => t === tierCode('vip_box'))
    expect(vipSeat).toBeGreaterThanOrEqual(0)
    expect(colorOf(vipSeat)[0]!).toBeGreaterThan(0.2) // the VIP purple stays lit
    scene.setColorMode('status')
  })

  it('highlights the hovered and selected seat, and restores their colours', () => {
    const scene = make()
    scene.setColorMode('status')
    const seat = 4321
    const ref = scene.chunkPlan.chunks[scene.chunkPlan.chunkOfSeat[seat]!]!
    const read = (): number[] => {
      const a = scene.seatMeshes[ref.id]!.instanceColor!.array
      const i = (seat - ref.start) * 3
      return [a[i]!, a[i + 1]!, a[i + 2]!]
    }
    const base = read()
    scene.setHover(seat)
    const hovered = read()
    expect(hovered).not.toEqual(base)
    scene.setSelected(seat)
    const selected = read()
    expect(selected[0]!).toBeGreaterThan(2)
    scene.setHover(-1)
    expect(read()).toEqual(selected) // selection survives the hover ending
    scene.setSelected(-1)
    expect(read()).toEqual(base)
  })

  it('shows a marker only while a seat is selected', () => {
    const scene = make()
    const marker = scene.root.children.at(-1)!
    expect(marker.visible).toBe(false)
    scene.setSelected(100)
    expect(marker.visible).toBe(true)
    expect(marker.position.x).toBeCloseTo(data.layout.positionsMm[300]! / 1000, 3)
    scene.updateMarkerScale(200)
    scene.setSelected(-1)
    expect(marker.visible).toBe(false)
  })

  it('toggles only the roof group', () => {
    const scene = make()
    expect(scene.roof.visible).toBe(true)
    const render = vi.fn()
    scene.requestRender = render
    scene.setRoofVisible(false)
    expect(scene.roof.visible).toBe(false)
    expect(render).toHaveBeenCalled()
    const named = scene.root.children.filter((c) =>
      ['seats', 'court', 'bowl', 'boxes', 'shell'].includes(c.name),
    )
    expect(named.map((c) => c.name).sort()).toEqual(['bowl', 'boxes', 'court', 'seats', 'shell'])
    for (const group of named) expect(group.visible).toBe(true)
    scene.setRoofVisible(true)
  })
})

describe('stadium scene: picking through the scene', () => {
  it('picks a seat looked at from the default elevated view and maps it to its stable code', () => {
    const scene = make()
    const seat = 3000 // lower bowl
    const target = new Vector3(
      scene.seatWorld.pickCentres[seat * 3],
      scene.seatWorld.pickCentres[seat * 3 + 1],
      scene.seatWorld.pickCentres[seat * 3 + 2],
    )
    const origin = new Vector3(-60, 55, 70)
    const dir = target.clone().sub(origin).normalize()
    const picked = scene.pickSeat(origin, dir, 0.002)
    expect(picked).toBe(seat)
    expect(seatCodeAt(data.layout, picked)).toBe(seatCodeAt(data.layout, seat))
  })

  it('does not pick a seat hidden behind the exterior shell', () => {
    const scene = make()
    const seat = 5000
    const target = new Vector3(
      scene.seatWorld.pickCentres[seat * 3],
      scene.seatWorld.pickCentres[seat * 3 + 1],
      scene.seatWorld.pickCentres[seat * 3 + 2],
    )
    // A camera low outside the stadium, on the far side of the seat, looking through the wall.
    const outward = new Vector3(target.x, 0, target.z).normalize()
    const origin = new Vector3(target.x, 2, target.z).addScaledVector(outward, 60)
    const dir = target.clone().sub(origin).normalize()
    expect(scene.pickSeat(origin, dir, 0)).not.toBe(seat)
  })
})

describe('seat level of detail (chunk-level LOD)', () => {
  it('draws every chunk as the 10-triangle wedge from the default overview distance', () => {
    const scene = make()
    const full = scene.liveSeatTriangles
    expect(full).toBe(scene.stats.chairTriangles * 11588) // starts at full detail
    scene.updateLod({ x: -100, y: 100, z: 130 })
    expect(scene.liveSeatTriangles).toBe(scene.stats.farChairTriangles * 11588)
    expect(scene.stats.farChairTriangles).toBe(10)
    expect(scene.liveSeatTriangles).toBeLessThan(full / 3)
    const geometries = new Set(scene.seatMeshes.map((m) => m.geometry))
    expect(geometries.size).toBe(1)
  })

  it('keeps the full chair for chunks near the camera and the wedge for the rest', () => {
    const scene = make()
    scene.updateLod({ x: -45, y: 8, z: 0 }) // against the west stand
    const near = scene.seatMeshes.filter((m) => m.geometry.getAttribute('position').count > 30)
    const far = scene.seatMeshes.filter((m) => m.geometry.getAttribute('position').count <= 30)
    expect(near.length).toBeGreaterThan(5)
    expect(far.length).toBeGreaterThan(5)
    expect(near.length + far.length).toBe(scene.seatMeshes.length)
    // The chunks that are near are physically close to that camera.
    for (const mesh of near) {
      const c = mesh.boundingSphere!.center
      expect(Math.hypot(c.x + 45, c.y - 8, c.z) - mesh.boundingSphere!.radius).toBeLessThan(
        QUALITY_PRESETS.balanced.lodNearDistance * 1.1,
      )
    }
  })

  it('does not flicker: inside the hysteresis band a chunk keeps its current detail', () => {
    const scene = make()
    const mesh = scene.seatMeshes[0]!
    const c = mesh.boundingSphere!.center
    const r = mesh.boundingSphere!.radius
    const near = QUALITY_PRESETS.balanced.lodNearDistance
    const at = (edge: number) => ({ x: c.x + (r + edge), y: c.y, z: c.z })
    scene.updateLod(at(near * 0.5)) // clearly near -> full
    const full = mesh.geometry
    scene.updateLod(at(near * 1.04)) // inside the band: stays full
    expect(mesh.geometry).toBe(full)
    scene.updateLod(at(near * 1.5)) // clearly far -> wedge
    const wedge = mesh.geometry
    expect(wedge).not.toBe(full)
    scene.updateLod(at(near * 0.96)) // inside the band: stays wedge
    expect(mesh.geometry).toBe(wedge)
  })

  it('never changes instance counts, matrices or seat mapping', () => {
    const scene = make()
    const before = scene.seatMeshes.map((m) => [m.count, m.instanceMatrix.array[12]])
    scene.updateLod({ x: -100, y: 100, z: 130 })
    scene.updateLod({ x: -45, y: 8, z: 0 })
    expect(scene.seatMeshes.map((m) => [m.count, m.instanceMatrix.array[12]])).toEqual(before)
    expect(scene.seatMeshes.reduce((n, m) => n + m.count, 0)).toBe(11588)
  })

  it('disposes the far-distance geometry with the scene', () => {
    const scene = new StadiumScene(data, QUALITY_PRESETS.low)
    scene.updateLod({ x: -100, y: 100, z: 130 })
    const wedge = scene.seatMeshes[0]!.geometry
    const spy = vi.fn()
    wedge.addEventListener('dispose', spy)
    scene.dispose()
    expect(spy).toHaveBeenCalledTimes(1)
  })
})

describe('Three.js resource cleanup', () => {
  it('disposes every geometry, material and instanced mesh it created, exactly once', () => {
    const scene = new StadiumScene(data, QUALITY_PRESETS.low)
    const geometries = new Set<BufferGeometry>()
    const materials = new Set<Material>()
    scene.root.traverse((object) => {
      const mesh = object as { geometry?: BufferGeometry; material?: Material | Material[] }
      if (mesh.geometry) geometries.add(mesh.geometry)
      if (mesh.material) {
        for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
          materials.add(m)
      }
    })
    expect(geometries.size).toBeGreaterThan(30)
    expect(materials.size).toBeGreaterThan(20)

    const geometrySpies = [...geometries].map((g) => {
      const spy = vi.fn()
      g.addEventListener('dispose', spy)
      return spy
    })
    const materialSpies = [...materials].map((m) => {
      const spy = vi.fn()
      m.addEventListener('dispose', spy)
      return spy
    })
    const meshDisposed = vi.fn()
    for (const mesh of scene.seatMeshes) mesh.addEventListener('dispose', meshDisposed)

    scene.dispose()
    scene.dispose() // idempotent

    for (const spy of geometrySpies) expect(spy).toHaveBeenCalledTimes(1)
    for (const spy of materialSpies) expect(spy).toHaveBeenCalledTimes(1)
    expect(meshDisposed).toHaveBeenCalledTimes(scene.seatMeshes.length)
    expect(scene.isDisposed).toBe(true)
    expect(scene.root.children).toHaveLength(0)
    // After disposal state changes are ignored instead of touching freed buffers.
    scene.setHover(5)
    expect(scene.hoveredIndex).toBe(-1)
  })
})

describe('quality presets', () => {
  it('scales chair detail, pixel ratio and shadows from high to low', () => {
    const { high, balanced, low } = QUALITY_PRESETS
    expect(high.dprMax).toBeGreaterThan(balanced.dprMax)
    expect(balanced.dprMax).toBeGreaterThan(low.dprMax)
    expect(high.shadows).toBe(true)
    expect(balanced.shadows).toBe(false)
    expect(low.shadows).toBe(false)
    expect(low.maxInstancesPerChunk).toBeLessThanOrEqual(512)
  })

  it('defaults to balanced, and to low only on small touch screens', () => {
    expect(defaultQuality({ coarsePointer: false, viewportWidth: 1440 })).toBe('balanced')
    expect(defaultQuality({ coarsePointer: true, viewportWidth: 390 })).toBe('low')
    expect(defaultQuality({ coarsePointer: true, viewportWidth: 1100 })).toBe('balanced')
    expect(defaultQuality({ coarsePointer: false, viewportWidth: 390 })).toBe('balanced')
  })
})
