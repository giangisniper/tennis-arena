import { describe, expect, it } from 'vitest'
import {
  LayoutFormatError,
  decodeSeatLayout,
  encodeSeatLayout,
  serializeSeatLayout,
  type LayoutErrorCode,
} from '../../src/domain/seats/layout-binary.ts'
import {
  createSeatLayoutIndex,
  indexOfSeatCode,
  seatAt,
  seatCodeAt,
  seatTransformAt,
  type SeatLayout,
} from '../../src/domain/seats/layout.ts'
import { generateSeatLayout } from '../../src/domain/venue/generator.ts'
import { editMeta, joinChunks, sha256Node, splitChunks } from '../helpers/layout-bytes.ts'
import { createRectVenue } from '../helpers/test-venues.ts'

function makeLayout(): SeatLayout {
  const { venue, spec } = createRectVenue()
  return generateSeatLayout({ venue, spec })
}

function codeOf(fn: () => unknown): LayoutErrorCode | 'no-error' {
  try {
    fn()
    return 'no-error'
  } catch (error) {
    if (error instanceof LayoutFormatError) return error.code
    throw error
  }
}

describe('binary layout: export and import', () => {
  const layout = makeLayout()
  const bytes = serializeSeatLayout(layout)

  it('round-trips every column, section table and hash exactly', () => {
    const decoded = decodeSeatLayout(bytes)
    expect(decoded.hash).toBe(layout.hash)
    expect(decoded.identityHash).toBe(layout.identityHash)
    expect(decoded.layoutVersion).toBe(layout.layoutVersion)
    expect(decoded.venueId).toBe(layout.venueId)
    expect(decoded.seatCount).toBe(layout.seatCount)
    expect(decoded.sections).toEqual(layout.sections)
    expect(Array.from(decoded.positionsMm)).toEqual(Array.from(layout.positionsMm))
    expect(Array.from(decoded.yaw)).toEqual(Array.from(layout.yaw))
    expect(Array.from(decoded.pitch)).toEqual(Array.from(layout.pitch))
    expect(Array.from(decoded.rowIndex)).toEqual(Array.from(layout.rowIndex))
    expect(Array.from(decoded.seatNumber)).toEqual(Array.from(layout.seatNumber))
    expect(Array.from(decoded.tier)).toEqual(Array.from(layout.tier))
    expect(Array.from(decoded.inventory)).toEqual(Array.from(layout.inventory))
    expect(Array.from(decoded.sectionIndex)).toEqual(Array.from(layout.sectionIndex))
  })

  it('re-encoding a decoded layout reproduces the identical bytes', () => {
    expect(Buffer.from(serializeSeatLayout(decodeSeatLayout(bytes)))).toEqual(Buffer.from(bytes))
  })

  it('has a self-describing header and a SHA-256 hash over everything before the HASH chunk', () => {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('CCSL')
    expect(view.getUint16(4, true)).toBe(1)
    expect(view.getUint32(12, true)).toBe(layout.seatCount)
    expect(view.getUint32(20, true)).toBe(bytes.length)
    const hashChunkStart = bytes.length - 40
    expect(String.fromCharCode(...bytes.slice(hashChunkStart, hashChunkStart + 4))).toBe('HASH')
    expect(sha256Node(bytes.slice(0, hashChunkStart))).toBe(layout.hash)
  })

  it('is compact: well under 40 bytes per seat including the section table', () => {
    expect(bytes.length / layout.seatCount).toBeLessThan(40)
  })

  it('produces the same bytes on every run (reproducible hash)', () => {
    const again = serializeSeatLayout(makeLayout())
    expect(Buffer.from(again)).toEqual(Buffer.from(bytes))
  })

  it('decodes input that is not 4-byte aligned', () => {
    const shifted = new Uint8Array(bytes.length + 1)
    shifted.set(bytes, 1)
    expect(decodeSeatLayout(shifted.subarray(1)).hash).toBe(layout.hash)
  })

  it('supports seat lookup by code and materialises the logical seat', () => {
    const decoded = decodeSeatLayout(bytes)
    const index = createSeatLayoutIndex(decoded)
    for (const i of [0, 1, 17, decoded.seatCount - 1]) {
      const code = seatCodeAt(decoded, i)
      expect(indexOfSeatCode(index, code)).toBe(i)
      const seat = seatAt(index, i)
      expect(seat.code).toBe(code)
      expect(seat.layoutVersion).toBe(1)
      expect(seat.venueId).toBe(decoded.venueId)
    }
    expect(indexOfSeatCode(index, 'TST-R01-A-9999')).toBe(-1)
    expect(indexOfSeatCode(index, 'TST-ZZZ-A-01')).toBe(-1)
    expect(indexOfSeatCode(index, 'XXX-R01-A-01')).toBe(-1)
    expect(indexOfSeatCode(index, 'nonsense')).toBe(-1)
    const t = seatTransformAt(decoded, 0)
    expect(Number.isFinite(t.x + t.y + t.z + t.yaw + t.pitch)).toBe(true)
  })
})

