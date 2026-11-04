import { SEAT_ZONES, statusFromCode, type SeatZone } from '@/domain/seats/enums'
import { ZONE_LABELS } from '@/stadium3d/labels'
import type { StadiumData } from '../load-stadium-data'
import { glass, number } from './ui'

/** Centred message that fills the arena viewport (loading, errors). */
export function ViewportMessage({
  title,
  detail,
  busy = false,
}: {
  title: string
  detail?: string
  busy?: boolean
}) {
  return (
    <div
      role={busy ? 'status' : 'alert'}
      className="flex h-full w-full flex-col items-center justify-center gap-3 bg-ink-950 px-6 text-center"
    >
      {busy ? (
        <span
          aria-hidden="true"
          className="size-8 animate-spin rounded-full border-2 border-ink-700 border-t-neon-400"
        />
      ) : null}
      <p className="text-base font-medium text-fog-100">{title}</p>
      {detail ? <p className="max-w-md text-sm text-fog-400">{detail}</p> : null}
    </div>
  )
}

interface ZoneRow {
  readonly zone: SeatZone
  readonly sections: number
  readonly seats: number
  readonly available: number
  readonly claimed: number
}

function zoneRows(data: StadiumData): ZoneRow[] {
  const rows = new Map<
    SeatZone,
    { sections: number; seats: number; available: number; claimed: number }
  >(SEAT_ZONES.map((zone) => [zone, { sections: 0, seats: 0, available: 0, claimed: 0 }]))
  for (const section of data.layout.sections) rows.get(section.zone)!.sections++
  for (let i = 0; i < data.layout.seatCount; i++) {
    const row = rows.get(data.layout.sections[data.layout.sectionIndex[i]!]!.zone)!
    row.seats++
    const status = statusFromCode(data.statuses[i]!)
    if (status === 'available') row.available++
    else if (status === 'claimed') row.claimed++
  }
  return SEAT_ZONES.map((zone) => ({ zone, ...rows.get(zone)! }))
}

/**
 * Shown instead of the 3D arena when WebGL 2 is unavailable (or the graphics context was lost).
 * It still gives the venue's seat information in plain HTML, with no canvas.
 */
export function Fallback2D({ data, reason }: { data: StadiumData; reason: string }) {
  const rows = zoneRows(data)
  return (
    <div className="flex h-full w-full flex-col items-center gap-4 overflow-y-auto bg-ink-950 p-4 sm:p-6">
      <div role="alert" className={`${glass} w-full max-w-2xl p-4`}>
        <h2 className="text-base font-semibold text-fog-100">The 3D arena is not available</h2>
        <p className="mt-1 text-sm text-fog-300">
          {reason} You can still look up any seat below. Try a recent browser with hardware
          acceleration enabled to see the arena.
        </p>
      </div>
      <section
        aria-label="Seats by zone"
        className={`${glass} w-full max-w-2xl overflow-x-auto p-2`}
      >
        <table className="w-full text-left text-sm">
          <caption className="px-2 pt-1 pb-2 text-left text-xs text-fog-400">
            {number.format(data.layout.seatCount)} virtual seats in {data.layout.sections.length}{' '}
            sections (demo data)
          </caption>
          <thead className="text-xs text-fog-400">
            <tr>
              <th scope="col" className="px-2 py-1 font-medium">
                Zone
              </th>
              <th scope="col" className="px-2 py-1 text-right font-medium">
                Sections
              </th>
              <th scope="col" className="px-2 py-1 text-right font-medium">
                Seats
              </th>
              <th scope="col" className="px-2 py-1 text-right font-medium">
                Available
              </th>
              <th scope="col" className="px-2 py-1 text-right font-medium">
                Claimed (demo)
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.zone} className="border-t border-ink-700/60">
                <th scope="row" className="px-2 py-1.5 font-medium text-fog-100">
                  {ZONE_LABELS[row.zone]}
                </th>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {number.format(row.sections)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">{number.format(row.seats)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {number.format(row.available)}
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums">
                  {number.format(row.claimed)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

/** Venue facts for the side panel: what this arena is and is not. */
export function VenueSummary({ data }: { data: StadiumData }) {
  const rows = zoneRows(data)
  return (
    <section
      aria-label="Venue summary"
      className="flex flex-col gap-2 border-t border-ink-700 pt-4"
    >
      <h2 className="text-sm font-semibold tracking-wide text-fog-100 uppercase">The arena</h2>
      <p className="text-xs leading-relaxed text-fog-400">{data.venue.virtualCapacityNote}</p>
      <table className="w-full text-left text-xs">
        <caption className="sr-only">Seats by zone</caption>
        <tbody>
          {rows.map((row) => (
            <tr key={row.zone} className="border-t border-ink-700/50">
              <th scope="row" className="py-1 font-normal text-fog-300">
                {ZONE_LABELS[row.zone]}
              </th>
              <td className="py-1 text-right text-fog-400 tabular-nums">
                {number.format(row.seats)} seats
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
