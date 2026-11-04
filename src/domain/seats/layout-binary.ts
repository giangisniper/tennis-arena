import { z } from 'zod'
import { sha256, toHex } from '../shared/sha256.ts'
import {
  SEAT_INVENTORIES,
  SEAT_TIERS,
  SEAT_ZONES,
  SECTION_KINDS,
  STANDS,
  isTierInventoryCompatible,
  inventoryFromCode,
  tierFromCode,
} from './enums.ts'
import { VENUE_CODE_PATTERN, type VenueId } from './ids.ts'
import {
  LAYOUT_FORMAT_VERSION,
  LAYOUT_GENERATOR,
  computeIdentityHash,
  deriveSectionIndex,
  type LayoutSection,
  type SeatLayout,
  type SeatLayoutBody,
} from './layout.ts'

/**
 * Binary seat layout format, version 1.0. Full specification: docs/seat-layout-format.md.
 *
 *   header (32 bytes, little endian)
 *     0  char[4]  magic "CCSL"
 *     4  u16      format major   (breaking changes; unknown major is rejected)
 *     6  u16      format minor   (additive changes; unknown chunks are skipped)
 *     8  u32      layout version (the venue's layout revision)
 *    12  u32      seat count
 *    16  u32      chunk count
 *    20  u32      total file length in bytes
 *    24  u32      flags (0)
 *    28  u32      reserved (0)
 *   then `chunk count` chunks: char[4] tag, u32 payload length, payload, zero padding to 4 bytes.
 *
 * The final HASH chunk holds the SHA-256 of every byte before it. That digest is the layout hash.
 */
export const LAYOUT_MAGIC = 'CCSL'
export const HEADER_BYTES = 32
const CHUNK_HEADER_BYTES = 8

export type LayoutErrorCode =
  | 'little_endian_required'
  | 'truncated'
  | 'bad_magic'
  | 'unsupported_major'
  | 'bad_length'
  | 'bad_chunk'
  | 'duplicate_chunk'
  | 'missing_chunk'
  | 'bad_meta'
  | 'unsupported_enum'
  | 'hash_mismatch'
  | 'inconsistent'
  | 'identity_mismatch'
  | 'venue_mismatch'
  | 'version_mismatch'

export class LayoutFormatError extends Error {
  readonly code: LayoutErrorCode

  constructor(code: LayoutErrorCode, message: string) {
    super(message)
    this.name = 'LayoutFormatError'
    this.code = code
  }
}

function assertLittleEndianHost(): void {
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    throw new LayoutFormatError('little_endian_required', 'Big-endian hosts are not supported.')
  }
}

const TAGS = {
  meta: 'META',
  positions: 'POSN',
  yaw: 'YAW_',
  pitch: 'PTCH',
  rowIndex: 'ROWI',
  seatNumber: 'SEAT',
  tier: 'TIER',
  inventory: 'INVT',
  hash: 'HASH',
} as const

const pad4 = (n: number): number => (n + 3) & ~3

function tagBytes(tag: string): Uint8Array {
  return Uint8Array.from(tag, (c) => c.charCodeAt(0))
}

function bytesOf(array: ArrayBufferView): Uint8Array {
  return new Uint8Array(array.buffer, array.byteOffset, array.byteLength)
}

function buildMeta(layout: SeatLayoutBody) {
  return {
    venue: { id: layout.venueId, code: layout.venueCode, slug: layout.venueSlug },
    layoutVersion: layout.layoutVersion,
    seatCount: layout.seatCount,
    units: 'm',
    quantization: { positionUnitMm: 1, angleUnitsPerTurn: 65536 },
    coordinateSystem: {
      handedness: 'right',
      up: '+Y',
      origin: 'court centre, court surface',
      courtLengthAxis: 'X',
      courtWidthAxis: 'Z',
      north: '-Z',
      seatForward: 'local +Z rotated by yaw about +Y',
      sectionOrder: 'clockwise seen from above (+Y), starting at the east stand',
    },
    enums: { tier: [...SEAT_TIERS], inventory: [...SEAT_INVENTORIES] },
    identityHash: layout.identityHash,
    generator: { name: LAYOUT_GENERATOR.name, version: LAYOUT_GENERATOR.version },
    sections: layout.sections.map((s) => ({
      code: s.code,
      name: s.name,
      zone: s.zone,
      stand: s.stand,
      kind: s.kind,
      startIndex: s.startIndex,
      seatCount: s.seatCount,
      rowSeatCounts: [...s.rowSeatCounts],
      boundsMm: [...s.boundsMm],
      outlineMm: [...s.outlineMm],
    })),
  }
}

