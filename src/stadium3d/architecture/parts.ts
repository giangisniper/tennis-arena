import { buildCurve, type PlanCurve } from '@/domain/venue/curve'
import type { VenueDefinition } from '@/domain/venue/definition'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import { MeshBuilder } from '../mesh-builder'
import { RingSampler, ringParameters } from '../ring'
import { HeightField, refineForLift } from './lifted'
import { createShellShape, type ShellShape } from '../shell-shape'
import { tierGeometries, type TierGeometry } from '../tiers'
import type { AdSurface } from './ads'

/** Which part of the venue a piece of geometry belongs to; the roof group is toggled by the HUD. */
export type ArchGroup = 'court' | 'bowl' | 'boxes' | 'shell' | 'roof'

export type MaterialKey =
  | 'courtSurface'
  | 'courtApron'
  | 'courtRunoff'
  | 'courtLine'
  | 'net'
  | 'netTape'
  | 'ledBoard'
  | 'tread'
  | 'riser'
  | 'aisle'
  | 'deck'
  | 'wall'
  | 'structure'
  | 'shell'
  | 'shellRib'
  | 'steel'
  | 'rail'
  | 'neon'
  | 'trimVip'
  | 'trimSponsor'
  | 'portalGlow'
  | 'light'
  | 'ground'
  | 'adLedFace'
  | 'adBillboardFace'
  | 'adFrame'
  | 'adBackdropFace'
  | 'surroundWall'
  | 'surroundTrim'

/** Architecture that hides seats behind it. Rails, trims, lights and the roof do not. */
const OCCLUDING: ReadonlySet<MaterialKey> = new Set([
  'courtApron',
  'courtRunoff',
  'tread',
  'riser',
  'aisle',
  'deck',
  'wall',
  'structure',
  'shell',
  'shellRib',
  'surroundWall',
  'surroundTrim',
])

export interface ArchPart {
  readonly key: string
  readonly group: ArchGroup
  readonly material: MaterialKey
  readonly positions: Float32Array
  /** Texture coordinates, present for advertising faces. */
  readonly uvs?: Float32Array
  readonly occluder: boolean
  readonly triangles: number
}

/** "approved" is the current court perimeter; "candidate" adds the court-surround backdrops (preview). */
export type CourtSurround = 'approved' | 'candidate'

/**
 * Raised end-stand options (candidate): the court-surround wall height behind the baselines, the
 * handrail height, and whether the backdrop foot is a stepped plinth. Absent for the approved venue.
 */
export interface RaisedStandsOptions {
  readonly variant: string
  readonly wallEndHeightM: number
  readonly railHeightM: number
  readonly steppedBackdrop: boolean
}

export type ArchitectureDetail = 'high' | 'medium' | 'low'

/** Shared state while the architecture is built. */
export class PartSet {
  private readonly builders = new Map<
    string,
    { group: ArchGroup; builder: MeshBuilder; material: MaterialKey }
  >()

  get(group: ArchGroup, material: MaterialKey): MeshBuilder {
    const key = `${group}:${material}`
    let entry = this.builders.get(key)
    if (!entry) {
      entry = { group, material, builder: new MeshBuilder() }
      this.builders.set(key, entry)
    }
    return entry.builder
  }

  toParts(): ArchPart[] {
    const parts: ArchPart[] = []
    for (const [key, { group, material, builder }] of this.builders) {
      if (builder.isEmpty) continue
      parts.push({
        key,
        group,
        material,
        positions: builder.toFloat32Array(),
        uvs: builder.toUvFloat32Array(),
        occluder: group !== 'roof' && OCCLUDING.has(material),
        triangles: builder.triangleCount,
      })
    }
    return parts
  }
}

export interface ArchitectureContext {
  readonly venue: VenueDefinition
  readonly spec: LayoutSpec
  readonly curve: PlanCurve
  readonly ring: RingSampler
  readonly tiers: readonly TierGeometry[]
  readonly detail: ArchitectureDetail
  readonly courtSurround: CourtSurround
  readonly raised: RaisedStandsOptions | undefined
  /** Lifted tread heights round the ring (constant when nothing is raised). */
  readonly heights: HeightField
  readonly parts: PartSet
  /** Advertising surfaces registered while the architecture is built. */
  readonly ads: AdSurface[]
  /** Offset of the inner face of the exterior shell (just beyond the last tier). */
  readonly shellInner: number
  /** Envelope curve for the shell, rear walls and roof (independent of the seat-following curve). */
  readonly shape: ShellShape
}

export function createContext(
  venue: VenueDefinition,
  spec: LayoutSpec,
  detail: ArchitectureDetail,
  courtSurround: CourtSurround = 'approved',
  raised?: RaisedStandsOptions,
): ArchitectureContext {
  const curve = buildCurve(
    spec.curve.kind === 'chamfered_rect'
      ? spec.curve
      : { ...spec.curve, samples: Math.min(spec.curve.samples, 2048) },
  )
  const tiers = tierGeometries(spec)
  const last = tiers[tiers.length - 1]
  const shellInner = (last?.outer ?? 12) + 2.2
  const cornerSegments = detail === 'low' ? 12 : detail === 'medium' ? 18 : 24
  const baseUs = ringParameters(curve, cornerSegments)
  const us = raised
    ? refineForLift(curve, baseUs, spec.endLiftStartAbsXM ?? spec.curve.halfLengthM - 3.5, 40)
    : baseUs
  const ring = new RingSampler(curve, us)
  return {
    venue,
    spec,
    curve,
    ring,
    heights: new HeightField(ring),
    raised,
    tiers,
    detail,
    courtSurround,
    parts: new PartSet(),
    ads: [],
    shellInner,
    shape: createShellShape(spec, shellInner),
  }
}
