import type { SeatLayoutBody } from '@/domain/seats/layout'

/**
 * Chunk plan: how the venue's seats are split into instanced meshes.
 *
 * Seats are contiguous per section in the layout, so a chunk is a contiguous index range
 * [start, start + count) inside ONE section (a big section is split into equal parts). That makes
 * the mapping between an instance and a seat a single addition:
 *
 *     seatIndex = chunk.start + instanceId
 *
 * and lets each chunk wrap a subarray of the shared matrix and colour buffers with no copying.
 *
 * Instance ids and chunk ids are RENDER indices: they are valid only for the layout (and chunk
 * plan) they were derived from and must never be stored or shown. Seat identity is the seat code;
 * go through `seatCodeAt` (or `describeSeat`) to get it. If the chunk size changes or the layout
 * is regenerated, rebuild the plan: every lookup below stays consistent with the new one.
 */
export interface SeatChunk {
  readonly id: number
  readonly sectionOrdinal: number
  readonly sectionCode: string
  /** First seat index (layout order). */
  readonly start: number
  readonly count: number
}

export interface SeatChunkPlan {
  readonly maxInstancesPerChunk: number
  readonly chunks: readonly SeatChunk[]
  /** Chunk id of every seat, layout order. */
  readonly chunkOfSeat: Uint16Array
}

export const DEFAULT_MAX_INSTANCES_PER_CHUNK = 512

export function planSeatChunks(
  layout: Pick<SeatLayoutBody, 'sections' | 'seatCount'>,
  maxInstancesPerChunk: number = DEFAULT_MAX_INSTANCES_PER_CHUNK,
): SeatChunkPlan {
  if (!Number.isInteger(maxInstancesPerChunk) || maxInstancesPerChunk < 1) {
    throw new RangeError('maxInstancesPerChunk must be a positive integer')
  }
  const chunks: SeatChunk[] = []
  const chunkOfSeat = new Uint16Array(layout.seatCount)
  layout.sections.forEach((section, sectionOrdinal) => {
    if (section.seatCount === 0) return
    const parts = Math.ceil(section.seatCount / maxInstancesPerChunk)
    const size = Math.ceil(section.seatCount / parts)
    for (let offset = 0; offset < section.seatCount; offset += size) {
      const count = Math.min(size, section.seatCount - offset)
      const id = chunks.length
      chunks.push({
        id,
        sectionOrdinal,
        sectionCode: section.code,
        start: section.startIndex + offset,
        count,
      })
      chunkOfSeat.fill(id, section.startIndex + offset, section.startIndex + offset + count)
    }
  })
  if (chunks.length > 0xffff) throw new RangeError('Too many chunks for a Uint16 chunk id')
  return { maxInstancesPerChunk, chunks, chunkOfSeat }
}

/** Seat index of an instance, or -1 if the (chunk, instance) pair does not exist in this plan. */
export function seatIndexOfInstance(
  plan: SeatChunkPlan,
  chunkId: number,
  instanceId: number,
): number {
  const chunk = plan.chunks[chunkId]
  if (!chunk || !Number.isInteger(instanceId) || instanceId < 0 || instanceId >= chunk.count) {
    return -1
  }
  return chunk.start + instanceId
}

/** The (chunk, instance) currently drawing a seat, or undefined for an out-of-range index. */
export function instanceOfSeat(
  plan: SeatChunkPlan,
  seatIndex: number,
): { readonly chunkId: number; readonly instanceId: number } | undefined {
  const chunkId = plan.chunkOfSeat[seatIndex]
  if (chunkId === undefined) return undefined
  const chunk = plan.chunks[chunkId]!
  return { chunkId, instanceId: seatIndex - chunk.start }
}
