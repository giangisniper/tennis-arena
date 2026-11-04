import {
  SEAT_STATUSES,
  SEAT_TIERS,
  SEAT_ZONES,
  statusFromCode,
  tierFromCode,
  type SeatStatus,
  type SeatTier,
  type SeatZone,
} from './enums.ts'
import type { SeatLayout } from './layout.ts'
import type { OccupancySnapshot } from './occupancy.ts'

/**
 * 2D debug visualization of a layout, seen from above (north up, east right; +Z is down the
 * screen). Pure function returning a standalone SVG string: no scripts, no external requests.
 *
 * Seats are drawn as one <path> per colour category made of zero-length segments with round line
 * caps, which keeps an 11,500-seat file around 150 KB. Everything is derived from the layout's
 * millimetre integers, so the output is byte-for-byte reproducible.
 */
export type ColorMode = 'tier' | 'status' | 'zone'

export interface DebugSvgOptions {
  readonly colorBy: ColorMode
  /** Needed for colorBy 'status'. */
  readonly occupancy?: OccupancySnapshot
  readonly court?: { readonly lengthM: number; readonly widthM: number }
  readonly showOutlines?: boolean
  readonly showLabels?: boolean
  readonly showCourt?: boolean
  readonly showLegend?: boolean
  readonly widthPx?: number
  readonly title?: string
}

export const TIER_COLORS: Readonly<Record<SeatTier, string>> = {
  standard: '#64748b',
  premium: '#3b82f6',
  front_row: '#14b8a6',
  courtside: '#f59e0b',
  vip_box: '#a855f7',
  sponsor_box: '#ec4899',
}

export const STATUS_COLORS: Readonly<Record<SeatStatus, string>> = {
  locked: '#334155',
  available: '#e2e8f0',
  held: '#fbbf24',
  claimed: '#d7f23b',
  sponsor: '#ec4899',
  withheld: '#ef4444',
}

export const ZONE_COLORS: Readonly<Record<SeatZone, string>> = {
  courtside: '#f59e0b',
  lower: '#3b82f6',
  suite: '#a855f7',
  middle: '#14b8a6',
  upper: '#64748b',
}

const LABELS: Readonly<Record<string, string>> = {
  standard: 'Standard',
  premium: 'Premium',
  front_row: 'Front row',
  courtside: 'Courtside',
  vip_box: 'VIP box',
  sponsor_box: 'Sponsor box',
  locked: 'Locked',
  available: 'Available',
  held: 'Held',
  claimed: 'Claimed (demo)',
  sponsor: 'Sponsor reserved',
  withheld: 'Withheld / house',
  vip_halo: 'VIP box seats (halo)',
  lower: 'Lower bowl',
  suite: 'Suite level',
  middle: 'Middle bowl',
  upper: 'Upper bowl',
}

function mm(value: number): string {
  if (value === 0) return '0'
  return (value / 1000).toFixed(3).replace(/\.?0+$/, '')
}