/**
 * Encodes a layout to its canonical bytes and returns the layout hash. The `hash` field of the
 * input, if any, is ignored: the hash is always recomputed from the content.
 */
export function encodeSeatLayout(layout: SeatLayoutBody): { bytes: Uint8Array; hash: string } {
  assertLittleEndianHost()
  const n = layout.seatCount
  if (
    layout.positionsMm.length !== n * 3 ||
    layout.yaw.length !== n ||
    layout.pitch.length !== n ||
    layout.rowIndex.length !== n ||
    layout.seatNumber.length !== n ||
    layout.tier.length !== n ||
    layout.inventory.length !== n
  ) {
    throw new LayoutFormatError('inconsistent', 'Column lengths do not match the seat count.')
  }

  const metaBytes = new TextEncoder().encode(JSON.stringify(buildMeta(layout)))
  const chunks: { tag: string; payload: Uint8Array }[] = [
    { tag: TAGS.meta, payload: metaBytes },
    { tag: TAGS.positions, payload: bytesOf(layout.positionsMm) },
    { tag: TAGS.yaw, payload: bytesOf(layout.yaw) },
    { tag: TAGS.pitch, payload: bytesOf(layout.pitch) },
    { tag: TAGS.rowIndex, payload: bytesOf(layout.rowIndex) },
    { tag: TAGS.seatNumber, payload: bytesOf(layout.seatNumber) },
    { tag: TAGS.tier, payload: bytesOf(layout.tier) },
    { tag: TAGS.inventory, payload: bytesOf(layout.inventory) },
  ]

  let total = HEADER_BYTES + CHUNK_HEADER_BYTES + 32 // header + HASH chunk
  for (const chunk of chunks) total += CHUNK_HEADER_BYTES + pad4(chunk.payload.length)

  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  out.set(tagBytes(LAYOUT_MAGIC), 0)
  view.setUint16(4, layout.formatVersion.major, true)
  view.setUint16(6, layout.formatVersion.minor, true)
  view.setUint32(8, layout.layoutVersion, true)
  view.setUint32(12, n, true)
  view.setUint32(16, chunks.length + 1, true)
  view.setUint32(20, total, true)

  let offset = HEADER_BYTES
  for (const chunk of chunks) {
    out.set(tagBytes(chunk.tag), offset)
    view.setUint32(offset + 4, chunk.payload.length, true)
    out.set(chunk.payload, offset + CHUNK_HEADER_BYTES)
    offset += CHUNK_HEADER_BYTES + pad4(chunk.payload.length)
  }

  const digest = sha256(out.subarray(0, offset))
  out.set(tagBytes(TAGS.hash), offset)
  view.setUint32(offset + 4, 32, true)
  out.set(digest, offset + CHUNK_HEADER_BYTES)
  return { bytes: out, hash: toHex(digest) }
}

/** Re-serializes a complete layout and checks that its recorded hash still matches its content. */
export function serializeSeatLayout(layout: SeatLayout): Uint8Array {
  const { bytes, hash } = encodeSeatLayout(layout)
  if (hash !== layout.hash) {
    throw new LayoutFormatError(
      'hash_mismatch',
      'Layout content no longer matches its recorded hash.',
    )
  }
  return bytes
}

const Int = z.number().int()

