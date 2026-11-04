import { createHash, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../../src/domain/shared/prng.ts'
import { sha256Hex, toHex, utf8 } from '../../src/domain/shared/sha256.ts'
import { deriveUuid, isUuid } from '../../src/domain/shared/uuid.ts'

describe('sha256 (pure TypeScript)', () => {
  it.each([
    ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
    ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
    [
      'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    ],
  ])('matches the published vector for %j', (input, expected) => {
    expect(sha256Hex(input)).toBe(expected)
  })

  it('matches node:crypto for every length around block boundaries', () => {
    for (let length = 0; length <= 200; length++) {
      const data = new Uint8Array(length).map((_, i) => (i * 31 + length) & 0xff)
      expect(toHex(new Uint8Array(createHash('sha256').update(data).digest()))).toBe(
        sha256Hex(data),
      )
    }
  })

  it('matches node:crypto for large random inputs', () => {
    const data = new Uint8Array(randomBytes(1_000_003))
    expect(sha256Hex(data)).toBe(createHash('sha256').update(data).digest('hex'))
  })

  it('hashes multi-byte text as UTF-8', () => {
    expect(sha256Hex('Ünï©ödé ✓')).toBe(
      createHash('sha256').update('Ünï©ödé ✓', 'utf8').digest('hex'),
    )
    expect(utf8('✓').length).toBe(3)
  })
})

describe('deriveUuid', () => {
  const NS = '2a98872d-e64c-4c09-a276-4b192f2d5b35'

  it('is deterministic and name-sensitive', () => {
    expect(deriveUuid(NS, 'a')).toBe(deriveUuid(NS, 'a'))
    expect(deriveUuid(NS, 'a')).not.toBe(deriveUuid(NS, 'b'))
    expect(deriveUuid('fe941a3f-e1ea-4f5e-b38f-d16ecebd63e8', 'a')).not.toBe(deriveUuid(NS, 'a'))
  })

  it('produces well-formed version-8, RFC-variant UUIDs', () => {
    for (let i = 0; i < 200; i++) {
      const id = deriveUuid(NS, `name-${i}`)
      expect(isUuid(id)).toBe(true)
      expect(id[14]).toBe('8')
      expect('89ab').toContain(id[19]!)
    }
  })

  it('has a pinned golden value so ids can never drift silently', () => {
    expect(deriveUuid(NS, 'golden')).toBe('c167d9ee-faab-8ee6-920d-2a3511f9fced')
  })

  it('agrees with an independent node:crypto derivation of the same layout', () => {
    const nsBytes = Buffer.from(NS.replaceAll('-', ''), 'hex')
    const digest = createHash('sha256')
      .update(nsBytes)
      .update('golden', 'utf8')
      .digest()
      .subarray(0, 16)
    digest[6] = (digest[6]! & 0x0f) | 0x80
    digest[8] = (digest[8]! & 0x3f) | 0x80
    const hex = digest.toString('hex')
    const expected = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    expect(deriveUuid(NS, 'golden')).toBe(expected)
  })

  it('rejects a namespace that is not a lowercase UUID', () => {
    expect(() => deriveUuid('not-a-uuid', 'x')).toThrow(RangeError)
  })
})

describe('mulberry32', () => {
  it('repeats exactly for the same seed and differs for another', () => {
    const a = mulberry32(42)
    const b = mulberry32(42)
    const c = mulberry32(43)
    const seqA = Array.from({ length: 50 }, a)
    expect(Array.from({ length: 50 }, b)).toEqual(seqA)
    expect(Array.from({ length: 50 }, c)).not.toEqual(seqA)
  })

  it('stays in [0, 1) and has a pinned first value', () => {
    const next = mulberry32(1)
    const first = next()
    expect(first).toBeGreaterThanOrEqual(0)
    expect(first).toBeLessThan(1)
    expect(first).toBeCloseTo(0.6270739405881613, 12)
    for (let i = 0; i < 10_000; i++) {
      const v = next()
      expect(v >= 0 && v < 1).toBe(true)
    }
  })
})
