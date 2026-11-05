import type { SeatStatus, SeatTier } from '@/domain/seats/enums'

/**
 * Colour tokens of the 3D scene. One place, so the HUD legend, the seat colours and the tests agree.
 *
 * Night-session look: deep navy structure, a blue court, neutral concrete and metal, and a small
 * set of controlled neon accents. VIP is purple and sponsor is magenta everywhere (status and tier
 * modes, boxes, legend) so those identities read the same across the product.
 */
export type ColorMode = 'status' | 'tier'

export const STATUS_HEX: Readonly<Record<SeatStatus, string>> = {
  locked: '#56627f',
  available: '#5ec8ff',
  held: '#fbbf24',
  claimed: '#d7f23b',
  sponsor: '#ec4899',
  withheld: '#f04848',
}

export const TIER_HEX: Readonly<Record<SeatTier, string>> = {
  standard: '#8795b3',
  premium: '#3b82f6',
  front_row: '#14b8a6',
  courtside: '#f59e0b',
  vip_box: '#a855f7',
  sponsor_box: '#ec4899',
}

/** Seats outside the isolated category in a filtered view. */
export const DIMMED_HEX = '#1c2540'
export const HOVER_HEX = '#ffffff'
export const SELECTED_HEX = '#ffffff'

/** Architecture and lighting colours. */
export const SCENE_HEX = {
  background: '#070b14',
  fog: '#070b14',
  ground: '#0a1020',
  /** Neutral placeholder surfaces for future sponsor content: no brand colours. */
  adLed: '#7b87a3',
  adLedGlow: '#2b3550',
  adBillboard: '#a3adc0',
  adBillboardGlow: '#2c3548',
  adFrame: '#0e1428',
  /** Court surround: dark navy/charcoal wall and a neutral placeholder for the large backdrop panels. */
  surroundWall: '#141b2f',
  surroundTrim: '#222c47',
  adBackdrop: '#6a7794',
  adBackdropGlow: '#232d45',
  courtSurface: '#2b6fd1',
  courtApron: '#143c78',
  courtRunoff: '#2f7a5c',
  courtLine: '#f4f7fc',
  net: '#10192e',
  netTape: '#f4f7fc',
  tread: '#3b4663',
  riser: '#2a3350',
  aisle: '#5c6a8e',
  deck: '#222b44',
  wall: '#19213a',
  structure: '#1b2749',
  steel: '#7e8aa6',
  rail: '#9aa8c4',
  shell: '#2f4072',
  shellRib: '#4a5fa0',
  ledBoard: '#0b2a63',
  neon: '#3ad0ff',
  neonWarm: '#ffd9a0',
  vip: '#a855f7',
  sponsor: '#ec4899',
  portalGlow: '#ff9a3c',
  light: '#fff1d0',
  skyLight: '#8fb0ff',
  groundLight: '#101830',
  keyLight: '#ffe6c0',
} as const

/** sRGB hex ("#rrggbb") to LINEAR-light components in 0..1 (what a lit WebGL shader multiplies). */
export function hexToLinear(hex: string): readonly [number, number, number] {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new RangeError(`Not a #rrggbb colour: ${hex}`)
  const n = Number.parseInt(m[1]!, 16)
  const channel = (value: number): number => {
    const s = value / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return [channel((n >> 16) & 255), channel((n >> 8) & 255), channel(n & 255)]
}
