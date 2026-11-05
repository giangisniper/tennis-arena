import type { VenueDefinition } from '@/domain/venue/definition'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import { addAdSurfaces, type AdSurface } from './ads'
import { addBowls } from './bowls'
import { addBoxes } from './boxes'
import { addCourt } from './court'
import { addCourtSurround } from './court-surround'
import {
  createContext,
  type ArchPart,
  type ArchitectureDetail,
  type CourtSurround,
  type RaisedStandsOptions,
} from './parts'
import { addRoof } from './roof'
import { addShell } from './shell'

export type { AdSurface }
export type { CourtSurround, RaisedStandsOptions }
export type { ArchGroup, ArchPart, ArchitectureDetail, MaterialKey } from './parts'

/**
 * Builds the venue's architecture procedurally from its definition and layout spec: court, bowls,
 * suite-level boxes, exterior shell and the roof structure. Pure typed-array output (no Three.js),
 * so it is deterministic and testable in Node. A replacement GLB (docs/venue-asset-spec.md) swaps
 * this module's output; seats, identities and layout are untouched either way.
 */
export interface ArchitectureModel {
  readonly parts: ArchPart[]
  /** Advertising surfaces (neutral, sponsor-ready), in deterministic order. */
  readonly adSurfaces: readonly AdSurface[]
}

export function buildArchitectureModel(
  venue: VenueDefinition,
  spec: LayoutSpec,
  detail: ArchitectureDetail = 'high',
  courtSurround: CourtSurround = 'approved',
  raised?: RaisedStandsOptions,
): ArchitectureModel {
  const ctx = createContext(venue, spec, detail, courtSurround, raised)
  addCourt(ctx)
  addBowls(ctx)
  addBoxes(ctx)
  addShell(ctx)
  addRoof(ctx)
  addAdSurfaces(ctx)
  addCourtSurround(ctx) // after the ad surfaces, so existing ids and vertex ranges never move
  return { parts: ctx.parts.toParts(), adSurfaces: ctx.ads }
}

export function buildArchitecture(
  venue: VenueDefinition,
  spec: LayoutSpec,
  detail: ArchitectureDetail = 'high',
): ArchPart[] {
  return buildArchitectureModel(venue, spec, detail).parts
}
