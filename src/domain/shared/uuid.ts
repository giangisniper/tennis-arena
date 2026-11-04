import { sha256, toHex, utf8 } from './sha256.ts'

/**
 * Name-based, deterministic UUIDs (RFC 9562 UUIDv8 layout, SHA-256 based).
 *
 * Seat and section ids are derived from (namespace, venue id, stable code), never from geometry or
 * render order. Regenerating a layout therefore can never change an existing id.
 */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

function uuidToBytes(uuid: string): Uint8Array {
  if (!isUuid(uuid)) throw new RangeError(`Not a lowercase UUID: ${uuid}`)
  const hex = uuid.replaceAll('-', '')
  const bytes = new Uint8Array(16)
  for (let i = 0; i < 16; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return bytes
}

export function deriveUuid(namespace: string, name: string): string {
  const ns = uuidToBytes(namespace)
  const nameBytes = utf8(name)
  const input = new Uint8Array(ns.length + nameBytes.length)
  input.set(ns)
  input.set(nameBytes, ns.length)
  const digest = sha256(input).slice(0, 16)
  digest[6] = (digest[6]! & 0x0f) | 0x80 // version 8 (custom, name-based)
  digest[8] = (digest[8]! & 0x3f) | 0x80 // RFC variant
  const hex = toHex(digest)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