const MetaSchema = z
  .object({
    venue: z
      .object({
        id: z.uuid(),
        code: z.string().regex(VENUE_CODE_PATTERN),
        slug: z.string().min(1),
      })
      .strict(),
    layoutVersion: Int.min(1),
    seatCount: Int.min(0),
    units: z.literal('m'),
    quantization: z
      .object({ positionUnitMm: z.literal(1), angleUnitsPerTurn: z.literal(65536) })
      .strict(),
    coordinateSystem: z.record(z.string(), z.string()),
    enums: z.object({ tier: z.array(z.string()), inventory: z.array(z.string()) }).strict(),
    identityHash: z.string().regex(/^[0-9a-f]{64}$/),
    generator: z.object({ name: z.string(), version: z.string() }).strict(),
    sections: z.array(
      z
        .object({
          code: z.string().min(1),
          name: z.string(),
          zone: z.enum(SEAT_ZONES),
          stand: z.enum(STANDS),
          kind: z.enum(SECTION_KINDS),
          startIndex: Int.min(0),
          seatCount: Int.min(0),
          rowSeatCounts: z.array(Int.min(0)),
          boundsMm: z.tuple([Int, Int, Int, Int, Int, Int]),
          outlineMm: z.array(Int),
        })
        .strict(),
    ),
  })
  .strict()

export interface LoadExpectations {
  readonly venueId?: string
  readonly layoutVersion?: number
  readonly hash?: string
  readonly identityHash?: string
}

/**
 * Decodes and fully validates a layout. Throws LayoutFormatError with a precise code on anything
 * malformed, truncated, tampered with or inconsistent. Typed-array columns are zero-copy views of
 * the input buffer (copied only if the input is not 4-byte aligned).
 */
