import { createHash } from 'node:crypto'

/**
 * Test-only helpers to take a binary layout apart and put it back together (with a fresh, valid
 * hash), so tests can build files that are structurally valid but semantically wrong, or that use
 * forward-compatible features (unknown chunks, a newer minor version).
 */
export interface RawChunk {
  tag: string
  payload: Uint8Array
}

const pad4 = (n: number): number => (n + 3) & ~3

export function splitChunks(bytes: Uint8Array): { header: Uint8Array; chunks: RawChunk[] } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const count = view.getUint32(16, true)
  const chunks: RawChunk[] = []
  let offset = 32
  for (let i = 0; i < count; i++) {
    const tag = String.fromCharCode(
      bytes[offset]!,
      bytes[offset + 1]!,
      bytes[offset + 2]!,
      bytes[offset + 3]!,
    )
    const length = view.getUint32(offset + 4, true)
    chunks.push({ tag, payload: bytes.slice(offset + 8, offset + 8 + length) })
    offset += 8 + pad4(length)
  }
  return { header: bytes.slice(0, 32), chunks }
}

/** Reassembles chunks (dropping any old HASH) and appends a correct HASH chunk. */
export function joinChunks(
  header: Uint8Array,
  chunks: RawChunk[],
  options: { minor?: number } = {},
): Uint8Array {
  const body = chunks.filter((c) => c.tag !== 'HASH')
  let total = 32 + 8 + 32
  for (const c of body) total += 8 + pad4(c.payload.length)
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  out.set(header, 0)
  if (options.minor !== undefined) view.setUint16(6, options.minor, true)
  view.setUint32(16, body.length + 1, true)
  view.setUint32(20, total, true)
  let offset = 32
  for (const c of body) {
    out.set(
      Uint8Array.from(c.tag, (ch) => ch.charCodeAt(0)),
      offset,
    )
    view.setUint32(offset + 4, c.payload.length, true)
    out.set(c.payload, offset + 8)
    offset += 8 + pad4(c.payload.length)
  }
  const digest = createHash('sha256').update(out.subarray(0, offset)).digest()
  out.set(
    Uint8Array.from('HASH', (ch) => ch.charCodeAt(0)),
    offset,
  )
  view.setUint32(offset + 4, 32, true)
  out.set(digest, offset + 8)
  return out
}

export function editMeta(
  bytes: Uint8Array,
  edit: (meta: Record<string, unknown>) => void,
): Uint8Array {
  const { header, chunks } = splitChunks(bytes)
  const meta = chunks.find((c) => c.tag === 'META')!
  const json = JSON.parse(new TextDecoder().decode(meta.payload)) as Record<string, unknown>
  edit(json)
  meta.payload = new TextEncoder().encode(JSON.stringify(json))
  return joinChunks(header, chunks)
}

export const sha256Node = (bytes: Uint8Array): string =>
  createHash('sha256').update(bytes).digest('hex')