/** Locale-independent thousands separator (keeps the output reproducible everywhere). */
function thousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function renderLayoutSvg(layout: SeatLayout, options: DebugSvgOptions): string {
  const court = options.court ?? { lengthM: 23.77, widthM: 10.97 }
  const showOutlines = options.showOutlines ?? true
  const showLabels = options.showLabels ?? true
  const showCourt = options.showCourt ?? true
  const showLegend = options.showLegend ?? true
  const widthPx = options.widthPx ?? 1600
  if (options.colorBy === 'status' && !options.occupancy) {
    throw new RangeError("colorBy 'status' needs an occupancy snapshot")
  }

  // Extent from the section outlines (the real footprint), in millimetres.
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const section of layout.sections) {
    for (let i = 0; i < section.outlineMm.length; i += 2) {
      const x = section.outlineMm[i]!
      const z = section.outlineMm[i + 1]!
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (z < minZ) minZ = z
      if (z > maxZ) maxZ = z
    }
  }
  const margin = 6000
  const top = 11000
  const bottom = 20000
  const vx = minX - margin
  const vy = minZ - top
  const vw = maxX - minX + 2 * margin
  const vh = maxZ - minZ + top + bottom
  const heightPx = Math.round((widthPx * vh) / vw)

  // Bucket seats by colour category.
  const categories = new Map<string, string[]>()
  const counts = new Map<string, number>()
  /** In status mode, VIP seats get a purple halo so they stay distinguishable from other seats. */
  const vipHalo: string[] = []
  for (let i = 0; i < layout.seatCount; i++) {
    let category: string
    if (options.colorBy === 'tier') category = tierFromCode(layout.tier[i]!)!
    else if (options.colorBy === 'zone') category = layout.sections[layout.sectionIndex[i]!]!.zone
    else category = statusFromCode(options.occupancy!.statuses[i]!)!
    let list = categories.get(category)
    if (!list) {
      list = []
      categories.set(category, list)
    }
    const point = `M${mm(layout.positionsMm[i * 3]!)} ${mm(layout.positionsMm[i * 3 + 2]!)}h0`
    list.push(point)
    counts.set(category, (counts.get(category) ?? 0) + 1)
    if (options.colorBy === 'status' && tierFromCode(layout.tier[i]!) === 'vip_box')
      vipHalo.push(point)
  }
  const palette: Readonly<Record<string, string>> =
    options.colorBy === 'tier'
      ? TIER_COLORS
      : options.colorBy === 'status'
        ? STATUS_COLORS
        : ZONE_COLORS
  const order: readonly string[] =
    options.colorBy === 'tier'
      ? SEAT_TIERS
      : options.colorBy === 'status'
        ? SEAT_STATUSES
        : SEAT_ZONES

  const out: string[] = []
  const title =
    options.title ??
    `${layout.venueSlug} · layout v${layout.layoutVersion} · colour by ${options.colorBy}`
  const subtitle = `${thousands(layout.seatCount)} seats · ${layout.sections.length} sections · hash ${layout.hash.slice(0, 12)}${options.occupancy?.isDemo ? ' · DEMO DATA (fictional)' : ''}`

  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${mm(vx)} ${mm(vy)} ${mm(vw)} ${mm(vh)}" width="${widthPx}" height="${heightPx}" role="img" aria-label="${escapeXml(title)}">`,
    `<title>${escapeXml(title)}</title>`,
    `<desc>Top-down plan of ${layout.seatCount} virtual seats. North is up, east is right. Virtual community seats, not the physical seating of any real stadium.</desc>`,
    `<rect x="${mm(vx)}" y="${mm(vy)}" width="${mm(vw)}" height="${mm(vh)}" fill="#0b1220"/>`,
  )

  if (showOutlines) {
    const d = layout.sections
      .map((section) => {
        const pts: string[] = []
        for (let i = 0; i < section.outlineMm.length; i += 2) {
          pts.push(
            `${i === 0 ? 'M' : 'L'}${mm(section.outlineMm[i]!)} ${mm(section.outlineMm[i + 1]!)}`,
          )
        }
        return `${pts.join('')}Z`
      })
      .join('')
    out.push(
      `<g id="outlines"><path d="${d}" fill="none" stroke="#94a3b8" stroke-width="0.12" opacity="0.55"/></g>`,
    )
  }

  if (showCourt) {
    const hl = court.lengthM / 2
    const hw = court.widthM / 2
    const sw = 8.23 / 2
    const sv = 6.4
    out.push(
      `<g id="court" stroke="#ffffff" stroke-width="0.1" fill="none">`,
      `<rect x="${-hl - 6.4}" y="${-hw - 3.66}" width="${court.lengthM + 12.8}" height="${court.widthM + 7.32}" fill="#0f2a5c" stroke="none"/>`,
      `<rect x="${-hl}" y="${-hw}" width="${court.lengthM}" height="${court.widthM}" fill="#1f6fe0"/>`,
      `<path d="M${-hl} ${-sw}H${hl}M${-hl} ${sw}H${hl}M${-sv} ${-sw}V${sw}M${sv} ${-sw}V${sw}M${-sv} 0H${sv}"/>`,
      `<path d="M0 ${-hw - 0.9}V${hw + 0.9}" stroke-width="0.18"/>`,
      `</g>`,
    )
  }

  if (vipHalo.length > 0) {
    out.push(
      `<g id="halo-vip_box"><path d="${vipHalo.join('')}" fill="none" stroke="${TIER_COLORS.vip_box}" stroke-width="1" stroke-linecap="round" opacity="0.7"/></g>`,
    )
  }

  for (const category of order) {
    const list = categories.get(category)
    if (!list) continue
    out.push(
      `<g id="seats-${category}"><path d="${list.join('')}" fill="none" stroke="${palette[category]}" stroke-width="0.42" stroke-linecap="round"/></g>`,
    )
  }

  if (showLabels) {
    const labels: string[] = []
    for (const section of layout.sections) {
      if (section.zone === 'suite') continue
      let sx = 0
      let sz = 0
      const n = section.outlineMm.length / 2
      for (let i = 0; i < section.outlineMm.length; i += 2) {
        sx += section.outlineMm[i]!
        sz += section.outlineMm[i + 1]!
      }
      labels.push(
        `<text x="${mm(Math.round(sx / n))}" y="${mm(Math.round(sz / n))}">${escapeXml(section.code)}</text>`,
      )
    }
    out.push(
      `<g id="labels" font-family="ui-sans-serif,system-ui,sans-serif" font-size="1.5" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="#f8fafc" stroke="#0b1220" stroke-width="0.4" paint-order="stroke">${labels.join('')}</g>`,
    )
  }

  // Title block, north marker, scale bar.
  const tx = mm(vx + 3000)
  out.push(
    `<g id="meta" font-family="ui-sans-serif,system-ui,sans-serif" fill="#e8edf7">`,
    `<text x="${tx}" y="${mm(vy + 4200)}" font-size="3.2" font-weight="700">${escapeXml(title)}</text>`,
    `<text x="${tx}" y="${mm(vy + 7600)}" font-size="2.2" fill="#9aa8c4">${escapeXml(subtitle)}</text>`,
    `<g transform="translate(${mm(vx + vw - 5000)} ${mm(vy + 6500)})"><path d="M0 -3.2L1.4 0.6H-1.4Z" fill="#e8edf7"/><text y="3.6" font-size="2.2" text-anchor="middle" font-weight="700">N</text></g>`,
    `<g transform="translate(${mm(vx + vw - 17000)} ${mm(vy + vh - 3000)})"><path d="M0 0H10M0 -0.8V0.8M10 -0.8V0.8" stroke="#e8edf7" stroke-width="0.2" fill="none"/><text x="5" y="-1.3" font-size="1.8" text-anchor="middle">10 m</text></g>`,
    `</g>`,
  )

  if (showLegend) {
    const items: string[] = order.filter((c) => categories.has(c))
    if (vipHalo.length > 0) items.push('vip_halo')
    const perRow = Math.max(1, Math.ceil(items.length / 2))
    const gap = (vw / 1000 - 8) / perRow
    const parts = items.map((category, index) => {
      const row = Math.floor(index / perRow)
      const column = index % perRow
      const x = mm(vx + 3000 + Math.round(column * gap * 1000))
      const y = mm(vy + vh - 14500 + row * 4500)
      const isHalo = category === 'vip_halo'
      const count = isHalo ? vipHalo.length : (counts.get(category) ?? 0)
      const marker = isHalo
        ? `<circle r="0.9" fill="none" stroke="${TIER_COLORS.vip_box}" stroke-width="0.45"/>`
        : `<circle r="0.9" fill="${palette[category]}"/>`
      return `<g transform="translate(${x} ${y})">${marker}<text x="1.8" y="0.1" font-size="2" dominant-baseline="central">${escapeXml(LABELS[category] ?? category)} ${thousands(count)}</text></g>`
    })
    out.push(
      `<g id="legend" font-family="ui-sans-serif,system-ui,sans-serif" fill="#e8edf7">${parts.join('')}</g>`,
    )
  }

  out.push('</svg>')
  return out.join('\n')
}
