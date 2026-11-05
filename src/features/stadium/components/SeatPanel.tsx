import { useId, useState, type FormEvent } from 'react'
import type { SeatInfo } from '@/stadium3d/seat-info'
import { STATUS_HEX, TIER_HEX } from '@/stadium3d/palette'
import { CloseIcon } from './icons'
import { button, glass } from './ui'

const metres = (value: number): string => `${value.toFixed(2)} m`

function Row({
  label,
  children,
  compact,
}: {
  label: string
  children: React.ReactNode
  compact: boolean
}) {
  return compact ? (
    <div className="flex flex-col gap-0.5 py-1 text-sm">
      <dt className="text-[11px] text-fog-400">{label}</dt>
      <dd className="font-medium text-fog-100">{children}</dd>
    </div>
  ) : (
    <div className="flex items-baseline justify-between gap-4 border-b border-ink-700/60 py-1.5 text-sm last:border-b-0">
      <dt className="text-fog-400">{label}</dt>
      <dd className="text-right font-medium text-fog-100">{children}</dd>
    </div>
  )
}

/** Details of the selected seat. Fictional demo holder only; nothing here is personal data. */
export function SeatDetails({ info, compact = false }: { info: SeatInfo; compact?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="font-mono text-lg font-semibold tracking-wide text-ball-400">{info.code}</p>
        <p className="text-sm text-fog-300">
          {info.sectionName} · Row {info.row} · Seat {info.seatNumber}
        </p>
      </div>
      <dl className={compact ? 'grid grid-cols-2 gap-x-4' : undefined}>
        <Row compact={compact} label="Section">
          {info.sectionCode} ({info.standLabel})
        </Row>
        <Row compact={compact} label="Zone">
          {info.zoneLabel}
        </Row>
        <Row compact={compact} label="Tier">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ backgroundColor: TIER_HEX[info.tier] }}
            />
            {info.tierLabel}
          </span>
        </Row>
        <Row compact={compact} label="Inventory">
          {info.inventoryLabel}
        </Row>
        <Row compact={compact} label="Status">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full"
              style={{ backgroundColor: STATUS_HEX[info.status] }}
            />
            {info.statusLabel}
          </span>
        </Row>
        <Row compact={compact} label="Held by">
          {info.holder ? (
            <span>
              {info.holder.nickname} <span className="text-fog-400">(fictional)</span>
            </span>
          ) : (
            <span className="text-fog-400">No one</span>
          )}
        </Row>
      </dl>
      <div className="flex flex-col gap-0.5 text-sm">
        <span className="text-fog-400">Position in the arena (x, y, z)</span>
        <span className="font-mono text-xs text-fog-100">
          {metres(info.position.x)}, {metres(info.position.y)}, {metres(info.position.z)}
        </span>
      </div>
      {info.isDemo ? (
        <p className="rounded-lg border border-ball-400/30 bg-ball-400/10 px-3 py-1.5 text-xs text-ball-400">
          DEMO DATA: occupancy and holders are fictional and for development only.
        </p>
      ) : null}
    </div>
  )
}

/** Look a seat up by its code (also the keyboard route to a seat, outside the 3D canvas). */
export function SeatLookup({
  onFind,
  className = '',
}: {
  onFind: (code: string) => boolean
  className?: string
}) {
  const [code, setCode] = useState('')
  const [missing, setMissing] = useState(false)
  const inputId = useId()
  const errorId = `${inputId}-error`
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    setMissing(!onFind(code))
  }
  return (
    <form
      onSubmit={submit}
      className={`flex flex-col gap-1.5 ${className}`}
      aria-label="Find a seat"
    >
      <label htmlFor={inputId} className="text-xs text-fog-400">
        Go to a seat by code
      </label>
      <div className="flex gap-2">
        <input
          id={inputId}
          value={code}
          onChange={(event) => {
            setCode(event.target.value)
            setMissing(false)
          }}
          placeholder="AAS-L19-B-10"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={missing}
          aria-describedby={missing ? errorId : undefined}
          className="h-10 min-w-0 flex-1 rounded-lg border border-ink-700 bg-ink-900 px-3 font-mono text-sm text-fog-100 placeholder:text-fog-400/60 focus-visible:outline-2 focus-visible:outline-neon-400 lg:h-9"
        />
        <button type="submit" className={button}>
          Go
        </button>
      </div>
      {missing ? (
        <p id={errorId} role="alert" className="text-xs text-red-400">
          No seat with that code in this venue.
        </p>
      ) : null}
    </form>
  )
}

/** Desktop side panel and mobile bottom sheet share the same content. */
export function SeatPanel({
  info,
  onClose,
  onFind,
  placement,
  summary,
}: {
  info: SeatInfo | null
  onClose: () => void
  onFind: (code: string) => boolean
  placement: 'aside' | 'sheet'
  /** Venue facts shown in the side panel under the seat lookup. */
  summary?: React.ReactNode
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold tracking-wide text-fog-100 uppercase">
          Selected seat
        </h2>
        {info ? (
          <button type="button" className={button} aria-label="Clear selection" onClick={onClose}>
            <CloseIcon />
          </button>
        ) : null}
      </div>
      {info ? (
        <SeatDetails info={info} compact={placement === 'sheet'} />
      ) : (
        <p className="text-sm text-fog-400">
          Click or tap a seat in the arena to see its code, section, tier and status.
        </p>
      )}
    </>
  )

  if (placement === 'sheet') {
    if (!info) return null
    return (
      <section
        aria-label="Selected seat"
        className={`${glass} absolute inset-x-2 bottom-2 z-20 flex max-h-[58%] flex-col gap-2 overflow-y-auto p-3 lg:hidden`}
      >
        {body}
      </section>
    )
  }
  return (
    <aside
      aria-label="Seat details"
      className="hidden w-80 shrink-0 flex-col gap-5 overflow-y-auto border-l border-ink-700 bg-ink-900 p-4 lg:flex"
    >
      <section aria-label="Selected seat" className="flex flex-col gap-3">
        {body}
      </section>
      <SeatLookup onFind={onFind} />
      {summary}
    </aside>
  )
}
