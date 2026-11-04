import type { VenueDefinition } from '@/domain/venue/definition'
import type { LayoutSpec } from '@/domain/venue/layout-spec'
import { addBowls } from './bowls'
import { addBoxes } from './boxes'
import { addCourt } from './court'
import { createContext, type ArchPart, type ArchitectureDetail } from './parts'
import { addRoof } from './roof'
import { addShell } from './shell'

export type { ArchGroup, ArchPart, ArchitectureDetail, MaterialKey } from './parts'

/**
 * Builds the venue's architecture procedurally from its definition and layout spec: court, bowls,
 * suite-level boxes, exterior shell and the roof structure. Pure typed-array output (no Three.js),
 * so it is deterministic and testable in Node. A replacement GLB (docs/venue-asset-spec.md) swaps
 * this module's output; seats, identities and layout are untouched either way.
 */
export function buildArchitecture(
  venue: VenueDefinition,
  spec: LayoutSpec,
  detail: ArchitectureDetail = 'high',
): ArchPart[] {
  const ctx = createContext(venue, spec, detail)
  addCourt(ctx)
  addBowls(ctx)
  addBoxes(ctx)
  addShell(ctx)
  addRoof(ctx)
  return ctx.parts.toParts()
}
