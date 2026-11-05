import { frameAtU, pointsAlongRing, ribbon, yawOfNormal } from '../ring'
import { sweepRectY, sweepRingY } from './lifted'
import type { TierGeometry } from '../tiers'
import type { ArchitectureContext } from './parts'

/** Width of an aisle (matches the layout spec's aisle gap) and the lift that stops z-fighting. */
const AISLE_LIFT = 0.012
const RAISED_AISLE_LIFT = 0.025
export const RAIL_HEIGHT = 1.05

/** Unique section boundaries (curve parameter u) of one band, in ascending order. */
export function bandBoundaries(ctx: ArchitectureContext, bandId: string): number[] {
  const set = new Set<number>()
  for (const section of ctx.venue.sections) {
    if (section.bandId === bandId) set.add(section.span.u0)
  }
  return [...set].sort((a, b) => a - b)
}

/**
 * Terraces, tier walls, concourse decks, aisle stairs, rails, neon tier edges and doorways for every
 * seating band, all derived from the layout spec so they stay concentric with the seats.
 *
 *   courtside | wall | lower bowl | wall + deck | suite level | wall + deck | middle | ... | upper
 *
 * A tier stands on a stepped terrace (one tread and one riser per row). Between two tiers the lower
 * one ends in a flat concourse deck and the upper one starts with a wall, which is also where
 * the lit doorways (vomitories) and neon tier edges go.
 */
export function addBowls(ctx: ArchitectureContext): void {
  const { parts, ring, tiers, heights } = ctx
  const treads = parts.get('bowl', 'tread')
  const risers = parts.get('bowl', 'riser')
  const walls = parts.get('bowl', 'wall')
  const decks = parts.get('bowl', 'deck')

  tiers.forEach((tier, k) => {
    const below: TierGeometry | undefined = tiers[k - 1]

    // Stepped terrace (heights follow the end-stand lift, one array per row).
    for (let r = 0; r < tier.rows; r++) {
      const y = heights.fn(tier, r)
      sweepRingY(treads, ring, [
        [tier.rowFront(r), y],
        [tier.rowBack(r), y],
      ])
      if (r > 0) {
        sweepRingY(risers, ring, [
          [tier.rowFront(r), heights.fn(tier, r - 1)],
          [tier.rowFront(r), y],
        ])
      }
    }

    // Concourse deck behind the tier below and the wall that rises to this tier's first row.
    if (below && below.band.zone !== 'courtside') {
      const deckY = heights.fn(below, below.rows - 1)
      sweepRingY(decks, ring, [
        [below.outer, deckY],
        [tier.inner, deckY],
      ])
    } else if (below && below.raised) {
      // A raised courtside platform: its promenade continues at platform height to the next tier's wall,
      // so there is no drop between them.
      const deckY = heights.fn(below, 0)
      sweepRingY(decks, ring, [
        [below.outer, deckY],
        [tier.inner, deckY],
      ])
    }
    if (below) {
      const bottom =
        below.band.zone === 'courtside' ? heights.fn(below, 0) : heights.fn(below, below.rows - 1)
      sweepRingY(walls, ring, [
        [tier.inner, bottom],
        [tier.inner, heights.fn(tier, 0)],
      ])
      addTierEdge(ctx, tier, below)
    }

    addAisles(ctx, tier)
    if (tier.band.zone !== 'suite' && below) addRail(ctx, tier)
  })
}

/** Neon line along the top of a tier wall, and warm doorways at every other aisle. */
function addTierEdge(ctx: ArchitectureContext, tier: TierGeometry, below: TierGeometry): void {
  const { parts, ring, heights } = ctx
  if (tier.band.zone !== 'suite') {
    sweepRingY(parts.get('bowl', 'neon'), ring, [
      [tier.inner - 0.03, heights.fn(tier, 0, -0.16)],
      [tier.inner - 0.03, heights.fn(tier, 0, -0.04)],
    ])
  }
  if (tier.band.zone !== 'middle' && tier.band.zone !== 'upper') return

  const belowRow = below.band.zone === 'courtside' ? 0 : below.rows - 1
  const glow = parts.get('bowl', 'portalGlow')
  const boundaries = bandBoundaries(ctx, tier.band.id)
  boundaries.forEach((u, i) => {
    if (i % 2 !== 0) return
    const frame = frameAtU(ctx.curve, u, 0)
    const x = frame.x + tier.inner * (frame.wx ?? frame.nx)
    const wallBottom = below.floorAt(belowRow, x)
    const wallHeight = tier.floorAt(0, x) - wallBottom
    const doorHeight = Math.min(2.5, wallHeight - 0.3)
    if (doorHeight <= 0.5) return
    ribbon(
      glow,
      frame,
      [tier.inner - 0.025, wallBottom + 0.05],
      [tier.inner - 0.025, wallBottom + 0.05 + doorHeight],
      0.9,
    )
  })
}

/** Lighter stair strips down every aisle: one tread and one riser per row. */
function addAisles(ctx: ArchitectureContext, tier: TierGeometry): void {
  const aisleWidth = ctx.spec.aisleM
  const strips = ctx.parts.get('bowl', 'aisle')
  const lift = tier.raised ? RAISED_AISLE_LIFT : AISLE_LIFT
  for (const u of bandBoundaries(ctx, tier.band.id)) {
    const frame = frameAtU(ctx.curve, u, 0)
    const wx = frame.wx ?? frame.nx
    const height = (r: number): number =>
      tier.floorAt(r, frame.x + ((tier.rowFront(r) + tier.rowBack(r)) / 2) * wx) + lift
    for (let r = 0; r < tier.rows; r++) {
      const y = height(r)
      ribbon(strips, frame, [tier.rowFront(r), y], [tier.rowBack(r), y], aisleWidth / 2)
      if (r > 0) {
        ribbon(
          strips,
          frame,
          [tier.rowFront(r) + lift, height(r - 1)],
          [tier.rowFront(r) + lift, y],
          aisleWidth / 2,
        )
      }
    }
  }
}

/** Slim handrail along the front of a tier, with posts. */
function addRail(ctx: ArchitectureContext, tier: TierGeometry): void {
  const { parts, ring, curve, detail, heights } = ctx
  const railHeight = ctx.raised?.railHeightM ?? RAIL_HEIGHT
  const offset = tier.inner + 0.05
  const rail = parts.get('bowl', 'rail')
  sweepRectY(rail, ring, offset, heights.fn(tier, 0, railHeight), 0.025, 0.025)
  if (detail === 'low') return
  const spacing = detail === 'high' ? 2.4 : 3.6
  for (const frame of pointsAlongRing(curve, offset, spacing)) {
    const base = tier.floorAt(0, frame.x)
    rail.box(
      frame.x,
      base + railHeight / 2,
      frame.z,
      0.025,
      railHeight / 2,
      0.025,
      yawOfNormal(frame),
      {
        bottom: false,
      },
    )
  }
}
