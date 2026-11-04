import { pointsAlongRing, ribbon, yawOfNormal } from '../ring'
import { ParamRing, SHELL_END_HEIGHT_M, SHELL_SIDE_HEIGHT_M, loftParams } from '../shell-shape'
import type { ArchitectureContext } from './parts'

/** Wall height along the long sides (kept for the roof's mast and ring heights). */
export const SHELL_HEIGHT = SHELL_SIDE_HEIGHT_M
export { SHELL_END_HEIGHT_M }

/** Outer face profile as (offset behind the inner face, fraction of the wall height). */
const OUTER_PROFILE: readonly (readonly [number, number])[] = [
  [4.0, 0],
  [2.2, 0.29],
  [1.0, 0.65],
  [0.6, 1],
]

/** Offset of the outer face at a height fraction (piecewise linear along the profile). */
function outerAt(fraction: number): number {
  for (let i = 0; i + 1 < OUTER_PROFILE.length; i++) {
    const a = OUTER_PROFILE[i]!
    const b = OUTER_PROFILE[i + 1]!
    if (fraction <= b[1]) return a[0] + ((b[0] - a[0]) * (fraction - a[1])) / (b[1] - a[1])
  }
  return OUTER_PROFILE[OUTER_PROFILE.length - 1]![0]
}

/** Spacing of the pilasters on the rear wall, metres. */
export const PILASTER_SPACING_M = 12.5

/**
 * Building envelope: the rear walls behind the upper tier, the exterior shell and the plaza.
 *
 * The wall follows the rounded-rectangle ENVELOPE curve (src/stadium3d/shell-shape.ts), not the
 * seat-following offset, and is taller behind the end stands than along the long sides. A concourse
 * deck lofted from the last tier's rim out to the wall's base joins the two, so the wall is part of
 * the stand rather than a freestanding ring. The wall's inner face carries pilasters (which frame
 * the advertising panels, see ads.ts), a plinth and a cornice with a neon line; the outer face is
 * battered with fins, two neon bands and lit entrance doorways.
 */
