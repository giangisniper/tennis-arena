import { categoryHex, type CategoryCount, type SeatCategory } from '@/stadium3d/seat-colors'
import { STATUS_LABELS, TIER_LABELS } from '@/stadium3d/labels'
import type { ColorMode } from '@/stadium3d/palette'
import type { SeatStatus, SeatTier } from '@/domain/seats/enums'
import { glass, number } from './ui'

/**
 * Legend and filter in one: each chip shows a category's colour and seat count, and pressing it
 * isolates that category in the arena (everything else is dimmed). Press again to show all.
 */
export function Legend({
  mode,
  counts,
  isolate,
  onIsolate,
  className = '',
}: {
  mode: ColorMode
  counts: readonly CategoryCount[]
  isolate: SeatCategory | null
  onIsolate: (category: SeatCategory | null) => void
  className?: string
}) {
  const label = (category: SeatCategory): string =>
    mode === 'status' ? STATUS_LABELS[category as SeatStatus] : TIER_LABELS[category as SeatTier]
  return (
    <section
      aria-label={
        mode === 'status' ? 'Seat status legend and filter' : 'Seat tier legend and filter'
      }
      className={`${glass} p-1.5 ${className}`}
    >
      <ul className="flex gap-1 overflow-x-auto">
        {counts.map(({ category, count }) => {
          const active = isolate === category
          const dimmed = isolate !== null && !active
          return (
            <li key={category} className="shrink-0">
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onIsolate(active ? null : category)}
                className={`flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-neon-400 lg:h-8 ${
                  active
                    ? 'border-court-400 bg-court-600/40 text-fog-100'
                    : 'border-transparent bg-ink-800/70 text-fog-300 hover:border-ink-700'
                } ${dimmed ? 'opacity-55' : ''}`}
              >
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-full ring-1 ring-white/20"
                  style={{ backgroundColor: categoryHex(mode, category) }}
                />
                <span>{label(category)}</span>
                <span className="text-fog-400 tabular-nums">{number.format(count)}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
