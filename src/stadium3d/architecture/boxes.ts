import { frameAtU, yawOfNormal } from '../ring'
import { sweepRingY, sweepSpanY } from './lifted'
import type { ArchitectureContext, MaterialKey } from './parts'

const BOX_HEIGHT = 2.5

/** VIP boxes are purple; sponsor-reserved and sponsor prize boxes are magenta. No logos or names. */
function trimFor(tags: readonly string[]): MaterialKey {
  return tags.includes('vip') ? 'trimVip' : 'trimSponsor'
}

/**
 * Hospitality boxes on the suite level: a back wall, a partition between neighbours and a coloured
 * front trim per box. Boxes are deliberately open above so the seats inside stay visible from the
 * elevated default camera; a thin header band reads as the box roof line.
 */
export function addBoxes(ctx: ArchitectureContext): void {
  const suite = ctx.tiers.find((t) => t.band.zone === 'suite')
  if (!suite) return
  const { parts, ring, curve } = ctx
  const front = suite.inner - 0.08
  const back = suite.outer + 0.5
  /** Tread height of the first suite row at plan x (follows the end-stand lift). */
  const y0At = (x: number): number => suite.floorAt(0, x)
  /**
   * Raised stands lift the suite level more than the middle level above it, so the boxes' roof line
   * and back wall are lowered by the difference. That keeps their height relative to the middle
   * tier's first row exactly as in the approved design (0 when nothing is raised), so the raised suites
   * do not stand up into the sightlines of the tiers behind them.
   */
  const middle = ctx.tiers.find((t) => t.band.zone === 'middle')
  const adjAt = (x: number): number =>
    ctx.raised && middle ? middle.liftAt(0, x) - suite.liftAt(0, x) : 0
  const walls = parts.get('boxes', 'structure')

  // Continuous back wall behind all boxes.
  sweepRingY(parts.get('boxes', 'wall'), ring, [
    [back, ctx.heights.fn(suite, suite.rows - 1)],
    [
      back,
      (i) => {
        const x = ring.points(back).x[i]!
        return ctx.heights.row(suite, 0)[i]! + BOX_HEIGHT + 0.3 + adjAt(x)
      },
    ],
  ])

  const boxes = ctx.venue.sections.filter((s) => s.kind === 'box')
  for (const box of boxes) {
    const material = trimFor(box.tags)
    const trim = parts.get('boxes', material)
    const frame = frameAtU(curve, box.span.u0, 0)
    // Partitions run along the section-boundary ray, which tilts on the chamfers of a mitered bowl.
    const wx = frame.wx ?? frame.nx
    const wz = frame.wz ?? frame.nz
    const wLength = Math.hypot(wx, wz)
    const yaw = yawOfNormal({ nx: wx / wLength, nz: wz / wLength })

    // Partition between this box and the previous one.
    const length = ((back - front) / 2) * wLength
    const mid = (back + front) / 2
    const px = frame.x + mid * wx
    const y0 = y0At(px)
    const height = BOX_HEIGHT + adjAt(px)
    walls.box(
      frame.x + mid * wx,
      y0 + height / 2,
      frame.z + mid * wz,
      0.05,
      height / 2,
      length,
      yaw,
      { bottom: false },
    )
    trim.box(frame.x + mid * wx, y0 + height + 0.03, frame.z + mid * wz, 0.08, 0.035, length, yaw, {
      bottom: false,
    })

    // Coloured front trim and header band across the box.
    const steps = Math.max(
      1,
      Math.ceil(((box.span.u1 > box.span.u0 ? box.span.u1 : box.span.u1 + 1) - box.span.u0) * 24),
    )
    sweepSpanY(parts.get('boxes', material), curve, box.span.u0, box.span.u1, steps, [
      [front - 0.02, (x) => y0At(x) + 1.0],
      [front - 0.02, (x) => y0At(x) + 1.07],
    ])
    sweepSpanY(walls, curve, box.span.u0, box.span.u1, steps, [
      [front - 0.05, (x) => y0At(x) + BOX_HEIGHT + adjAt(x) - 0.2],
      [front - 0.05, (x) => y0At(x) + BOX_HEIGHT + adjAt(x) + 0.1],
    ])
    sweepSpanY(parts.get('boxes', material), curve, box.span.u0, box.span.u1, steps, [
      [front - 0.06, (x) => y0At(x) + BOX_HEIGHT + adjAt(x) - 0.2],
      [front - 0.06, (x) => y0At(x) + BOX_HEIGHT + adjAt(x) - 0.14],
    ])
  }
}
