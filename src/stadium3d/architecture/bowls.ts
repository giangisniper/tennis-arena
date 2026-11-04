import { frameAtU, pointsAlongRing, ribbon, sweepRect, sweepRing, yawOfNormal } from '../ring'
import type { TierGeometry } from '../tiers'
import type { ArchitectureContext } from './parts'

/** Width of an aisle (matches the layout spec's aisle gap) and the lift that stops z-fighting. */
const AISLE_LIFT = 0.012
const RAIL_HEIGHT = 1.05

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
  const { parts, ring, tiers } = ctx
  const treads = parts.get('bowl', 'tread')
  const risers = parts.get('bowl', 'riser')
  const walls = parts.get('bowl', 'wall')
  const decks = parts.get('bowl', 'deck')

  tiers.forEach((tier, k) => {
    const below: TierGeometry | undefined = tiers[k - 1]

    // Stepped terrace.
    for (let r = 0; r < tier.rows; r++) {
      const y = tier.floor(r)
      sweepRing(treads, ring, [
        [tier.rowFront(r), y],
        [tier.rowBack(r), y],
      ])
      if (r > 0) {
        sweepRing(risers, ring, [
          [tier.rowFront(r), tier.floor(r - 1)],
          [tier.rowFront(r), y],
        ])
      }
    }

    // Concourse deck behind the tier below and the wall that rises to this tier's first row.
    if (below && below.band.zone !== 'courtside') {
      sweepRing(decks, ring, [
        [below.outer, below.floorLast],
        [tier.inner, below.floorLast],
      ])
    }
    if (below) {
      const bottom = below.band.zone === 'courtside' ? below.floorFirst : below.floorLast
      sweepRing(walls, ring, [
        [tier.inner, bottom],
        [tier.inner, tier.floorFirst],
      ])
      addTierEdge(ctx, tier, bottom)
    }

    addAisles(ctx, tier)
    if (tier.band.zone !== 'suite' && below) addRail(ctx, tier)
  })

  // Deck behind the last tier, out to the exterior shell.
  const last = tiers[tiers.length - 1]
  if (last) {
    sweepRing(decks, ring, [
      [last.outer, last.floorLast],
      [ctx.shellInner, last.floorLast],
    ])
  }
}

/** Neon line along the top of a tier wall, and warm doorways at every other aisle. */
function addTierEdge(ctx: ArchitectureContext, tier: TierGeometry, wallBottom: number): void {
  const { parts, ring } = ctx
  if (tier.band.zone !== 'suite') {
    sweepRing(parts.get('bowl', 'neon'), ring, [
      [tier.inner - 0.03, tier.floorFirst - 0.16],
      [tier.inner - 0.03, tier.floorFirst - 0.04],
    ])
  }
  if (tier.band.zone !== 'middle' && tier.band.zone !== 'upper') return

  const wallHeight = tier.floorFirst - wallBottom
  const doorHeight = Math.min(2.5, wallHeight - 0.3)
  if (doorHeight <= 0.5) return
  const glow = parts.get('bowl', 'portalGlow')
  const boundaries = bandBoundaries(ctx, tier.band.id)
  boundaries.forEach((u, i) => {
    if (i % 2 !== 0) return
    const frame = frameAtU(ctx.curve, u, 0)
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
  for (const u of bandBoundaries(ctx, tier.band.id)) {
    const frame = frameAtU(ctx.curve, u, 0)
    for (let r = 0; r < tier.rows; r++) {
      const y = tier.floor(r) + AISLE_LIFT
      ribbon(strips, frame, [tier.rowFront(r), y], [tier.rowBack(r), y], aisleWidth / 2)
      if (r > 0) {
        ribbon(
          strips,
          frame,
          [tier.rowFront(r) + AISLE_LIFT, tier.floor(r - 1) + AISLE_LIFT],
          [tier.rowFront(r) + AISLE_LIFT, y],
          aisleWidth / 2,
        )
      }
    }
  }
}

/** Slim handrail along the front of a tier, with posts. */
function addRail(ctx: ArchitectureContext, tier: TierGeometry): void {
  const { parts, ring, curve, detail } = ctx
  const offset = tier.inner + 0.05
  const top = tier.floorFirst + RAIL_HEIGHT
  const rail = parts.get('bowl', 'rail')
  sweepRect(rail, ring, offset, top, 0.025, 0.025)
  if (detail === 'low') return
  const spacing = detail === 'high' ? 2.4 : 3.6
  for (const frame of pointsAlongRing(curve, offset, spacing)) {
    rail.box(
      frame.x,
      tier.floorFirst + RAIL_HEIGHT / 2,
      frame.z,
      0.025,
      RAIL_HEIGHT / 2,
      0.025,
      yawOfNormal(frame),
      {
        bottom: false,
      },
    )
  }
}