export function addShell(ctx: ArchitectureContext): void {
  const { parts, tiers, shape, detail } = ctx
  const last = tiers[tiers.length - 1]
  const deckY = last?.floorLast ?? 0
  const cornerSegments = detail === 'low' ? 12 : detail === 'medium' ? 18 : 24
  const sring = new ParamRing(shape.curve, loftParams(shape.curve, cornerSegments))
  const bring = new ParamRing(ctx.curve, loftParams(ctx.curve, cornerSegments))
  const n = sring.count
  const heights = Array.from({ length: n }, (_, i) => shape.heightAt(sring.frame(i).x))

  // Deck: the round upper rim (seat-following curve) to the wall base on the envelope curve.
  const deck = parts.get('bowl', 'deck')
  if (last) {
    for (let i = 0; i + 1 < n; i++) {
      const a0 = bring.frame(i, last.outer)
      const a1 = bring.frame(i + 1, last.outer)
      const b0 = sring.frame(i)
      const b1 = sring.frame(i + 1)
      deck.quad([a0.x, deckY, a0.z], [b0.x, deckY, b0.z], [b1.x, deckY, b1.z], [a1.x, deckY, a1.z])
    }
  }

  // Sweeps a profile whose heights vary with position along the ring.
  const sweep = (
    material: Parameters<typeof parts.get>[1],
    group: Parameters<typeof parts.get>[0],
    profile: (i: number) => readonly (readonly [number, number])[],
  ): void => {
    const b = parts.get(group, material)
    for (let i = 0; i + 1 < n; i++) {
      const p0 = profile(i)
      const p1 = profile(i + 1)
      for (let j = 0; j + 1 < p0.length; j++) {
        const a0 = sring.frame(i, p0[j]![0])
        const a1 = sring.frame(i, p0[j + 1]![0])
        const c0 = sring.frame(i + 1, p1[j]![0])
        const c1 = sring.frame(i + 1, p1[j + 1]![0])
        b.quad(
          [a0.x, p0[j]![1], a0.z],
          [a1.x, p0[j + 1]![1], a1.z],
          [c1.x, p1[j + 1]![1], c1.z],
          [c0.x, p1[j]![1], c0.z],
        )
      }
    }
  }

  // Rear wall, inner face (seen from the stands), with plinth and cornice.
  sweep('shell', 'shell', (i) => [
    [0, deckY],
    [0, heights[i]!],
  ])
  sweep('shellRib', 'shell', () => [
    [-0.45, deckY],
    [-0.45, deckY + 1.1],
    [0, deckY + 1.1],
  ])
  sweep('shellRib', 'shell', (i) => [
    [0, heights[i]! - 1.5],
    [-0.6, heights[i]! - 1.5],
    [-0.6, heights[i]!],
    [0.6, heights[i]!],
  ])
  sweep('neon', 'shell', (i) => [
    [-0.62, heights[i]! - 1.0],
    [-0.62, heights[i]! - 0.8],
  ])

  // Pilasters: vertical piers on the inner face, taller behind the end stands.
  const pilasters = parts.get('shell', 'shellRib')
  for (const f of pointsAlongRing(shape.curve, 0, PILASTER_SPACING_M, 0.5)) {
    const top = shape.heightAt(f.x)
    const mid = (deckY + top) / 2
    pilasters.box(
      f.x - 0.4 * f.nx,
      mid,
      f.z - 0.4 * f.nz,
      0.7,
      (top - deckY) / 2,
      0.4,
      yawOfNormal(f),
      { bottom: false },
    )
  }

  // Outer face: battered, leaning inward as it rises; heights follow the wall.
  sweep('shell', 'shell', (i) =>
    OUTER_PROFILE.map(([o, f]) => [o, f === 0 ? -0.05 : f * heights[i]!]),
  )
  sweep('shell', 'shell', (i) => [
    [0.6, heights[i]!],
    [0, heights[i]!],
  ])
  for (const f of [0.327, 0.764]) {
    sweep('neon', 'shell', (i) => [
      [outerAt(f) + 0.06, f * heights[i]! - 0.18],
      [outerAt(f) + 0.06, f * heights[i]! + 0.18],
    ])
  }

  // Vertical fins following the batter.
  const finSpacing = detail === 'high' ? 3.4 : detail === 'medium' ? 5 : 8
  const fins = parts.get('shell', 'shellRib')
  for (const frame of pointsAlongRing(shape.curve, 0, finSpacing)) {
    const h = shape.heightAt(frame.x)
    for (let i = 0; i + 1 < OUTER_PROFILE.length; i++) {
      const a = OUTER_PROFILE[i]!
      const b = OUTER_PROFILE[i + 1]!
      ribbon(fins, frame, [a[0] + 0.28, a[1] === 0 ? 0 : a[1] * h], [b[0] + 0.28, b[1] * h], 0.22)
    }
  }

  // Lit entrance doorways at ground level.
  const doors = detail === 'low' ? 8 : 16
  const glow = parts.get('shell', 'portalGlow')
  const doorSpacing = shape.curve.length / doors
  for (const frame of pointsAlongRing(shape.curve, 0, doorSpacing, 0.5)) {
    const h = shape.heightAt(frame.x)
    ribbon(glow, frame, [outerAt(0.2 / h) + 0.3, 0.2], [outerAt(4.8 / h) + 0.3, 4.8], 2.0)
  }

  // Plaza: a dark disc under and around the venue.
  const plaza = parts.get('shell', 'ground')
  const radius = Math.max(150, shape.halfX * 2.6)
  const segments = 64
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2
    const a1 = ((i + 1) / segments) * Math.PI * 2
    plaza.tri(
      [0, -0.09, 0],
      [Math.cos(a1) * radius, -0.09, Math.sin(a1) * radius],
      [Math.cos(a0) * radius, -0.09, Math.sin(a0) * radius],
    )
  }
}