export function decodeSeatLayout(input: Uint8Array, expect: LoadExpectations = {}): SeatLayout {
  assertLittleEndianHost()
  const bytes = input.byteOffset % 4 === 0 ? input : input.slice()
  if (bytes.length < HEADER_BYTES + CHUNK_HEADER_BYTES + 32) {
    throw new LayoutFormatError('truncated', 'File is smaller than the minimum layout size.')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const magic = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!)
  if (magic !== LAYOUT_MAGIC) throw new LayoutFormatError('bad_magic', 'Not a seat layout file.')

  const major = view.getUint16(4, true)
  const minor = view.getUint16(6, true)
  if (major !== LAYOUT_FORMAT_VERSION.major) {
    throw new LayoutFormatError(
      'unsupported_major',
      `Unsupported format major ${major} (this reader supports ${LAYOUT_FORMAT_VERSION.major}).`,
    )
  }
  const layoutVersion = view.getUint32(8, true)
  const seatCount = view.getUint32(12, true)
  const chunkCount = view.getUint32(16, true)
  const totalLength = view.getUint32(20, true)
  if (totalLength !== bytes.length) {
    throw new LayoutFormatError(
      'bad_length',
      `Header says ${totalLength} bytes, file has ${bytes.length}.`,
    )
  }

  if (expect.layoutVersion !== undefined && expect.layoutVersion !== layoutVersion) {
    throw new LayoutFormatError(
      'version_mismatch',
      `Expected layout version ${expect.layoutVersion}, file is version ${layoutVersion}.`,
    )
  }

  const chunks = new Map<string, { offset: number; length: number }>()
  let offset = HEADER_BYTES
  let hashChunkStart = -1
  for (let i = 0; i < chunkCount; i++) {
    if (offset + CHUNK_HEADER_BYTES > bytes.length) {
      throw new LayoutFormatError('truncated', 'Chunk header runs past the end of the file.')
    }
    const tag = String.fromCharCode(
      bytes[offset]!,
      bytes[offset + 1]!,
      bytes[offset + 2]!,
      bytes[offset + 3]!,
    )
    const length = view.getUint32(offset + 4, true)
    const payload = offset + CHUNK_HEADER_BYTES
    if (payload + pad4(length) > bytes.length) {
      throw new LayoutFormatError('truncated', `Chunk ${tag} runs past the end of the file.`)
    }
    if (chunks.has(tag))
      throw new LayoutFormatError('duplicate_chunk', `Chunk ${tag} appears twice.`)
    chunks.set(tag, { offset: payload, length })
    if (tag === TAGS.hash) hashChunkStart = offset
    offset = payload + pad4(length)
  }
  if (offset !== bytes.length) {
    throw new LayoutFormatError('bad_length', 'Chunks do not exactly fill the file.')
  }

  const need = (tag: string, expectedLength?: number) => {
    const chunk = chunks.get(tag)
    if (!chunk) throw new LayoutFormatError('missing_chunk', `Missing chunk ${tag}.`)
    if (expectedLength !== undefined && chunk.length !== expectedLength) {
      throw new LayoutFormatError(
        'bad_chunk',
        `Chunk ${tag} has ${chunk.length} bytes, expected ${expectedLength}.`,
      )
    }
    return chunk
  }

  const hashChunk = need(TAGS.hash, 32)
  if (hashChunkStart + CHUNK_HEADER_BYTES + 32 !== bytes.length) {
    throw new LayoutFormatError('bad_chunk', 'HASH must be the final chunk.')
  }
  const computed = toHex(sha256(bytes.subarray(0, hashChunkStart)))
  const stored = toHex(bytes.subarray(hashChunk.offset, hashChunk.offset + 32))
  if (computed !== stored) {
    throw new LayoutFormatError('hash_mismatch', 'Layout content does not match its stored hash.')
  }
  if (expect.hash !== undefined && expect.hash !== computed) {
    throw new LayoutFormatError('hash_mismatch', 'Layout hash differs from the expected hash.')
  }

  const metaChunk = need(TAGS.meta)
  let metaJson: unknown
  try {
    metaJson = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        bytes.subarray(metaChunk.offset, metaChunk.offset + metaChunk.length),
      ),
    )
  } catch {
    throw new LayoutFormatError('bad_meta', 'META is not valid UTF-8 JSON.')
  }
  const parsed = MetaSchema.safeParse(metaJson)
  if (!parsed.success) {
    throw new LayoutFormatError(
      'bad_meta',
      `META failed validation: ${parsed.error.issues[0]?.message ?? ''}`,
    )
  }
  const meta = parsed.data

  if (meta.seatCount !== seatCount || meta.layoutVersion !== layoutVersion) {
    throw new LayoutFormatError('inconsistent', 'META disagrees with the header.')
  }
  if (expect.venueId !== undefined && expect.venueId !== meta.venue.id) {
    throw new LayoutFormatError('venue_mismatch', `Layout belongs to venue ${meta.venue.id}.`)
  }
  if (expect.identityHash !== undefined && expect.identityHash !== meta.identityHash) {
    throw new LayoutFormatError(
      'identity_mismatch',
      'Seat identity set differs from the expected one.',
    )
  }
  if (
    meta.enums.tier.length > SEAT_TIERS.length ||
    meta.enums.inventory.length > SEAT_INVENTORIES.length ||
    meta.enums.tier.some((value, i) => value !== SEAT_TIERS[i]) ||
    meta.enums.inventory.some((value, i) => value !== SEAT_INVENTORIES[i])
  ) {
    throw new LayoutFormatError(
      'unsupported_enum',
      'File uses tier or inventory codes this reader does not know.',
    )
  }

  const col = (tag: string, bytesPerSeat: number) => need(tag, seatCount * bytesPerSeat).offset
  const base = bytes.byteOffset
  const buffer = bytes.buffer
  const positionsMm = new Int32Array(buffer, base + col(TAGS.positions, 12), seatCount * 3)
  const yaw = new Uint16Array(buffer, base + col(TAGS.yaw, 2), seatCount)
  const pitch = new Int16Array(buffer, base + col(TAGS.pitch, 2), seatCount)
  const rowIndex = new Uint16Array(buffer, base + col(TAGS.rowIndex, 2), seatCount)
  const seatNumber = new Uint16Array(buffer, base + col(TAGS.seatNumber, 2), seatCount)
  const tier = new Uint8Array(buffer, base + col(TAGS.tier, 1), seatCount)
  const inventory = new Uint8Array(buffer, base + col(TAGS.inventory, 1), seatCount)

  const sections: LayoutSection[] = meta.sections.map((s) => ({
    code: s.code,
    name: s.name,
    zone: s.zone,
    stand: s.stand,
    kind: s.kind,
    startIndex: s.startIndex,
    seatCount: s.seatCount,
    rowSeatCounts: s.rowSeatCounts,
    boundsMm: s.boundsMm,
    outlineMm: s.outlineMm,
  }))

  validateColumns(sections, seatCount, { positionsMm, rowIndex, seatNumber, tier, inventory })

  const identityHash = computeIdentityHash(meta.venue.id, sections)
  if (identityHash !== meta.identityHash) {
    throw new LayoutFormatError(
      'inconsistent',
      'Stored identity hash does not match the section table.',
    )
  }

  return {
    formatVersion: { major, minor },
    layoutVersion,
    venueId: meta.venue.id as VenueId,
    venueCode: meta.venue.code,
    venueSlug: meta.venue.slug,
    identityHash,
    hash: computed,
    seatCount,
    sections,
    positionsMm,
    yaw,
    pitch,
    rowIndex,
    seatNumber,
    tier,
    inventory,
    sectionIndex: deriveSectionIndex(sections, seatCount),
  }
}