describe('binary layout: version and venue mismatch', () => {
  const layout = makeLayout()
  const bytes = serializeSeatLayout(layout)

  it('accepts matching expectations', () => {
    expect(
      decodeSeatLayout(bytes, {
        venueId: layout.venueId,
        layoutVersion: layout.layoutVersion,
        hash: layout.hash,
        identityHash: layout.identityHash,
      }).hash,
    ).toBe(layout.hash)
  })

  it('reports a layout version mismatch', () => {
    expect(codeOf(() => decodeSeatLayout(bytes, { layoutVersion: 2 }))).toBe('version_mismatch')
  })

  it('reports a venue mismatch', () => {
    expect(
      codeOf(() => decodeSeatLayout(bytes, { venueId: 'fe941a3f-e1ea-4f5e-b38f-d16ecebd63e8' })),
    ).toBe('venue_mismatch')
  })

  it('reports a hash mismatch against an expected hash', () => {
    expect(codeOf(() => decodeSeatLayout(bytes, { hash: '0'.repeat(64) }))).toBe('hash_mismatch')
  })

  it('reports an identity mismatch', () => {
    expect(codeOf(() => decodeSeatLayout(bytes, { identityHash: '0'.repeat(64) }))).toBe(
      'identity_mismatch',
    )
  })

  it('rejects an unknown format major version but accepts a newer minor with unknown chunks', () => {
    const major = bytes.slice()
    new DataView(major.buffer).setUint16(4, 2, true)
    expect(codeOf(() => decodeSeatLayout(major))).toBe('unsupported_major')

    const { header, chunks } = splitChunks(bytes)
    chunks.push({ tag: 'XTRA', payload: new TextEncoder().encode('future extension data') })
    const newer = joinChunks(header, chunks, { minor: 7 })
    const decoded = decodeSeatLayout(newer)
    expect(decoded.formatVersion).toEqual({ major: 1, minor: 7 })
    expect(decoded.seatCount).toBe(layout.seatCount)
    expect(decoded.hash).not.toBe(layout.hash) // different bytes, different hash
  })
})

