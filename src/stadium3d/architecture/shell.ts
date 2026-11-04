import { frameAtU, pointsAlongRing, ribbon, sweepRing } from '../ring'
import type { ArchitectureContext } from './parts'

/** Height of the exterior wall above the court level, metres. */
export const SHELL_HEIGHT = 27.5

/**
 * Exterior shell: a faceted, slightly battered wall with vertical fins, two neon structural bands,
 * lit entrance doorways and a dark plaza. It is the silhouette of the arena seen from outside and
 * the back wall of the upper concourse seen from inside.
 */
export function addShell(ctx: ArchitectureContext): void {
  const { parts, ring, curve, detail } = ctx
  const s = ctx.shellInner
  const top = SHELL_HEIGHT

  // Outer face profile: leans inward as it rises.
  const outer: readonly (readonly [number, number])[] = [
    [s + 4.0, -0.05],
    [s + 2.2, 8],
    [s + 1.0, 18],
    [s + 0.6, top],
  ]
  sweepRing(parts.get('shell', 'shell'), ring, outer)
  sweepRing(parts.get('shell', 'shell'), ring, [
    [s + 0.6, top],
    [s - 0.05, top],
  ])
  // Inner face seen from the upper concourse.
  const last = ctx.tiers[ctx.tiers.length - 1]
  sweepRing(parts.get('shell', 'wall'), ring, [
    [s, last?.floorLast ?? 0],
    [s, top],
  ])

  // Offset of the outer face at a given height (piecewise linear along the profile).
  const outerAt = (y: number): number => {
    for (let i = 0; i + 1 < outer.length; i++) {
      const a = outer[i]!
      const b = outer[i + 1]!
      if (y <= b[1]) return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])
    }
    return outer[outer.length - 1]![0]
  }

  // Neon structural bands.
  for (const y of [9, 21]) {
    sweepRing(parts.get('shell', 'neon'), ring, [
      [outerAt(y) + 0.06, y - 0.18],
      [outerAt(y) + 0.06, y + 0.18],
    ])
  }

  // Vertical fins following the batter.
  const finSpacing = detail === 'high' ? 3.4 : detail === 'medium' ? 5 : 8
  const fins = parts.get('shell', 'shellRib')
  for (const base of pointsAlongRing(curve, 0, finSpacing)) {
    // Re-anchor on the reference curve at this position so offsets are measured from it.
    const frame = { x: base.x, z: base.z, nx: base.nx, nz: base.nz }
    for (let i = 0; i + 1 < outer.length; i++) {
      const a = outer[i]!
      const b = outer[i + 1]!
      ribbon(fins, frame, [a[0] + 0.28, a[1]], [b[0] + 0.28, b[1]], 0.22)
    }
  }

  // Lit entrance doorways at ground level.
  const doors = detail === 'low' ? 8 : 16
  const glow = parts.get('shell', 'portalGlow')
  for (let i = 0; i < doors; i++) {
    const frame = frameAtU(curve, (i + 0.5) / doors, 0)
    ribbon(glow, frame, [outerAt(0.2) + 0.3, 0.2], [outerAt(4.8) + 0.3, 4.8], 2.0)
  }

  // Plaza: a dark disc under and around the venue.
  const plaza = parts.get('shell', 'ground')
  const radius = Math.max(150, (last?.outer ?? 40) * 3.6)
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