interface Columns {
  readonly positionsMm: Int32Array
  readonly rowIndex: Uint16Array
  readonly seatNumber: Uint16Array
  readonly tier: Uint8Array
  readonly inventory: Uint8Array
}

function fail(message: string): never {
  throw new LayoutFormatError('inconsistent', message)
}

/** Structural validation shared by decode: sections tile the seats, rows/numbers are canonical. */
export function validateColumns(
  sections: readonly LayoutSection[],
  seatCount: number,
  columns: Columns,
): void {
  const codes = new Set<string>()
  let expectedStart = 0
  for (const section of sections) {
    if (codes.has(section.code)) fail(`Duplicate section code ${section.code}.`)
    codes.add(section.code)
    if (section.startIndex !== expectedStart) fail(`Section ${section.code} is not contiguous.`)
    const rowTotal = section.rowSeatCounts.reduce((sum, count) => sum + count, 0)
    if (rowTotal !== section.seatCount) fail(`Section ${section.code} row counts do not add up.`)
    if (section.outlineMm.length % 2 !== 0) fail(`Section ${section.code} outline is malformed.`)
    expectedStart += section.seatCount

    const [minX, minY, minZ, maxX, maxY, maxZ] = section.boundsMm
    let i = section.startIndex
    section.rowSeatCounts.forEach((count, row) => {
      for (let number = 1; number <= count; number++, i++) {
        if (columns.rowIndex[i] !== row || columns.seatNumber[i] !== number) {
          fail(`Seat ${i} is not the canonical row/number for section ${section.code}.`)
        }
        const t = tierFromCode(columns.tier[i]!)
        const inv = inventoryFromCode(columns.inventory[i]!)
        if (t === undefined || inv === undefined) {
          fail(`Seat ${i} has an unknown tier or inventory code.`)
        }
        if (!isTierInventoryCompatible(t, inv))
          fail(`Seat ${i} combines tier ${t} with inventory ${inv}.`)
        const x = columns.positionsMm[i * 3]!
        const y = columns.positionsMm[i * 3 + 1]!
        const z = columns.positionsMm[i * 3 + 2]!
        if (x < minX || x > maxX || y < minY || y > maxY || z < minZ || z > maxZ) {
          fail(`Seat ${i} lies outside the bounds of section ${section.code}.`)
        }
      }
    })
  }
  if (expectedStart !== seatCount) fail('Sections do not cover exactly the seat count.')
}