describe('binary layout: corruption and validation', () => {
  const layout = makeLayout()
  const bytes = serializeSeatLayout(layout)

  it('rejects wrong magic, truncation and wrong length', () => {
    const badMagic = bytes.slice()
    badMagic[0] = 0x58
    expect(codeOf(() => decodeSeatLayout(badMagic))).toBe('bad_magic')
    expect(codeOf(() => decodeSeatLayout(bytes.slice(0, 20)))).toBe('truncated')
    expect(codeOf(() => decodeSeatLayout(bytes.slice(0, bytes.length - 1)))).toBe('bad_length')
    const longer = new Uint8Array(bytes.length + 4)
    longer.set(bytes)
    expect(codeOf(() => decodeSeatLayout(longer))).toBe('bad_length')
  })

  it('detects a flipped byte anywhere in the data via the hash', () => {
    const { chunks } = splitChunks(bytes)
    let offset = 32
    const regions = new Map<string, number>()
    for (const chunk of chunks) {
      regions.set(chunk.tag, offset + 8 + Math.floor(chunk.payload.length / 2))
      offset += 8 + ((chunk.payload.length + 3) & ~3)
    }
    for (const [tag, position] of regions) {
      if (tag === 'HASH') continue
      const tampered = bytes.slice()
      tampered[position] = (tampered[position]! ^ 0x01) & 0xff
      expect(
        codeOf(() => decodeSeatLayout(tampered)),
        `flip in ${tag}`,
      ).toBe('hash_mismatch')
    }
    const hashFlip = bytes.slice()
    hashFlip[bytes.length - 3] = (hashFlip[bytes.length - 3]! ^ 0x01) & 0xff
    expect(codeOf(() => decodeSeatLayout(hashFlip))).toBe('hash_mismatch')
  })

  it('rejects missing and duplicate chunks even when the hash is valid', () => {
    const { header, chunks } = splitChunks(bytes)
    const withoutTier = chunks.filter((c) => c.tag !== 'TIER')
    expect(codeOf(() => decodeSeatLayout(joinChunks(header, withoutTier)))).toBe('missing_chunk')
    const duplicated = [
      ...chunks,
      { tag: 'TIER', payload: chunks.find((c) => c.tag === 'TIER')!.payload },
    ]
    expect(codeOf(() => decodeSeatLayout(joinChunks(header, duplicated)))).toBe('duplicate_chunk')
  })

  it('rejects a column of the wrong size', () => {
    const { header, chunks } = splitChunks(bytes)
    const yaw = chunks.find((c) => c.tag === 'YAW_')!
    yaw.payload = yaw.payload.slice(0, yaw.payload.length - 2)
    expect(codeOf(() => decodeSeatLayout(joinChunks(header, chunks)))).toBe('bad_chunk')
  })

  it('rejects semantically inconsistent content that carries a valid hash', () => {
    const wrongIdentity = editMeta(bytes, (m) => {
      m.identityHash = 'a'.repeat(64)
    })
    expect(codeOf(() => decodeSeatLayout(wrongIdentity))).toBe('inconsistent')

    const wrongCounts = editMeta(bytes, (m) => {
      const sections = m.sections as { seatCount: number }[]
      sections[0]!.seatCount += 1
    })
    expect(codeOf(() => decodeSeatLayout(wrongCounts))).toBe('inconsistent')

    const wrongVersion = editMeta(bytes, (m) => {
      m.layoutVersion = 9
    })
    expect(codeOf(() => decodeSeatLayout(wrongVersion))).toBe('inconsistent')

    const badBounds = editMeta(bytes, (m) => {
      const sections = m.sections as { boundsMm: number[] }[]
      sections[0]!.boundsMm = [0, 0, 0, 1, 1, 1]
    })
    expect(codeOf(() => decodeSeatLayout(badBounds))).toBe('inconsistent')

    const unknownEnum = editMeta(bytes, (m) => {
      ;(m.enums as { tier: string[] }).tier.push('mythic')
    })
    expect(codeOf(() => decodeSeatLayout(unknownEnum))).toBe('unsupported_enum')

    const badMeta = editMeta(bytes, (m) => {
      delete m.sections
    })
    expect(codeOf(() => decodeSeatLayout(badMeta))).toBe('bad_meta')
  })

  it('rejects a layout whose seat rows or numbers are not canonical', () => {
    const tampered: SeatLayout = { ...layout, seatNumber: layout.seatNumber.slice() }
    tampered.seatNumber[3] = 99
    const { bytes: reencoded } = encodeSeatLayout(tampered)
    expect(codeOf(() => decodeSeatLayout(reencoded))).toBe('inconsistent')
  })

  it('rejects a seat that combines a sponsor inventory with a non-sponsor tier', () => {
    const tampered: SeatLayout = { ...layout, inventory: layout.inventory.slice() }
    tampered.inventory[0] = 1 // sponsor_reserved on a standard-tier seat
    const { bytes: reencoded } = encodeSeatLayout(tampered)
    expect(codeOf(() => decodeSeatLayout(reencoded))).toBe('inconsistent')
  })

  it('refuses to encode columns whose lengths disagree with the seat count', () => {
    const broken: SeatLayout = { ...layout, tier: layout.tier.slice(1) }
    expect(codeOf(() => encodeSeatLayout(broken))).toBe('inconsistent')
  })

  it('refuses to serialize a layout whose content no longer matches its recorded hash', () => {
    const edited: SeatLayout = { ...layout, yaw: layout.yaw.slice() }
    edited.yaw[0] = (edited.yaw[0]! + 1) & 0xffff
    expect(codeOf(() => serializeSeatLayout(edited))).toBe('hash_mismatch')
  })
})
