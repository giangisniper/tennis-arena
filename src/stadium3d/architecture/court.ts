import { SERVICE_LINE_DISTANCE_M, SINGLES_WIDTH_M } from '@/domain/venue/court'
import type { MeshBuilder } from '../mesh-builder'
import { sweepRing } from '../ring'
import { courtDeckHeight } from '../tiers'
import type { ArchitectureContext } from './parts'

const LINE_Y = 0.045
const SURFACE_Y = 0.025
const LINE_WIDTH = 0.08

/** A flat rectangle on the court at height y, from (x0, z0) to (x1, z1). */
function flatRect(b: MeshBuilder, x0: number, z0: number, x1: number, z1: number, y: number): void {
  b.quad([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1])
}

/** A line of constant width centred on a segment parallel to the X or Z axis. */
function line(b: MeshBuilder, x0: number, z0: number, x1: number, z1: number): void {
  const h = LINE_WIDTH / 2
  if (x0 === x1) flatRect(b, x0 - h, Math.min(z0, z1), x0 + h, Math.max(z0, z1), LINE_Y)
  else flatRect(b, Math.min(x0, x1), z0 - h, Math.max(x0, x1), z0 + h, LINE_Y)
}

/**
 * The playing area: ITF-proportioned court (23.77 m x 10.97 m, long axis along X), a darker
 * run-off apron out to the first seats, a low barrier, the net, posts and an umpire chair.
 * Nothing carries text, logos or sponsor marks.
 */
export function addCourt(ctx: ArchitectureContext): void {
  const { parts, ring, venue, tiers, spec } = ctx
  const hx = venue.court.lengthM / 2
  const hz = venue.court.widthM / 2
  const deckY = courtDeckHeight(spec)

  // Run-off apron: the area inside the reference curve, as a fan from the centre.
  // The raised-stands candidate shows the US Open style green run-off round the blue court.
  const runoff = ctx.raised ? 'courtRunoff' : 'courtApron'
  const apron = parts.get('court', runoff)
  const edge = ring.points(0)
  for (let i = 0; i + 1 < ring.us.length; i++) {
    apron.tri([0, 0, 0], [edge.x[i]!, 0, edge.z[i]!], [edge.x[i + 1]!, 0, edge.z[i + 1]!])
  }

  // Deck under the courtside seats, from the apron out to the front of the first raised tier.
  const raised = tiers.find((t) => t.band.zone !== 'courtside')
  const first = tiers[0]
  const deckEnd = raised?.inner ?? (first ? first.outer + 0.2 : 2)
  sweepRing(parts.get('court', runoff), ring, [
    [0, deckY],
    [deckEnd, deckY],
  ])

  // Court surface and markings.
  flatRect(parts.get('court', 'courtSurface'), -hx, -hz, hx, hz, SURFACE_Y)
  const lines = parts.get('court', 'courtLine')
  const hs = SINGLES_WIDTH_M / 2
  line(lines, -hx, -hz, hx, -hz) // doubles sidelines
  line(lines, -hx, hz, hx, hz)
  line(lines, -hx, -hs, hx, -hs) // singles sidelines
  line(lines, -hx, hs, hx, hs)
  line(lines, -hx, -hz, -hx, hz) // baselines
  line(lines, hx, -hz, hx, hz)
  line(lines, -SERVICE_LINE_DISTANCE_M, -hs, -SERVICE_LINE_DISTANCE_M, hs) // service lines
  line(lines, SERVICE_LINE_DISTANCE_M, -hs, SERVICE_LINE_DISTANCE_M, hs)
  line(lines, -SERVICE_LINE_DISTANCE_M, 0, SERVICE_LINE_DISTANCE_M, 0) // centre service line
  flatRect(lines, -hx, -0.05, -hx + 0.2, 0.05, LINE_Y) // centre marks
  flatRect(lines, hx - 0.2, -0.05, hx, 0.05, LINE_Y)

  // Net (across the court at x = 0), posts 0.914 m outside the doubles sidelines.
  const postZ = hz + 0.914
  const net = parts.get('court', 'net')
  net.box(0, 0.46, 0, 0.012, 0.46, postZ, 0, { bottom: false })
  parts.get('court', 'netTape').box(0, 0.93, 0, 0.03, 0.035, postZ, 0, { bottom: false })
  const posts = parts.get('court', 'rail')
  for (const side of [-1, 1])
    posts.box(0, 0.54, side * postZ, 0.06, 0.54, 0.06, 0, { bottom: false })

  // Umpire chair on the south side of the net.
  const chair = parts.get('court', 'rail')
  const cz = hz + 1.3
  for (const dx of [-0.35, 0.35]) {
    for (const dz of [-0.3, 0.3])
      chair.box(dx, 1.05, cz + dz, 0.03, 1.05, 0.03, 0, { bottom: false })
  }
  parts.get('court', 'structure').box(0, 2.15, cz, 0.45, 0.05, 0.4, 0, { bottom: false })
  parts.get('court', 'structure').box(0, 2.55, cz + 0.36, 0.45, 0.4, 0.04, 0, { bottom: false })

  // Low barrier round the playing area (dark LED-board look, deliberately blank). The candidate
  // court surround (court-surround.ts) replaces it with a variable-height wall.
  if (ctx.courtSurround === 'candidate') return
  const base = deckY
  sweepRing(parts.get('court', 'ledBoard'), ring, [
    [0.06, base],
    [0.06, base + 0.95],
    [0.18, base + 0.95],
    [0.18, base],
  ])
}
